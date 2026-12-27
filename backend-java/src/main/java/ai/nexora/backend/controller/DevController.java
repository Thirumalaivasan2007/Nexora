package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.PublicHttpClientService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dev")
public class DevController {
    private final AuthSessionService sessionService;
    private final ContextDocumentRepository docRepo;
    private final GeminiService geminiService;
    private final PublicHttpClientService httpService;
    private final WorkspaceService workspaceService;

    public DevController(
            AuthSessionService sessionService,
            ContextDocumentRepository docRepo,
            GeminiService geminiService,
            PublicHttpClientService httpService,
            WorkspaceService workspaceService) {
        this.sessionService = sessionService;
        this.docRepo = docRepo;
        this.geminiService = geminiService;
        this.httpService = httpService;
        this.workspaceService = workspaceService;
    }

    @PostMapping("/ai")
    public Map<String, Object> runDevAiTool(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String task = str(body.get("task"));
        String language = str(body.get("language"));
        String targetLanguage = str(body.get("targetLanguage"));
        String input = body.get("input") instanceof String s ? s.trim() : "";

        if (task.isEmpty() || input.length() < 3 || input.length() > 30_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a valid task and code/requirement input.");
        }

        List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        StringBuilder docContext = new StringBuilder();
        for (int i = 0; i < Math.min(docs.size(), 4); i++) {
            docContext.append("[").append(docs.get(i).getTitle()).append("]: ")
                    .append(docs.get(i).getSummary()).append("\n");
        }

        String instruction = switch (task) {
            case "generate" -> "Generate clean production " + orDefault(language, "TypeScript") + " code for the requirement.";
            case "explain" -> "Explain the code clearly line-by-line / block-by-block with time/edge-case notes.";
            case "debug" -> "Identify bugs or root causes in the code/error log and provide the fixed code.";
            case "refactor" -> "Refactor the code for clean structure, shallow nesting, and maintainability while preserving behavior.";
            case "convert" -> "Convert the code from " + orDefault(language, "source") + " into idiomatic " + orDefault(targetLanguage, "Java") + ".";
            case "sql" -> "Generate or optimize the PostgreSQL SQL query with index recommendations.";
            case "openapi" -> "Generate a clean OpenAPI 3.1 YAML/JSON specification for the endpoint requirement.";
            case "schema" -> "Design normalized PostgreSQL tables + Mermaid erDiagram code for the domain requirement.";
            case "git" -> "Provide exact safe Git workflow commands and explain each step.";
            case "pr_review" -> "Perform a senior pull-request review listing correctness issues, security risks, and refactor tips.";
            case "docs" -> "Generate crisp Markdown technical & API documentation for the input code.";
            case "tests" -> "Generate thorough unit test cases covering normal, boundary, and error cases.";
            case "deploy" -> "Provide a production deployment checklist and configuration guide.";
            case "architecture" -> "Design the software architecture and include valid Mermaid flowchart TD syntax in 'diagram'.";
            default -> throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown developer AI task: " + task);
        };

        String prompt = """
                You are NEXORA Developer Intelligence (%s).
                Task: %s

                Workspace Context Summary:
                %s

                Return valid JSON ONLY:
                {
                  "summary": "1-2 sentence overview",
                  "code": "generated/fixed/converted/test code or SQL/YAML (empty string if pure text explanation)",
                  "notes": ["bullet point 1", "bullet point 2", "bullet point 3"],
                  "diagram": "optional Mermaid diagram syntax if architecture/schema, else empty string"
                }

                USER INPUT:
                %s
                """.formatted(task, instruction, docContext, input);

        String tier = ("pr_review".equals(task) || "architecture".equals(task) || "refactor".equals(task))
                ? "balanced"
                : "fast";

        Optional<JsonNode> aiOpt = geminiService.runDomainTask(
                session.workspaceId(), session.email(), "Developer", tier, prompt);

        workspaceService.recordAudit(session.workspaceId(), "Developer",
                "Executed AI dev tool: " + task, session.email(), Map.of());

        if (aiOpt.isPresent()) {
            return Map.of("ok", true, "aiPowered", true, "task", task, "result", aiOpt.get());
        }

        Map<String, Object> fallback = new LinkedHashMap<>();
        fallback.put("summary", "Gemini AI unavailable or quota reached — check key or retry.");
        fallback.put("code", "");
        fallback.put("notes", List.of("Input length: " + input.length() + " chars."));
        fallback.put("diagram", "");
        return Map.of("ok", true, "aiPowered", false, "task", task, "result", fallback);
    }

    @PostMapping("/api-test")
    @SuppressWarnings("unchecked")
    public Map<String, Object> testExternalApi(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String url = str(body.get("url"));
        String method = str(body.get("method"));
        String payload = body.get("body") instanceof String s ? s : "";
        Map<String, String> headers = new LinkedHashMap<>();
        if (body.get("headers") instanceof Map<?, ?> rawMap) {
            for (Map.Entry<?, ?> e : rawMap.entrySet()) {
                if (e.getKey() != null && e.getValue() != null) {
                    headers.put(String.valueOf(e.getKey()), String.valueOf(e.getValue()));
                }
            }
        }
        Map<String, Object> res = httpService.executeRequest(url, method, headers, payload);
        workspaceService.recordAudit(session.workspaceId(), "Developer",
                "Tested API " + method + " " + url + " (HTTP " + res.get("status") + ")",
                session.email(), Map.of());
        return res;
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }

    private static String orDefault(String s, String def) {
        return (s == null || s.isBlank()) ? def : s;
    }
}
