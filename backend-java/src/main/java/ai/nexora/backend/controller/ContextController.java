package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/context")
public class ContextController {
    private static final Set<String> VALID_KINDS = Set.of("PDF", "Code", "Spec", "CSV", "Screenshot", "Text");

    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final ContextDocumentRepository docRepo;

    public ContextController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            ContextDocumentRepository docRepo) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.docRepo = docRepo;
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
        String title = body.get("title") instanceof String s ? s.trim() : "";
        String kind = body.get("kind") instanceof String s ? s.trim() : "";
        String division = body.get("division") instanceof String s && !s.isBlank() ? s.trim() : "ContextOS";
        String content = body.get("content") instanceof String s ? s : "";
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

    private static List<String> toStringList(Object o) {
        if (!(o instanceof List<?> list)) return List.of();
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof String s) out.add(s);
        }
        return out;
    }
}
