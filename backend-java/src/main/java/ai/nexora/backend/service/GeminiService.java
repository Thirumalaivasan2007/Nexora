package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.VerificationClaimEntity;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
public class GeminiService {
    private static final String BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models/";
    private static final Set<String> VALID_CLAIM_STATUSES = Set.of(
            "Verified", "Contradiction", "Hallucination Risk", "Missing Req"
    );

    private final NexoraProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(12))
            .build();

    public record AskResult(
            String answer,
            List<String> citations,
            List<String> suggestedSteps,
            int confidence,
            String model
    ) {}

    public GeminiService(NexoraProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public boolean isConfigured() {
        String key = properties.getGeminiApiKey();
        return key != null && !key.isBlank();
    }

    public String getModelName() {
        return properties.getGeminiModel();
    }

    public Optional<AskResult> askWorkspace(
            String workspaceName,
            String organization,
            String question,
            List<ContextDocumentEntity> docs,
            List<VerificationClaimEntity> claims) {
        if (!isConfigured()) return Optional.empty();

        StringBuilder contextBlock = new StringBuilder();
        if (docs == null || docs.isEmpty()) {
            contextBlock.append("No ContextOS documents have been uploaded to this workspace yet.\n");
        } else {
            for (int i = 0; i < Math.min(docs.size(), 12); i++) {
                ContextDocumentEntity d = docs.get(i);
                String body = d.getContent() != null ? d.getContent() : "";
                if (body.length() > 1200) body = body.substring(0, 1200) + "...";
                contextBlock.append("[Doc ").append(i + 1).append(": ").append(d.getTitle())
                        .append(" (").append(d.getKind()).append(")]\n")
                        .append(body).append("\n\n");
            }
        }

        if (claims != null && !claims.isEmpty()) {
            contextBlock.append("[Recent Verification Claims]\n");
            for (int i = 0; i < Math.min(claims.size(), 6); i++) {
                VerificationClaimEntity c = claims.get(i);
                contextBlock.append("- [").append(c.getStatus()).append("] ")
                        .append(c.getClaim()).append(" (Citation: ").append(c.getCitation()).append(")\n");
            }
        }

        String prompt = """
                You are NEXORA AI Assistant inside an isolated enterprise SaaS workspace.
                Workspace: %s (%s)

                Ground your answer strictly on the customer workspace context below when referencing workspace artifacts.
                If the workspace has no matching documents, answer clearly as a helpful engineering/product advisor while noting what supporting doc to add in ContextOS.

                Return valid JSON ONLY matching this exact schema:
                {
                  "answer": "concise, practical 2-5 sentence answer",
                  "citations": ["matching document title or ContextOS"],
                  "suggestedSteps": ["short actionable next step 1", "step 2"],
                  "confidence": 85
                }

                WORKSPACE CONTEXT:
                %s

                USER QUESTION:
                %s
                """.formatted(workspaceName, organization, contextBlock, question);

        Optional<JsonNode> jsonOpt = callGeminiJson(prompt);
        if (jsonOpt.isEmpty()) return Optional.empty();
        JsonNode root = jsonOpt.get();

        String answer = root.path("answer").asText("").trim();
        if (answer.isBlank()) return Optional.empty();

        List<String> citations = readStringArray(root.path("citations"), 6);
        List<String> steps = readStringArray(root.path("suggestedSteps"), 4);
        int conf = clampConfidence(root.path("confidence").asInt(82));
        return Optional.of(new AskResult(answer, citations, steps, conf, getModelName()));
    }

    public Optional<AnalyzersService.ClaimVerificationResult> verifyClaim(
            String claim,
            List<AnalyzersService.ClaimDoc> workspaceDocs) {
        if (!isConfigured()) return Optional.empty();

        StringBuilder corpus = new StringBuilder();
        if (workspaceDocs == null || workspaceDocs.isEmpty()) {
            corpus.append("Workspace ContextOS is currently empty (0 documents indexed).");
        } else {
            for (int i = 0; i < Math.min(workspaceDocs.size(), 10); i++) {
                AnalyzersService.ClaimDoc d = workspaceDocs.get(i);
                String text = d.content() != null ? d.content() : "";
                if (text.length() > 1400) text = text.substring(0, 1400) + "...";
                corpus.append("[Doc ").append(i + 1).append(": ").append(d.title()).append("]\n")
                        .append(text).append("\n\n");
            }
        }

        String prompt = """
                You are VeriFlow inside NEXORA, an evidence & security claim verification engine.
                Evaluate the CLAIM against the WORKSPACE CORPUS below.

                Allowed "status" values (pick exactly ONE):
                - "Verified" (supported by the workspace documents or solid engineering security facts consistent with corpus)
                - "Contradiction" (directly contradicts workspace docs or proposes insecure practices like disabling auth/encryption)
                - "Hallucination Risk" (makes unsupported specific claims not backed by workspace evidence)
                - "Missing Req" (workspace lacks required supporting documents/requirements to verify)

                Return valid JSON ONLY:
                {
                  "status": "Verified|Contradiction|Hallucination Risk|Missing Req",
                  "confidence": 88,
                  "citation": "exact document title or Policy Reference",
                  "rationale": "concise 1-3 sentence evidence explanation"
                }

                WORKSPACE CORPUS:
                %s

                CLAIM TO VERIFY:
                %s
                """.formatted(corpus, claim);

        Optional<JsonNode> jsonOpt = callGeminiJson(prompt);
        if (jsonOpt.isEmpty()) return Optional.empty();
        JsonNode root = jsonOpt.get();

        String rawStatus = root.path("status").asText("").trim();
        String status = VALID_CLAIM_STATUSES.contains(rawStatus) ? rawStatus : "Hallucination Risk";
        int conf = clampConfidence(root.path("confidence").asInt(75));
        String citation = root.path("citation").asText("Workspace ContextOS").trim();
        if (citation.isEmpty()) citation = "Workspace ContextOS";
        String rationale = root.path("rationale").asText("").trim();
        if (rationale.isEmpty()) return Optional.empty();

        return Optional.of(new AnalyzersService.ClaimVerificationResult(
                claim, status, conf, citation, rationale
        ));
    }

    public Optional<List<Map<String, String>>> compileWorkflow(String goalPrompt) {
        if (!isConfigured()) return Optional.empty();

        String prompt = """
                You are FlowPilot inside NEXORA. Convert the user's automation goal into 3 to 5 clear sequential workflow steps.
                Return valid JSON ONLY:
                {
                  "nodes": [
                    {
                      "label": "Short step title (3-6 words)",
                      "kind": "Trigger|Transform|Verify|Action",
                      "division": "ContextOS|VeriFlow|FlowPilot|Security|Data",
                      "detail": "1 short sentence explaining what this step executes"
                    }
                  ]
                }

                USER AUTOMATION GOAL:
                %s
                """.formatted(goalPrompt);

        Optional<JsonNode> jsonOpt = callGeminiJson(prompt);
        if (jsonOpt.isEmpty()) return Optional.empty();
        JsonNode nodesArr = jsonOpt.get().path("nodes");
        if (!nodesArr.isArray() || nodesArr.size() < 2) return Optional.empty();

        List<Map<String, String>> out = new ArrayList<>();
        long now = System.currentTimeMillis();
        for (int i = 0; i < Math.min(nodesArr.size(), 6); i++) {
            JsonNode n = nodesArr.get(i);
            String label = n.path("label").asText("").trim();
            if (label.isEmpty()) continue;
            String kind = normalizeKind(n.path("kind").asText("Transform"), i == 0, i == nodesArr.size() - 1);
            String div = n.path("division").asText("FlowPilot").trim();
            String detail = n.path("detail").asText("AI compiled step for \"" + label + "\".").trim();

            Map<String, String> item = new LinkedHashMap<>();
            item.put("id", "ai-" + now + "-" + i);
            item.put("label", label);
            item.put("kind", kind);
            item.put("division", div.isEmpty() ? "FlowPilot" : div);
            item.put("detail", detail);
            item.put("retryPolicy", "2 retries · auto-recover");
            out.add(item);
        }
        return out.size() >= 2 ? Optional.of(out) : Optional.empty();
    }

    public Optional<String> summarizeCodeScan(
            String scopeLabel,
            AnalyzersService.RepoScanResult scanResult,
            List<AnalyzersService.CodeArtifactInput> artifacts) {
        if (!isConfigured() || scanResult.fileCount() == 0) return Optional.empty();

        StringBuilder snippet = new StringBuilder();
        if (artifacts != null) {
            for (int i = 0; i < Math.min(artifacts.size(), 4); i++) {
                AnalyzersService.CodeArtifactInput a = artifacts.get(i);
                String text = a.content() != null ? a.content() : "";
                if (text.length() > 1000) text = text.substring(0, 1000) + "...";
                snippet.append("--- ").append(a.title()).append(" ---\n").append(text).append("\n\n");
            }
        }

        String prompt = """
                Review this workspace code/artifact scan (%s): %d artifact(s), %d lines, %d routes, %d secret findings.
                Return valid JSON ONLY:
                {"summary": "concise 2 sentence engineering & security assessment"}

                ARTIFACTS PREVIEW:
                %s
                """.formatted(
                scopeLabel,
                scanResult.fileCount(),
                scanResult.totalLines(),
                scanResult.routeHandlers().size(),
                scanResult.secretFindings().size(),
                snippet
        );

        Optional<JsonNode> jsonOpt = callGeminiJson(prompt);
        if (jsonOpt.isEmpty()) return Optional.empty();
        String s = jsonOpt.get().path("summary").asText("").trim();
        return s.isEmpty() ? Optional.empty() : Optional.of(s);
    }

    private Optional<JsonNode> callGeminiJson(String promptText) {
        List<String> candidates = new ArrayList<>();
        String primary = getModelName();
        candidates.add(primary);
        for (String alt : List.of("gemini-3.5-flash", "gemini-flash-lite-latest")) {
            if (!alt.equalsIgnoreCase(primary)) {
                candidates.add(alt);
            }
        }

        for (String model : candidates) {
            Optional<JsonNode> res = callSingleModel(model, promptText);
            if (res.isPresent()) {
                return res;
            }
        }
        return Optional.empty();
    }

    private Optional<JsonNode> callSingleModel(String model, String promptText) {
        try {
            String url = BASE_URL + URLEncoder.encode(model, StandardCharsets.UTF_8) + ":generateContent";

            Map<String, Object> payload = Map.of(
                    "contents", List.of(Map.of(
                            "role", "user",
                            "parts", List.of(Map.of("text", promptText))
                    )),
                    "generationConfig", Map.of(
                            "temperature", 0.2,
                            "responseMimeType", "application/json"
                    )
            );

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", properties.getGeminiApiKey())
                    .POST(HttpRequest.BodyPublishers.ofString(
                            objectMapper.writeValueAsString(payload),
                            StandardCharsets.UTF_8
                    ))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() < 200 || res.statusCode() >= 300) {
                System.err.println("[GeminiService] model=" + model + " status=" + res.statusCode()
                        + " body=" + (res.body() != null ? res.body().substring(0, Math.min(220, res.body().length())) : ""));
                return Optional.empty();
            }

            JsonNode respJson = objectMapper.readTree(res.body());
            String text = respJson.path("candidates").path(0)
                    .path("content").path("parts").path(0)
                    .path("text").asText("").trim();
            if (text.isEmpty()) return Optional.empty();

            String cleaned = stripJsonFences(text);
            return Optional.of(objectMapper.readTree(cleaned));
        } catch (Exception e) {
            System.err.println("[GeminiService] model=" + model + " exception=" + e.getMessage());
            return Optional.empty();
        }
    }

    private static String stripJsonFences(String raw) {
        String t = raw.trim();
        if (t.startsWith("```")) {
            int firstNewline = t.indexOf('\n');
            if (firstNewline > 0) t = t.substring(firstNewline + 1);
            if (t.endsWith("```")) t = t.substring(0, t.length() - 3);
        }
        return t.trim();
    }

    private static List<String> readStringArray(JsonNode node, int max) {
        List<String> out = new ArrayList<>();
        if (node != null && node.isArray()) {
            for (int i = 0; i < Math.min(node.size(), max); i++) {
                String v = node.get(i).asText("").trim();
                if (!v.isEmpty()) out.add(v);
            }
        }
        return out;
    }

    private static int clampConfidence(int val) {
        return Math.max(10, Math.min(99, val));
    }

    private static String normalizeKind(String raw, boolean isFirst, boolean isLast) {
        String lower = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if ("trigger".equals(lower)) return "Trigger";
        if ("verify".equals(lower)) return "Verify";
        if ("action".equals(lower)) return "Action";
        if ("transform".equals(lower)) return "Transform";
        if (isFirst) return "Trigger";
        if (isLast) return "Action";
        return "Transform";
    }
}
