package ai.nexora.backend.controller;

import ai.nexora.backend.domain.AiConversationEntity;
import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.VerificationClaimEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.AiConversationRepository;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.VerificationClaimRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
public class AiController {
    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final ContextDocumentRepository docRepo;
    private final VerificationClaimRepository claimRepo;
    private final AiConversationRepository conversationRepo;
    private final GeminiService geminiService;

    public AiController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            ContextDocumentRepository docRepo,
            VerificationClaimRepository claimRepo,
            AiConversationRepository conversationRepo,
            GeminiService geminiService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.docRepo = docRepo;
        this.claimRepo = claimRepo;
        this.conversationRepo = conversationRepo;
        this.geminiService = geminiService;
    }

    @GetMapping("/conversations")
    public Map<String, Object> listConversations(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        List<AiConversationEntity> list = conversationRepo
                .findTop30ByWorkspaceIdAndUserIdOrderByUpdatedAtDesc(session.workspaceId(), session.userId());
        return Map.of("conversations", list);
    }

    @DeleteMapping("/conversations")
    public Map<String, Object> deleteConversation(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        UUID cid = UUID.fromString(id.trim());
        AiConversationEntity conv = conversationRepo.findById(cid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Conversation not found."));
        if (!conv.getWorkspaceId().equals(session.workspaceId()) || !conv.getUserId().equals(session.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        conversationRepo.deleteById(cid);
        return Map.of("ok", true);
    }

    @PostMapping("/ask")
    public Map<String, Object> askWorkspace(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String prompt = body != null && body.get("prompt") instanceof String s ? s.trim() : "";
        String tier = body != null && body.get("tier") instanceof String s ? s.trim() : "fast";
        String conversationIdRaw = body != null && body.get("conversationId") instanceof String s ? s.trim() : "";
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

        Optional<GeminiService.AskResult> aiOpt = geminiService.askWorkspaceTracked(
                ws != null ? ws.getId() : null,
                session.email(),
                "Ask NEXORA",
                tier,
                wsName, wsOrg, prompt, docs, claims
        );

        String answer;
        List<String> citations;
        List<String> steps;
        int confidence;
        boolean aiPowered;
        String modelUsed;

        if (aiOpt.isPresent()) {
            GeminiService.AskResult res = aiOpt.get();
            answer = res.answer();
            citations = res.citations();
            steps = res.suggestedSteps();
            confidence = res.confidence();
            aiPowered = true;
            modelUsed = res.model();
        } else {
            String lower = prompt.toLowerCase();
            List<String> matched = docs.stream()
                    .filter(d -> (d.getTitle() + " " + d.getContent()).toLowerCase().contains(lower)
                            || containsAnyToken(d, lower))
                    .limit(3)
                    .map(ContextDocumentEntity::getTitle)
                    .toList();

            answer = matched.isEmpty()
                    ? "Searched " + docs.size() + " document(s) in \"" + wsName
                            + "\". Upload supporting specs in ContextOS or check workspace AI token quota."
                    : "Found " + matched.size() + " matching workspace document(s): " + String.join(", ", matched) + ".";
            citations = matched.isEmpty() ? List.of("Workspace ContextOS") : matched;
            steps = List.of("Verify claims in VeriFlow", "Inspect artifacts in ContextOS");
            confidence = matched.isEmpty() ? 55 : 80;
            aiPowered = false;
            modelUsed = "deterministic";
        }

        UUID savedConvId = null;
        if (ws != null) {
            try {
                AiConversationEntity conv = null;
                if (!conversationIdRaw.isBlank()) {
                    Optional<AiConversationEntity> existing = conversationRepo.findById(UUID.fromString(conversationIdRaw));
                    if (existing.isPresent() && existing.get().getWorkspaceId().equals(ws.getId())) {
                        conv = existing.get();
                    }
                }
                if (conv == null) {
                    conv = new AiConversationEntity();
                    conv.setWorkspaceId(ws.getId());
                    conv.setUserId(session.userId());
                    conv.setDivision("Ask NEXORA");
                    conv.setTitle(prompt.length() > 64 ? prompt.substring(0, 64) + "..." : prompt);
                }
                List<Map<String, Object>> msgs = new ArrayList<>(conv.getMessages());
                msgs.add(Map.of("role", "user", "text", prompt, "timestamp", OffsetDateTime.now().toString()));
                msgs.add(Map.of("role", "assistant", "text", answer, "citations", citations, "timestamp", OffsetDateTime.now().toString()));
                conv.setMessages(msgs);
                conv.setModel(modelUsed);
                conv.setUpdatedAt(OffsetDateTime.now());
                conv = conversationRepo.save(conv);
                savedConvId = conv.getId();

                workspaceService.recordAudit(ws.getId(), "Ask NEXORA",
                        (aiPowered ? "Gemini AI" : "Workspace") + " query answered (" + modelUsed + ")",
                        session.email(),
                        Map.of("citations", citations.size()));
            } catch (Exception ignored) {
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("aiPowered", aiPowered);
        out.put("model", modelUsed);
        out.put("answer", answer);
        out.put("citations", citations);
        out.put("suggestedSteps", steps);
        out.put("confidence", confidence);
        out.put("conversationId", savedConvId != null ? savedConvId.toString() : null);
        return out;
    }

    @PostMapping("/summarize")
    public Map<String, Object> summarizeText(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String text = body != null && body.get("text") instanceof String s ? s.trim() : "";
        String title = body != null && body.get("title") instanceof String s ? s.trim() : "Document";
        if (text.length() < 10) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide text to summarize.");
        }
        String clipped = text.length() > 14_000 ? text.substring(0, 14_000) : text;
        String prompt = """
                Summarize "%s" clearly into valid JSON ONLY:
                {"summary": "3 sentence concise executive summary", "keyPoints": ["point 1", "point 2", "point 3"], "entities": ["key names/systems/dates"]}

                CONTENT:
                %s
                """.formatted(title, clipped);

        var resOpt = geminiService.runDomainTask(session.workspaceId(), session.email(), "ContextOS", "fast", prompt);
        if (resOpt.isPresent()) {
            return Map.of("ok", true, "aiPowered", true, "result", resOpt.get());
        }
        return Map.of("ok", true, "aiPowered", false, "result", Map.of(
                "summary", clipped.substring(0, Math.min(240, clipped.length())) + "...",
                "keyPoints", List.of("Deterministic preview generated from document head."),
                "entities", List.of()
        ));
    }

    @PostMapping("/vision")
    public Map<String, Object> analyzeImage(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String mimeType = body != null && body.get("mimeType") instanceof String s ? s.trim() : "image/png";
        String base64Data = body != null && body.get("base64Data") instanceof String s ? s.trim() : "";
        String prompt = body != null && body.get("prompt") instanceof String s && !s.isBlank()
                ? s.trim()
                : "Analyze this image cleanly: describe UI/architecture/text elements and actionable next tasks.";

        if (base64Data.isEmpty() || base64Data.length() > 10_000_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a valid base64 image under 7.5MB.");
        }
        if (base64Data.contains(",")) {
            base64Data = base64Data.substring(base64Data.indexOf(',') + 1);
        }

        Optional<String> analysis = geminiService.analyzeMultimodalInline(
                session.workspaceId(), session.email(), "AgentOS Vision", "vision", mimeType, base64Data, prompt
        );
        if (analysis.isEmpty()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Gemini Vision analysis unavailable right now.");
        }
        return Map.of("ok", true, "model", "gemini-3.5-flash", "analysis", analysis.get());
    }

    @PostMapping("/voice")
    public Map<String, Object> transcribeVoice(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String mimeType = body != null && body.get("mimeType") instanceof String s ? s.trim() : "audio/webm";
        String base64Data = body != null && body.get("base64Data") instanceof String s ? s.trim() : "";
        String prompt = body != null && body.get("prompt") instanceof String s && !s.isBlank()
                ? s.trim()
                : "Transcribe this audio accurately and summarize any action items.";

        if (base64Data.isEmpty() || base64Data.length() > 12_000_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide valid base64 audio under 9MB.");
        }
        if (base64Data.contains(",")) {
            base64Data = base64Data.substring(base64Data.indexOf(',') + 1);
        }

        Optional<String> transcript = geminiService.analyzeMultimodalInline(
                session.workspaceId(), session.email(), "AgentOS Voice", "audio", mimeType, base64Data, prompt
        );
        if (transcript.isEmpty()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Gemini Voice transcription unavailable right now.");
        }
        return Map.of("ok", true, "model", "gemini-transcribe-1", "transcript", transcript.get());
    }

    @PostMapping("/image")
    public Map<String, Object> generateImage(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String prompt = body != null && body.get("prompt") instanceof String s ? s.trim() : "";
        if (prompt.length() < 4 || prompt.length() > 1500) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide an image prompt between 4 and 1500 characters.");
        }

        Optional<Map<String, String>> img = geminiService.generateImageAsset(
                session.workspaceId(), session.email(), prompt
        );
        if (img.isEmpty()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Gemini Image generation unavailable right now.");
        }
        return Map.of(
                "ok", true,
                "model", img.get().get("model"),
                "mimeType", img.get().get("mimeType"),
                "dataUrl", img.get().get("dataUrl")
        );
    }

    @PostMapping("/workflow")
    public Map<String, Object> compileWorkflow(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String prompt = body != null && body.get("prompt") instanceof String s ? s.trim() : "";
        if (prompt.length() < 4 || prompt.length() > 2000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Describe the workflow goal in 4 to 2000 characters.");
        }

        Optional<List<Map<String, String>>> aiNodes = geminiService.compileWorkflowTracked(
                session.workspaceId(), session.email(), prompt);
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
