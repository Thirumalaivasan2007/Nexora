package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.DocumentParserService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.InputSanitizer;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/context")
public class ContextController {
    private static final Set<String> VALID_KINDS = Set.of("PDF", "Code", "Spec", "CSV", "Screenshot", "Text");

    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final ContextDocumentRepository docRepo;
    private final DocumentParserService parserService;
    private final GeminiService geminiService;

    public ContextController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            ContextDocumentRepository docRepo,
            DocumentParserService parserService,
            GeminiService geminiService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.docRepo = docRepo;
        this.parserService = parserService;
        this.geminiService = geminiService;
    }

    @GetMapping
    public Map<String, Object> listDocuments(@RequestParam(required = false) String q, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        DatabaseHealthService.HealthStatus health = healthService.check();
        if (!health.connected()) {
            return Map.of("persisted", false, "health", health.toMap(), "documents", List.of());
        }

        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        String query = q != null ? q.trim() : "";
        List<ContextDocumentEntity> docs = query.isEmpty()
                ? docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(ws.getId())
                : docRepo.searchDocuments(ws.getId(), query).stream().limit(50).toList();

        return Map.of("persisted", true, "health", health.toMap(), "documents", docs);
    }

    @PostMapping
    public Map<String, Object> createDocument(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String title = InputSanitizer.cleanInline(body.get("title"), 200);
        String kind = InputSanitizer.cleanInline(body.get("kind"), 40);
        String division = InputSanitizer.cleanInline(body.get("division"), 80);
        if (division.isEmpty()) division = "ContextOS";
        String content = InputSanitizer.cleanText(body.get("content"), 200_000);
        List<String> linkedNodes = toStringList(body.get("linkedNodes"));
        if (linkedNodes.isEmpty()) linkedNodes = List.of("node-gateway", "node-auth");

        if (title.isEmpty() || title.length() > 200 || !VALID_KINDS.contains(kind)
                || content.isBlank() || content.length() > 200_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
        }

        DatabaseHealthService.HealthStatus health = healthService.check();
        if (!health.connected()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, health.message());
        }

        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        int bytes = content.getBytes(StandardCharsets.UTF_8).length;
        int tokenEstimate = Math.max(1, Math.round(content.length() / 4.0f));
        String firstLine = content.lines().map(String::trim).filter(l -> !l.isEmpty()).findFirst().orElse("");
        String summary = !firstLine.isEmpty()
                ? (firstLine.length() > 180 ? firstLine.substring(0, 180) : firstLine)
                : kind + " document (" + bytes + " bytes)";

        boolean dupExists = docRepo.existsByWorkspaceIdAndTitle(ws.getId(), title);
        String storagePath = workspaceService.uploadToSupabaseBucket(ws.getSlug(), title, content);

        ContextDocumentEntity doc = new ContextDocumentEntity();
        doc.setWorkspaceId(ws.getId());
        doc.setTitle(title);
        doc.setKind(kind);
        doc.setDivision(division);
        doc.setContent(content);
        doc.setSummary(summary);
        doc.setTokenEstimate(tokenEstimate);
        doc.setByteSize(bytes);
        doc.setStoragePath(storagePath);
        doc.setStatus(dupExists ? "Duplicate" : "Indexed");
        doc.setLinkedNodes(linkedNodes);
        doc = docRepo.save(doc);

        workspaceService.recordAudit(ws.getId(), division,
                "Indexed \"" + title + "\" (" + tokenEstimate + " tokens)",
                session.name(),
                Map.of("kind", kind, "storage", storagePath != null ? storagePath : "postgres"));

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("persisted", true);
        resp.put("document", doc);
        resp.put("storagePath", storagePath);
        resp.put("duplicateDetected", dupExists);
        resp.put("health", health.toMap());
        return resp;
    }

    @PostMapping("/upload-binary")
    public Map<String, Object> uploadBinaryFile(
            @RequestParam("file") MultipartFile file,
            HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Select a PDF, DOCX, CSV, TXT, or code file.");
        }
        String filename = file.getOriginalFilename() != null ? file.getOriginalFilename().trim() : "uploaded-doc.txt";
        String extracted;
        try {
            extracted = parserService.extractText(filename, file.getBytes());
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        if (extracted.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "No readable text found inside uploaded file.");
        }

        String lower = filename.toLowerCase();
        String kind = lower.endsWith(".pdf") ? "PDF"
                : lower.endsWith(".csv") ? "CSV"
                : (lower.endsWith(".docx") || lower.endsWith(".md") || lower.endsWith(".txt")) ? "Spec"
                : "Code";

        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        int bytes = extracted.getBytes(StandardCharsets.UTF_8).length;
        int tokenEstimate = Math.max(1, Math.round(extracted.length() / 4.0f));
        String firstLine = extracted.lines().map(String::trim).filter(l -> !l.isEmpty()).findFirst().orElse("");
        String summary = !firstLine.isEmpty()
                ? (firstLine.length() > 180 ? firstLine.substring(0, 180) : firstLine)
                : kind + " artifact (" + bytes + " bytes)";
        String storagePath = workspaceService.uploadToSupabaseBucket(ws.getSlug(), filename, extracted);

        ContextDocumentEntity doc = new ContextDocumentEntity();
        doc.setWorkspaceId(ws.getId());
        doc.setTitle(filename.length() > 190 ? filename.substring(0, 190) : filename);
        doc.setKind(kind);
        doc.setDivision("Uploaded Document");
        doc.setContent(extracted);
        doc.setSummary(summary);
        doc.setTokenEstimate(tokenEstimate);
        doc.setByteSize(bytes);
        doc.setStoragePath(storagePath);
        doc.setStatus("Indexed");
        doc.setLinkedNodes(List.of("node-gateway", "node-context"));
        doc = docRepo.save(doc);

        workspaceService.recordAudit(ws.getId(), "ContextOS",
                "Parsed & indexed \"" + doc.getTitle() + "\" (" + tokenEstimate + " tokens)",
                session.email(), Map.of("kind", kind));

        return Map.of("ok", true, "persisted", true, "document", doc);
    }

    @PostMapping("/compare")
    public Map<String, Object> compareDocuments(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String idA = body != null && body.get("docAId") instanceof String s ? s.trim() : "";
        String idB = body != null && body.get("docBId") instanceof String s ? s.trim() : "";
        if (idA.isEmpty() || idB.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Select two documents to compare.");
        }
        ContextDocumentEntity docA = docRepo.findById(UUID.fromString(idA))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Document A not found."));
        ContextDocumentEntity docB = docRepo.findById(UUID.fromString(idB))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Document B not found."));
        if (!docA.getWorkspaceId().equals(session.workspaceId()) || !docB.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Documents do not belong to your workspace.");
        }

        String textA = docA.getContent().length() > 5000 ? docA.getContent().substring(0, 5000) : docA.getContent();
        String textB = docB.getContent().length() > 5000 ? docB.getContent().substring(0, 5000) : docB.getContent();
        String prompt = """
                Compare Document A ("%s") and Document B ("%s").
                Return valid JSON ONLY:
                {"summary": "concise comparison overview", "similarities": ["..."], "differences": ["..."], "contradictions": ["..."]}

                DOC A:
                %s

                DOC B:
                %s
                """.formatted(docA.getTitle(), docB.getTitle(), textA, textB);

        var aiOpt = geminiService.runDomainTask(session.workspaceId(), session.email(), "ContextOS", "balanced", prompt);
        if (aiOpt.isPresent()) {
            return Map.of("ok", true, "aiPowered", true, "comparison", aiOpt.get());
        }
        return Map.of("ok", true, "aiPowered", false, "comparison", Map.of(
                "summary", "Compared \"" + docA.getTitle() + "\" (" + docA.getTokenEstimate() + " tokens) vs \"" + docB.getTitle() + "\" (" + docB.getTokenEstimate() + " tokens).",
                "similarities", List.of("Both belong to workspace ContextOS."),
                "differences", List.of("Size delta: " + Math.abs(docA.getByteSize() - docB.getByteSize()) + " bytes."),
                "contradictions", List.of()
        ));
    }

    private static List<String> toStringList(Object o) {
        if (!(o instanceof List<?> list)) return List.of();
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof String s) out.add(s);
        }
        return out;
    }
}
