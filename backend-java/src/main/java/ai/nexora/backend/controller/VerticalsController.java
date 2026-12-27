package ai.nexora.backend.controller;

import ai.nexora.backend.domain.BusinessItemEntity;
import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.DataDatasetEntity;
import ai.nexora.backend.domain.LearningItemEntity;
import ai.nexora.backend.domain.ResearchItemEntity;
import ai.nexora.backend.repository.BusinessItemRepository;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.DataDatasetRepository;
import ai.nexora.backend.repository.LearningItemRepository;
import ai.nexora.backend.repository.ResearchItemRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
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
@RequestMapping("/api/verticals")
public class VerticalsController {
    private final AuthSessionService sessionService;
    private final LearningItemRepository learningRepo;
    private final BusinessItemRepository businessRepo;
    private final ResearchItemRepository researchRepo;
    private final ContextDocumentRepository docRepo;
    private final DataDatasetRepository datasetRepo;
    private final GeminiService geminiService;
    private final WorkspaceService workspaceService;

    public VerticalsController(
            AuthSessionService sessionService,
            LearningItemRepository learningRepo,
            BusinessItemRepository businessRepo,
            ResearchItemRepository researchRepo,
            ContextDocumentRepository docRepo,
            DataDatasetRepository datasetRepo,
            GeminiService geminiService,
            WorkspaceService workspaceService) {
        this.sessionService = sessionService;
        this.learningRepo = learningRepo;
        this.businessRepo = businessRepo;
        this.researchRepo = researchRepo;
        this.docRepo = docRepo;
        this.datasetRepo = datasetRepo;
        this.geminiService = geminiService;
        this.workspaceService = workspaceService;
    }

    // ==================== LEARNING (#90 - #101) ====================

    @GetMapping("/learning")
    public Map<String, Object> listLearning(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        return Map.of("items", learningRepo.findTop50ByWorkspaceIdAndUserIdOrderByCreatedAtDesc(
                session.workspaceId(), session.userId()));
    }

    @PostMapping("/learning")
    public Map<String, Object> addOrGenerateLearning(
            @RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String action = str(body.get("action"));

        if ("add_course".equals(action)) {
            String title = str(body.get("subject"));
            int credits = body.get("credits") instanceof Number n ? n.intValue() : 4;
            double points = body.get("points") instanceof Number n ? n.doubleValue() : 9.0;
            if (title.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Subject required.");

            LearningItemEntity item = new LearningItemEntity();
            item.setWorkspaceId(session.workspaceId());
            item.setUserId(session.userId());
            item.setKind("course");
            item.setTitle(title);
            item.setCredits(Math.max(1, Math.min(20, credits)));
            item.setGradePoints(Math.max(0.0, Math.min(10.0, points)));
            item = learningRepo.save(item);
            return Map.of("ok", true, "item", item);
        }

        if ("ai".equals(action)) {
            String mode = str(body.get("mode")); // tutor | quiz | flashcards | plan | notes | exam
            String topic = str(body.get("topic"));
            if (topic.length() < 2) throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a topic or syllabus excerpt.");

            List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
            String docHint = docs.isEmpty() ? "" : "Ground with workspace doc \"" + docs.get(0).getTitle() + "\": " + docs.get(0).getSummary();

            String prompt = switch (mode) {
                case "quiz" -> """
                        Create 5 multiple-choice quiz questions on "%s". %s
                        Return valid JSON ONLY:
                        {"title": "Quiz title", "questions": [{"question": "...", "options": ["A","B","C","D"], "answerIndex": 0, "explanation": "..."}]}
                        """.formatted(topic, docHint);
                case "flashcards" -> """
                        Create 6 concise study flashcards for "%s". %s
                        Return valid JSON ONLY:
                        {"title": "Flashcards title", "cards": [{"front": "question/term", "back": "clear concise answer"}]}
                        """.formatted(topic, docHint);
                case "plan" -> """
                        Build a practical 7-day study schedule for "%s". %s
                        Return valid JSON ONLY:
                        {"title": "Study Plan", "days": [{"day": "Day 1", "focus": "...", "hours": 2, "task": "..."}], "advice": "..."}
                        """.formatted(topic, docHint);
                case "exam" -> """
                        Prepare a high-scoring structured exam answer for "%s" suitable for university evaluation. %s
                        Return valid JSON ONLY:
                        {"title": "...", "definition": "...", "keyPoints": ["..."], "example": "...", "summary": "..."}
                        """.formatted(topic, docHint);
                default -> """
                        Act as a clear, encouraging AI Tutor explaining "%s" with analogies, steps, and 2 quick check questions. %s
                        Return valid JSON ONLY:
                        {"title": "...", "explanation": "...", "keySteps": ["..."], "practiceQuestions": ["..."]}
                        """.formatted(topic, docHint);
            };

            Optional<JsonNode> aiOpt = geminiService.runDomainTask(
                    session.workspaceId(), session.email(), "Learning", "fast", prompt);
            if (aiOpt.isEmpty()) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Gemini AI unavailable right now.");
            }

            LearningItemEntity saved = new LearningItemEntity();
            saved.setWorkspaceId(session.workspaceId());
            saved.setUserId(session.userId());
            saved.setKind(mode.isEmpty() ? "tutor" : mode);
            saved.setTitle(topic.length() > 80 ? topic.substring(0, 80) + "..." : topic);
            saved.setMetaJson(Map.of("output", aiOpt.get()));
            saved = learningRepo.save(saved);

            return Map.of("ok", true, "aiPowered", true, "item", saved, "result", aiOpt.get());
        }

        throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported learning action.");
    }

    @DeleteMapping("/learning")
    public Map<String, Object> deleteLearning(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        UUID lid = UUID.fromString(id.trim());
        LearningItemEntity item = learningRepo.findById(lid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Not found."));
        if (!item.getWorkspaceId().equals(session.workspaceId()) || !item.getUserId().equals(session.userId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        learningRepo.deleteById(lid);
        return Map.of("ok", true);
    }

    // ==================== BUSINESS (#102 - #111) ====================

    @GetMapping("/business")
    public Map<String, Object> listBusiness(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        return Map.of("items", businessRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId()));
    }

    @PostMapping("/business")
    public Map<String, Object> addOrAnalyzeBusiness(
            @RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String action = str(body.get("action"));

        if ("add".equals(action)) {
            String title = str(body.get("title"));
            String impact = str(body.get("impact"));
            String actionItem = str(body.get("actionItem"));
            String kind = str(body.get("kind"));
            if (title.isEmpty() || impact.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Signal title and impact required.");
            }
            BusinessItemEntity entity = new BusinessItemEntity();
            entity.setWorkspaceId(session.workspaceId());
            entity.setKind(kind.isEmpty() ? "signal" : kind);
            entity.setTitle(title);
            entity.setImpact(impact);
            entity.setActionItem(actionItem.isEmpty() ? "Review required" : actionItem);
            entity.setStatus("Open");
            entity = businessRepo.save(entity);
            return Map.of("ok", true, "item", entity);
        }

        if ("ai_analyze".equals(action)) {
            String goal = str(body.get("prompt"));
            if (goal.length() < 3) throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a business question.");
            List<DataDatasetEntity> datasets = datasetRepo.findTop20ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
            List<BusinessItemEntity> existing = businessRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
            String prompt = """
                    You are NEXORA Business Intelligence.
                    Datasets uploaded: %d. Logged business signals/KPIs: %d.
                    Analyze this business question/scenario and return valid JSON ONLY:
                    {"summary": "executive summary", "kpis": [{"metric": "...", "recommendation": "..."}], "risks": ["..."]}

                    QUESTION:
                    %s
                    """.formatted(datasets.size(), existing.size(), goal);

            Optional<JsonNode> aiOpt = geminiService.runDomainTask(
                    session.workspaceId(), session.email(), "Business", "balanced", prompt);
            if (aiOpt.isEmpty()) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Gemini AI unavailable right now.");
            }
            workspaceService.recordAudit(session.workspaceId(), "Business",
                    "Generated AI business report", session.email(), Map.of());
            return Map.of("ok", true, "aiPowered", true, "result", aiOpt.get());
        }

        throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported business action.");
    }

    @DeleteMapping("/business")
    public Map<String, Object> deleteBusiness(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        UUID bid = UUID.fromString(id.trim());
        BusinessItemEntity item = businessRepo.findById(bid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Not found."));
        if (!item.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        businessRepo.deleteById(bid);
        return Map.of("ok", true);
    }

    // ==================== RESEARCH & CREATION (#120 - #129) ====================

    @GetMapping("/research")
    public Map<String, Object> listResearch(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        return Map.of("items", researchRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId()));
    }

    @PostMapping("/research")
    public Map<String, Object> addOrGenerateResearch(
            @RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String action = str(body.get("action"));

        if ("add".equals(action)) {
            String title = str(body.get("title"));
            String finding = str(body.get("finding"));
            String gap = str(body.get("gap"));
            String kind = str(body.get("kind"));
            if (title.isEmpty() || finding.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Title and finding required.");
            }
            ResearchItemEntity item = new ResearchItemEntity();
            item.setWorkspaceId(session.workspaceId());
            item.setKind(kind.isEmpty() ? "note" : kind);
            item.setTitle(title);
            item.setFinding(finding);
            item.setGap(gap.isEmpty() ? "None logged" : gap);
            item = researchRepo.save(item);
            return Map.of("ok", true, "item", item);
        }

        if ("ai_create".equals(action)) {
            String mode = str(body.get("mode")); // review | draft | slides | diagram | content
            String topic = str(body.get("topic"));
            if (topic.length() < 3) throw new ApiException(HttpStatus.BAD_REQUEST, "Provide a topic or outline.");

            List<ResearchItemEntity> notes = researchRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
            StringBuilder notesCtx = new StringBuilder();
            for (int i = 0; i < Math.min(notes.size(), 6); i++) {
                notesCtx.append("- ").append(notes.get(i).getTitle()).append(": ")
                        .append(notes.get(i).getFinding()).append(" [Gap: ").append(notes.get(i).getGap()).append("]\n");
            }

            String prompt = switch (mode) {
                case "slides" -> """
                        Create a crisp 5-slide executive presentation deck on "%s". Workspace notes: %s
                        Return valid JSON ONLY:
                        {"title": "Deck title", "slides": [{"slideNumber": 1, "heading": "...", "bullets": ["..."], "speakerNote": "..."}]}
                        """.formatted(topic, notesCtx);
                case "diagram" -> """
                        Create a valid Mermaid.js flowchart TD or sequenceDiagram for "%s".
                        Return valid JSON ONLY:
                        {"title": "...", "mermaid": "flowchart TD\\n  A[Input] --> B[Process]", "explanation": "..."}
                        """.formatted(topic);
                case "draft" -> """
                        Write a structured academic/technical research paper draft section with APA citations on "%s". Notes: %s
                        Return valid JSON ONLY:
                        {"title": "...", "abstract": "...", "body": "...", "citations": ["Author (Year)..."]}
                        """.formatted(topic, notesCtx);
                case "review" -> """
                        Synthesize a comparative literature review across workspace research notes and "%s". Notes: %s
                        Return valid JSON ONLY:
                        {"title": "Literature Synthesis", "consensus": "...", "gaps": ["gap 1", "gap 2"], "nextExperiment": "..."}
                        """.formatted(topic, notesCtx);
                default -> """
                        Write clear, authoritative content for "%s". Workspace notes: %s
                        Return valid JSON ONLY:
                        {"title": "...", "content": "full article/blog/briefing text", "tags": ["tag1", "tag2"]}
                        """.formatted(topic, notesCtx);
            };

            Optional<JsonNode> aiOpt = geminiService.runDomainTask(
                    session.workspaceId(), session.email(), "Research & Creation", "balanced", prompt);
            if (aiOpt.isEmpty()) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Gemini AI unavailable right now.");
            }
            workspaceService.recordAudit(session.workspaceId(), "Research",
                    "Generated AI " + mode + " artifact", session.email(), Map.of());
            return Map.of("ok", true, "aiPowered", true, "mode", mode, "result", aiOpt.get());
        }

        throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported research action.");
    }

    @DeleteMapping("/research")
    public Map<String, Object> deleteResearch(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        UUID rid = UUID.fromString(id.trim());
        ResearchItemEntity item = researchRepo.findById(rid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Not found."));
        if (!item.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        researchRepo.deleteById(rid);
        return Map.of("ok", true);
    }

    // ==================== DIGITAL TWIN SIMULATION (#54 - #61) ====================

    @PostMapping("/twin/simulate")
    public Map<String, Object> simulateTwin(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String changePrompt = str(body.get("scenario"));
        if (changePrompt.length() < 3) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Describe the architecture/process change to simulate.");
        }

        List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        StringBuilder corpus = new StringBuilder();
        for (int i = 0; i < Math.min(docs.size(), 6); i++) {
            corpus.append("- ").append(docs.get(i).getTitle()).append(": ").append(docs.get(i).getSummary()).append("\n");
        }

        String prompt = """
                You are NEXORA Digital Twin & What-If Simulator.
                Workspace Context Artifacts:
                %s

                Simulate this proposed scenario / migration: "%s"
                Return valid JSON ONLY:
                {
                  "riskLevel": "Low|Medium|High",
                  "impactedComponents": ["component 1", "component 2"],
                  "estimatedLatencyImpact": "+5ms / neutral / etc.",
                  "resourceDelta": "CPU/Memory/DB note",
                  "mitigationPlan": ["step 1", "step 2"]
                }
                """.formatted(corpus, changePrompt);

        Optional<JsonNode> aiOpt = geminiService.runDomainTask(
                session.workspaceId(), session.email(), "Digital Twin", "balanced", prompt);
        if (aiOpt.isPresent()) {
            return Map.of("ok", true, "aiPowered", true, "simulation", aiOpt.get());
        }
        Map<String, Object> fallback = new LinkedHashMap<>();
        fallback.put("riskLevel", "Medium");
        fallback.put("impactedComponents", docs.stream().map(ContextDocumentEntity::getTitle).limit(3).toList());
        fallback.put("estimatedLatencyImpact", "Verify endpoints in Cost & Ops probe");
        fallback.put("resourceDelta", "Analyzed against " + docs.size() + " indexed artifacts");
        fallback.put("mitigationPlan", List.of("Run regression suite in VeriFlow before rollout"));
        return Map.of("ok", true, "aiPowered", false, "simulation", fallback);
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }
}
