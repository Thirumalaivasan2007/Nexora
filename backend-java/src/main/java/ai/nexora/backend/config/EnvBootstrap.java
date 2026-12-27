package ai.nexora.backend.config;

import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Loads local .env.local / .env alongside system environment variables and
 * converts libpq PostgreSQL URLs (Neon / Supabase pooler) into JDBC URLs
 * with prepareThreshold=0 and sslmode=require.
 */
public final class EnvBootstrap {
    private static final Map<String, String> RESOLVED = new HashMap<>();

    private EnvBootstrap() {}

    public static void loadAndConfigure() {
        RESOLVED.clear();

        // 1. Load .env then .env.local (workspace parent or current folder)
        List<Path> candidates = List.of(
                Paths.get("..", ".env"),
                Paths.get(".env"),
                Paths.get("..", ".env.local"),
                Paths.get(".env.local")
        );

        for (Path p : candidates) {
            if (Files.isRegularFile(p)) {
                parseEnvFile(p);
            }
        }

        // 2. System env takes highest priority (cloud deployments: Railway/Render/Docker)
        System.getenv().forEach((k, v) -> {
            if (v != null) RESOLVED.put(k, v);
        });

        // 3. Configure PostgreSQL JDBC DataSource from DATABASE_URL
        String dbUrl = firstNonBlank(
                get("DATABASE_URL"),
                get("NEON_DATABASE_URL"),
                get("SUPABASE_DATABASE_URL")
        );
        if (!dbUrl.isBlank()) {
            configureDataSourceProps(dbUrl);
            System.setProperty("nexora.db-configured", "true");
            System.setProperty("nexora.db-provider", detectProvider(dbUrl));
        } else {
            System.setProperty("nexora.db-configured", "false");
            System.setProperty("nexora.db-provider", "unconfigured");
        }

        // Never fail startup completely if DB is temporarily unreachable; /api/health reports real status
        System.setProperty("spring.datasource.hikari.initialization-fail-timeout", "-1");

        // 4. Configure Nexora properties
        setIfPresent("AUTH_SECRET", "nexora.auth-secret");
        setIfPresent("NEXT_PUBLIC_APP_URL", "nexora.app-url");
        setIfPresent("NEXT_PUBLIC_SUPABASE_URL", "nexora.supabase-url");
        String supabaseKey = firstNonBlank(
                get("SUPABASE_SERVICE_ROLE_KEY"),
                get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
        );
        if (!supabaseKey.isBlank()) {
            System.setProperty("nexora.supabase-key", supabaseKey);
        }

        String workspaceRoot = get("NEXORA_WORKSPACE_ROOT");
        if (workspaceRoot.isBlank()) {
            Path parentSrc = Paths.get("..", "src");
            workspaceRoot = Files.isDirectory(parentSrc) ? Paths.get("..").toAbsolutePath().normalize().toString()
                    : Paths.get(".").toAbsolutePath().normalize().toString();
        }
        System.setProperty("nexora.workspace-root", workspaceRoot);

        setIfPresent("GEMINI_API_KEY", "nexora.gemini-api-key");
        setIfPresent("GEMINI_MODEL", "nexora.gemini-model");
        boolean aiConfigured = !get("OPENAI_API_KEY").isBlank() || !get("GEMINI_API_KEY").isBlank();
        System.setProperty("nexora.ai-configured", String.valueOf(aiConfigured));

        // 5. Configure SMTP if present
        String smtpHost = get("SMTP_HOST");
        String smtpUser = get("SMTP_USER");
        String smtpPass = get("SMTP_PASS");
        if (!smtpHost.isBlank() && !smtpUser.isBlank() && !smtpPass.isBlank()) {
            String smtpPort = firstNonBlank(get("SMTP_PORT"), "587");
            System.setProperty("spring.mail.host", smtpHost);
            System.setProperty("spring.mail.port", smtpPort);
            System.setProperty("spring.mail.username", smtpUser);
            System.setProperty("spring.mail.password", smtpPass);
            System.setProperty("spring.mail.properties.mail.smtp.auth", "true");
            System.setProperty("spring.mail.properties.mail.smtp.connectiontimeout", "6000");
            System.setProperty("spring.mail.properties.mail.smtp.timeout", "6000");
            System.setProperty("spring.mail.properties.mail.smtp.writetimeout", "6000");
            if ("465".equals(smtpPort)) {
                System.setProperty("spring.mail.properties.mail.smtp.ssl.enable", "true");
            } else {
                System.setProperty("spring.mail.properties.mail.smtp.starttls.enable", "true");
            }
        }
    }

    public static String get(String key) {
        String sys = System.getenv(key);
        if (sys != null) return sys.trim();
        return RESOLVED.getOrDefault(key, "").trim();
    }

    private static void setIfPresent(String envKey, String sysProp) {
        String val = get(envKey);
        if (!val.isBlank()) {
            System.setProperty(sysProp, val);
        }
    }

    private static void parseEnvFile(Path path) {
        try {
            List<String> lines = Files.readAllLines(path, StandardCharsets.UTF_8);
            for (String raw : lines) {
                String line = raw.trim();
                if (line.isEmpty() || line.startsWith("#")) continue;
                int eq = line.indexOf('=');
                if (eq <= 0) continue;
                String key = line.substring(0, eq).trim();
                String val = line.substring(eq + 1).trim();
                if ((val.startsWith("\"") && val.endsWith("\"")) ||
                    (val.startsWith("'") && val.endsWith("'"))) {
                    val = val.substring(1, val.length() - 1);
                }
                RESOLVED.put(key, val);
            }
        } catch (IOException ignored) {
        }
    }

    private static void configureDataSourceProps(String rawUrl) {
        if (rawUrl.startsWith("jdbc:")) {
            System.setProperty("spring.datasource.url", rawUrl);
            return;
        }
        String normalized = rawUrl;
        if (normalized.startsWith("postgresql://")) {
            normalized = "postgres://" + normalized.substring("postgresql://".length());
        }
        URI uri = URI.create(normalized);
        String host = uri.getHost();
        int port = uri.getPort() > 0 ? uri.getPort() : 5432;
        String dbName = uri.getPath() != null && uri.getPath().length() > 1
                ? uri.getPath().substring(1) : "postgres";

        String userInfo = uri.getRawUserInfo();
        String user = "";
        String pass = "";
        if (userInfo != null) {
            int colon = userInfo.indexOf(':');
            if (colon >= 0) {
                user = URLDecoder.decode(userInfo.substring(0, colon), StandardCharsets.UTF_8);
                pass = URLDecoder.decode(userInfo.substring(colon + 1), StandardCharsets.UTF_8);
            } else {
                user = URLDecoder.decode(userInfo, StandardCharsets.UTF_8);
            }
        }

        String lower = rawUrl.toLowerCase();
        boolean needsSsl = lower.contains("sslmode=require")
                || lower.contains("neon.tech")
                || lower.contains("supabase.");

        StringBuilder jdbc = new StringBuilder("jdbc:postgresql://")
                .append(host).append(':').append(port).append('/').append(dbName)
                .append("?prepareThreshold=0");
        if (needsSsl) {
            jdbc.append("&sslmode=require");
        }

        System.setProperty("spring.datasource.url", jdbc.toString());
        if (!user.isEmpty()) System.setProperty("spring.datasource.username", user);
        if (!pass.isEmpty()) System.setProperty("spring.datasource.password", pass);
    }

    private static String detectProvider(String rawUrl) {
        String lower = rawUrl.toLowerCase();
        if (lower.contains("neon.tech")) return "neon";
        if (lower.contains("supabase.co") || lower.contains("supabase.com")) return "supabase";
        return "postgres";
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return "";
    }
}
