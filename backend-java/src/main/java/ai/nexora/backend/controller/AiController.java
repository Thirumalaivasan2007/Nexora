package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.VerificationClaimEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.VerificationClaimRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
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
@RequestMapping("/api/ai")
public class AiController {
    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final ContextDocumentRepository docRepo;
    private final VerificationClaimRepository claimRepo;
    private final GeminiService geminiService;

    public AiController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            ContextDocumentRepository docRepo,
            VerificationClaimRepository claimRepo,
            GeminiService geminiService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.docRepo = docRepo;
        this.claimRepo = claimRepo;
        this.geminiService = geminiService;
    }

    @PostMapping("/ask")
    public Map<String, Object> askWorkspace(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String prompt = body != null && body.get("prompt") instanceof String s ? s.trim() : "";
        if (prompt.length() < 2 || prompt.length() > 4000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a question between 2 and 4000 characters.");
        }

        DatabaseHealthService.HealthStatus health = healthService.check();
        WorkspaceEntity ws = health.connected()
                ? workspaceService.getWorkspaceForSession(session, null)
                : null;
        String wsName = ws != null ? ws.getName() : "NEXORA Workspace";
        String wsOrg = ws != null ? ws.getOrganization() : "NEXORA";

        List<ContextDocumentEntity> docs = ws != null
                ? docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(ws.getId())
                : List.of();
        List<VerificationClaimEntity> claims = ws != null
                ? claimRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(ws.getId())
                : List.of();

        Optional<GeminiService.AskResult> aiOpt = geminiService.askWorkspace(
                wsName, wsOrg, prompt, docs, claims
        );

        if (aiOpt.isPresent()) {
            GeminiService.AskResult res = aiOpt.get();
            if (ws != null) {
                workspaceService.recordAudit(ws.getId(), "Ask NEXORA",
                        "Gemini AI query answered (" + res.model() + ")",
                        session.email(),
                        Map.of("citations", res.citations().size()));
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("aiPowered", true);
            out.put("model", res.model());
            out.put("answer", res.answer());
            out.put("citations", res.citations());
            out.put("suggestedSteps", res.suggestedSteps());
            out.put("confidence", res.confidence());
            return out;
        }

        // Deterministic fallback if Gemini key is absent or rate-limited
        String lower = prompt.toLowerCase();
        List<String> matched = docs.stream()
                .filter(d -> (d.getTitle() + " " + d.getContent()).toLowerCase().contains(lower)
                        || lower.split("\\s+").length > 0 && containsAnyToken(d, lower))
                .limit(3)
                .map(ContextDocumentEntity::getTitle)
                .toList();

        String fallbackAnswer = matched.isEmpty()
                ? "Searched " + docs.size() + " document(s) in \"" + wsName
                        + "\". Upload supporting specs in ContextOS or try a more specific term to synthesize evidence."
                : "Found " + matched.size() + " matching workspace document(s): " + String.join(", ", matched) + ".";

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("aiPowered", false);
        out.put("model", "deterministic");
        out.put("answer", fallbackAnswer);
        out.put("citations", matched.isEmpty() ? List.of("Workspace ContextOS") : matched);
        out.put("suggestedSteps", List.of("Verify claims in VeriFlow", "Inspect artifacts in ContextOS"));
        out.put("confidence", matched.isEmpty() ? 55 : 80);
        return out;
    }

    @PostMapping("/workflow")
    public Map<String, Object> compileWorkflow(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        sessionService.requireSession(request, "admin", "developer");
        String prompt = body != null && body.get("prompt") instanceof String s ? s.trim() : "";
        if (prompt.length() < 4 || prompt.length() > 2000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Describe the workflow goal in 4 to 2000 characters.");
        }

        Optional<List<Map<String, String>>> aiNodes = geminiService.compileWorkflow(prompt);
        if (aiNodes.isPresent()) {
            return Map.of(
                    "ok", true,
                    "aiPowered", true,
                    "model", geminiService.getModelName(),
                    "nodes", aiNodes.get()
            );
        }

        return Map.of(
                "ok", true,
                "aiPowered", false,
                "model", "deterministic",
                "nodes", List.of()
        );
    }

    private static boolean containsAnyToken(ContextDocumentEntity d, String lowerPrompt) {
        String corpus = (d.getTitle() + " " + d.getContent()).toLowerCase();
        for (String tok : lowerPrompt.split("[^a-z0-9_-]+")) {
            if (tok.length() >= 4 && corpus.contains(tok)) return true;
        }
        return false;
    }
}
