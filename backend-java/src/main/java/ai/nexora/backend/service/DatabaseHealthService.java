package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import java.sql.Connection;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class DatabaseHealthService {
    private final NexoraProperties properties;
    private final DataSource dataSource;

    public DatabaseHealthService(
            NexoraProperties properties,
            @Autowired(required = false) DataSource dataSource) {
        this.properties = properties;
        this.dataSource = dataSource;
    }

    public record HealthStatus(
            boolean configured,
            boolean connected,
            String provider,
            boolean supabaseStorageConfigured,
            boolean aiConfigured,
            String message
    ) {
        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("configured", configured);
            m.put("connected", connected);
            m.put("provider", provider);
            m.put("supabaseStorageConfigured", supabaseStorageConfigured);
            m.put("aiConfigured", aiConfigured);
            m.put("backend", "java-spring-boot-3");
            m.put("message", message);
            return m;
        }
    }

    public HealthStatus check() {
        boolean configured = Boolean.parseBoolean(System.getProperty("nexora.db-configured", "false"));
        String provider = System.getProperty("nexora.db-provider", "unconfigured");
        boolean supabaseStorageConfigured = !properties.getSupabaseUrl().isBlank()
                && !properties.getSupabaseKey().isBlank();
        boolean aiConfigured = properties.isAiConfigured();

        if (!configured || dataSource == null) {
            return new HealthStatus(false, false, "unconfigured",
                    supabaseStorageConfigured, aiConfigured,
                    "No cloud PostgreSQL connection string configured yet. Add DATABASE_URL to .env.local.");
        }

        try (Connection conn = dataSource.getConnection();
             var stmt = conn.createStatement()) {
            stmt.execute("SELECT 1");
            return new HealthStatus(true, true, provider,
                    supabaseStorageConfigured, aiConfigured,
                    "Connected to " + provider.toUpperCase() + " cloud PostgreSQL (Java Spring Boot).");
        } catch (Exception e) {
            return new HealthStatus(true, false, provider,
                    supabaseStorageConfigured, aiConfigured,
                    "PostgreSQL connection error: " + e.getMessage());
        }
    }
}
