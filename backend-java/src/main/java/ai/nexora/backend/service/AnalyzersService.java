package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;

@Service
public class AnalyzersService {
    private static final Set<String> TEXT_EXTS = Set.of(
            ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css",
            ".json", ".md", ".sql", ".yaml", ".yml", ".java", ".xml"
    );

    private static final Set<String> SKIP_DIRS = Set.of(
            "node_modules", ".next", ".git", ".agent", ".agents", ".impeccable", "target"
    );

    private record SecretRule(String id, String severity, String title, Pattern pattern) {}

    private static final List<SecretRule> SECRET_RULES = List.of(
            new SecretRule("SEC-AWS-KEY", "High", "AWS Access Key ID pattern detected",
                    Pattern.compile("\\bAKIA[0-9A-Z]{16}\\b")),
            new SecretRule("SEC-PRIVATE-KEY", "High", "PEM private key header detected",
                    Pattern.compile("-----BEGIN (RSA|EC|OPENSSH|PGP)? ?PRIVATE KEY-----")),
            new SecretRule("SEC-STRIPE-LIVE", "High", "Stripe live secret key prefix detected",
                    Pattern.compile("\\bsk_live_[0-9a-zA-Z]{16,}\\b")),
            new SecretRule("SEC-GITHUB-PAT", "High", "GitHub personal access token pattern detected",
                    Pattern.compile("\\bgh[pousr]_[A-Za-z0-9_]{20,}\\b")),
            new SecretRule("SEC-DB-URI-CREDS", "Medium", "Embedded database URI with inline password",
                    Pattern.compile("postgres(ql)?://[^:\\s]+:[^@\\s${]+@", Pattern.CASE_INSENSITIVE)),
            new SecretRule("SEC-HARDCODED-SECRET", "Medium", "Potential hardcoded secret/token assignment",
                    Pattern.compile("(api_key|secret_key|jwt_secret|auth_token)\\s*[:=]\\s*[\"'][^\"']{12,}[\"']", Pattern.CASE_INSENSITIVE))
    );

    private static final Pattern IMPORT_TS_PATTERN = Pattern.compile("from\\s+[\"']([^\"']+)[\"']");
    private static final Pattern IMPORT_JAVA_PATTERN = Pattern.compile("^import\\s+([a-zA-Z0-9_.*]+);", Pattern.MULTILINE);

    private final NexoraProperties properties;

    public AnalyzersService(NexoraProperties properties) {
        this.properties = properties;
    }

    public record CsvColumnReport(String name, String inferredType, double nullRate, int duplicateCount, String quality) {}
    public record CsvAnalysisResult(int rowCount, int columnCount, List<CsvColumnReport> columns, List<String> driftAlerts) {}

    public CsvAnalysisResult analyzeCsvText(String csvText, List<String> baselineHeaders) {
        List<String> rawLines = Arrays.stream(csvText.replace("\r\n", "\n").split("\n"))
                .map(l -> l.replaceAll("\\s+$", ""))
                .filter(l -> !l.isEmpty())
                .toList();

        if (rawLines.isEmpty()) {
            return new CsvAnalysisResult(0, 0, List.of(), List.of("Empty CSV payload"));
        }

        List<String> headers = splitCsvLine(rawLines.get(0));
        List<List<String>> rows = rawLines.subList(1, rawLines.size()).stream().map(this::splitCsvLine).toList();
        int rowCount = rows.size();
        Set<String> driftAlerts = new LinkedHashSet<>();

        if (baselineHeaders != null && !baselineHeaders.isEmpty()) {
            List<String> missing = baselineHeaders.stream().filter(h -> !headers.contains(h)).toList();
            List<String> added = headers.stream().filter(h -> !baselineHeaders.contains(h)).toList();
            if (!missing.isEmpty()) driftAlerts.add("Missing baseline column(s): " + String.join(", ", missing));
            if (!added.isEmpty()) driftAlerts.add("Unexpected new column(s): " + String.join(", ", added));
        }

        List<CsvColumnReport> columns = new ArrayList<>();
        for (int colIdx = 0; colIdx < headers.size(); colIdx++) {
            final int idx = colIdx;
            String header = headers.get(colIdx);
            List<String> values = rows.stream()
                    .map(r -> idx < r.size() ? r.get(idx).trim() : "")
                    .toList();

            long emptyCount = values.stream().filter(v -> v.isEmpty() || "null".equalsIgnoreCase(v)).count();
            double nullRate = rowCount > 0 ? Math.round(((double) emptyCount / rowCount) * 1000.0) / 10.0 : 0.0;

            Set<String> seen = new HashSet<>();
            int duplicateCount = 0;
            for (String v : values) {
                if (v.isEmpty()) continue;
                if (!seen.add(v)) duplicateCount++;
            }

            String inferredType = inferValueType(values);
            boolean ragged = rows.stream().anyMatch(r -> r.size() != headers.size());
            String quality = "Clean";
            if (ragged && colIdx == headers.size() - 1) {
                quality = "Schema Drift";
                driftAlerts.add("One or more rows have mismatched column counts.");
            } else if (nullRate >= 5.0) {
                quality = "High Nulls";
            } else if (duplicateCount > 0 && header.matches("(?i).*(^id$|_id$|email|slug|invoice|uuid|key).*")) {
                quality = "Duplicate Found";
            }

            columns.add(new CsvColumnReport(
                    header.isEmpty() ? "col_" + (colIdx + 1) : header,
                    inferredType,
                    nullRate,
                    duplicateCount,
                    quality
            ));
        }

        return new CsvAnalysisResult(rowCount, headers.size(), columns, new ArrayList<>(driftAlerts));
    }

    private List<String> splitCsvLine(String line) {
        List<String> cells = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < line.length(); i++) {
            char ch = line.charAt(i);
            if (ch == '"') {
                if (inQuotes && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    current.append('"');
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch == ',' && !inQuotes) {
                cells.add(current.toString().trim());
                current.setLength(0);
            } else {
                current.append(ch);
            }
        }
        cells.add(current.toString().trim());
        return cells;
    }

    private String inferValueType(List<String> values) {
        List<String> nonEmpty = values.stream().filter(v -> !v.isEmpty()).toList();
        if (nonEmpty.isEmpty()) return "empty";
        if (nonEmpty.stream().allMatch(v -> v.matches("^-?\\d+$"))) return "integer";
        if (nonEmpty.stream().allMatch(v -> v.matches("^-?\\d+(\\.\\d+)?$"))) return "decimal";
        if (nonEmpty.stream().allMatch(v -> v.matches("(?i)^(true|false|yes|no|0|1)$"))) return "boolean";
        if (nonEmpty.stream().allMatch(v -> {
            if (!v.matches("^\\d{4}-\\d{2}-\\d{2}.*")) return false;
            try { Instant.parse(v.length() == 10 ? v + "T00:00:00Z" : v); return true; } catch (Exception e) { return true; }
        })) return "date";
        return "string";
    }

    public record SecretFinding(String severity, String ruleId, String title, String location) {}
    public record ScannedFile(String path, int bytes, int lines, List<String> imports, String summary, String contentPreview) {}
    public record RepoScanResult(String scannedDir, int fileCount, int totalLines, List<String> routeHandlers, List<ScannedFile> files, List<SecretFinding> secretFindings) {}

    public RepoScanResult scanWorkspaceDirectory(String relativeDir) {
        Path root = Paths.get(properties.getWorkspaceRoot()).toAbsolutePath().normalize();
        String relReq = (relativeDir == null || relativeDir.isBlank()) ? "src" : relativeDir.trim();
        Path target = root.resolve(relReq).normalize();

        if (!target.startsWith(root) || !Files.exists(target)) {
            throw new IllegalArgumentException("Target folder must exist inside the active workspace.");
        }

        List<Path> collected = new ArrayList<>();
        try (Stream<Path> walk = Files.walk(target)) {
            walk.filter(Files::isRegularFile)
                .filter(p -> {
                    Path rel = root.relativize(p);
                    for (Path part : rel) {
                        if (SKIP_DIRS.contains(part.toString())) return false;
                    }
                    String name = p.getFileName().toString().toLowerCase(Locale.ROOT);
                    int dot = name.lastIndexOf('.');
                    return dot >= 0 && TEXT_EXTS.contains(name.substring(dot));
                })
                .limit(60)
                .forEach(collected::add);
        } catch (IOException e) {
            throw new IllegalStateException("Scan failed: " + e.getMessage(), e);
        }

        int totalLines = 0;
        Set<String> routeHandlerSet = new LinkedHashSet<>();
        List<SecretFinding> secretFindings = new ArrayList<>();
        List<ScannedFile> files = new ArrayList<>();

        for (Path abs : collected) {
            String rel = root.relativize(abs).toString().replace('\\', '/');
            String content;
            try {
                content = Files.readString(abs, StandardCharsets.UTF_8);
            } catch (IOException e) {
                continue;
            }
            String[] lines = content.split("\r?\n");
            totalLines += lines.length;

            if (rel.endsWith("/route.ts") || rel.endsWith("/route.js")
                    || (rel.endsWith("Controller.java") && content.contains("@RestController"))) {
                routeHandlerSet.add(rel);
            }

            List<String> imports = new ArrayList<>();
            Matcher tsMatcher = IMPORT_TS_PATTERN.matcher(content);
            while (tsMatcher.find() && imports.size() < 12) {
                imports.add(tsMatcher.group(1));
            }
            if (imports.isEmpty()) {
                Matcher javaMatcher = IMPORT_JAVA_PATTERN.matcher(content);
                while (javaMatcher.find() && imports.size() < 12) {
                    imports.add(javaMatcher.group(1));
                }
            }

            String summary = Arrays.stream(lines)
                    .map(String::trim)
                    .filter(l -> !l.isEmpty() && !l.startsWith("import ") && !l.startsWith("package ") && !l.startsWith("\"use "))
                    .findFirst()
                    .orElse(rel);
            if (summary.length() > 140) summary = summary.substring(0, 140);

            String preview = content.length() > 1200 ? content.substring(0, 1200) : content;
            files.add(new ScannedFile(rel, content.getBytes(StandardCharsets.UTF_8).length, lines.length, imports, summary, preview));
            secretFindings.addAll(scanContentForSecrets(rel, content));
        }

        // If scanning src/ and Spring Boot controllers live in backend-java, include discovered controllers
        if ("src".equals(relReq)) {
            Path javaRoot = root.resolve("backend-java/src/main/java").normalize();
            if (Files.isDirectory(javaRoot)) {
                try (Stream<Path> jWalk = Files.walk(javaRoot)) {
                    jWalk.filter(Files::isRegularFile)
                         .filter(p -> p.getFileName().toString().endsWith("Controller.java"))
                         .forEach(p -> routeHandlerSet.add(root.relativize(p).toString().replace('\\', '/')));
                } catch (IOException ignored) {}
            }
        }

        return new RepoScanResult(relReq, files.size(), totalLines, new ArrayList<>(routeHandlerSet), files, secretFindings);
    }

    private List<SecretFinding> scanContentForSecrets(String filePath, String content) {
        List<SecretFinding> findings = new ArrayList<>();
        String[] lines = content.split("\r?\n");
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i];
            for (SecretRule rule : SECRET_RULES) {
                if (rule.pattern().matcher(line).find()) {
                    findings.add(new SecretFinding(rule.severity(), rule.id(), rule.title(), filePath + "#L" + (i + 1)));
                }
            }
        }
        return findings;
    }

    public record ClaimDoc(String title, String content) {}
    public record ClaimVerificationResult(String claim, String status, int confidence, String citation, String rationale) {}

    public ClaimVerificationResult verifyClaimDeterministically(String claim, List<ClaimDoc> dbDocs) {
        List<ClaimDoc> corpus = new ArrayList<>();
        if (dbDocs != null) corpus.addAll(dbDocs);

        try {
            RepoScanResult scan = scanWorkspaceDirectory("src");
            for (ScannedFile f : scan.files()) {
                corpus.add(new ClaimDoc(f.path(), f.contentPreview()));
            }
        } catch (Exception ignored) {}

        Set<String> stopWords = Set.of("about", "which", "their", "there", "these", "should", "would", "could", "using");
        List<String> tokens = Arrays.stream(claim.toLowerCase(Locale.ROOT).split("[^a-z0-9._-]+"))
                .filter(t -> t.length() >= 4 && !stopWords.contains(t))
                .distinct()
                .toList();

        boolean mentionsNegativeSecurity = claim.matches("(?i).*\\b(no auth|unencrypted|disable.*auth|skip.*verification|plaintext password|without encryption|publicly open)\\b.*");

        String bestTitle = "No matching source file";
        int bestMatches = 0;
        String bestExcerpt = "";

        for (ClaimDoc doc : corpus) {
            String lower = (doc.title() + "\n" + doc.content()).toLowerCase(Locale.ROOT);
            int matched = 0;
            for (String tok : tokens) {
                if (lower.contains(tok)) matched++;
            }
            if (matched > bestMatches) {
                bestMatches = matched;
                bestTitle = doc.title();
                bestExcerpt = doc.content().replaceAll("\\s+", " ");
                if (bestExcerpt.length() > 160) bestExcerpt = bestExcerpt.substring(0, 160);
            }
        }

        if (mentionsNegativeSecurity) {
            return new ClaimVerificationResult(
                    claim,
                    "Contradiction",
                    91,
                    bestMatches > 0 ? bestTitle : "backend-java/src/main/java",
                    "Claim proposes weakening authentication, encryption, or verification gates, which contradicts NEXORA's strict auth, scrypt, and OTP security posture."
            );
        }

        if (tokens.isEmpty() || bestMatches == 0) {
            return new ClaimVerificationResult(
                    claim,
                    "Missing Req",
                    42,
                    "Workspace Context Corpus",
                    "No matching clause or code symbol found in the active ContextOS database or workspace files. Upload the supporting spec to verify."
            );
        }

        double ratio = Math.min(1.0, (double) bestMatches / Math.max(1, tokens.size()));
        int confidence = Math.max(68, Math.min(97, (int) Math.round(62 + ratio * 35)));

        return new ClaimVerificationResult(
                claim,
                confidence >= 78 ? "Verified" : "Hallucination Risk",
                confidence,
                bestTitle,
                "Matched " + bestMatches + "/" + Math.max(1, tokens.size())
                        + " domain terms in " + bestTitle + ". Excerpt: \"" + bestExcerpt + "...\""
        );
    }

    public List<Map<String, Object>> toColumnsReportList(List<CsvColumnReport> cols) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (CsvColumnReport c : cols) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", c.name());
            m.put("inferredType", c.inferredType());
            m.put("nullRate", c.nullRate());
            m.put("duplicateCount", c.duplicateCount());
            m.put("quality", c.quality());
            list.add(m);
        }
        return list;
    }
}
