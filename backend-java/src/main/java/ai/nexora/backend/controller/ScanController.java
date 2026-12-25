package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.SecurityFindingEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.SecurityFindingRepository;
import ai.nexora.backend.service.AnalyzersService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/scan")
public class ScanController {
    private final AuthSessionService sessionService;
    private final AnalyzersService analyzers;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final SecurityFindingRepository findingRepo;
    private final ContextDocumentRepository docRepo;

    public ScanController(
            AuthSessionService sessionService,
            AnalyzersService analyzers,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            SecurityFindingRepository findingRepo,
            ContextDocumentRepository docRepo) {
        this.sessionService = sessionService;
        this.analyzers = analyzers;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.findingRepo = findingRepo;
        this.docRepo = docRepo;
    }

    @PostMapping
    public Map<String, Object> scan(@RequestBody(required = false) Map<String, Object> body, HttpServletRequest request) {
        sessionService.requireSession(request, "admin", "developer");
        String dir = body != null && body.get("directory") instanceof String s && !s.isBlank() ? s.trim() : "src";
        boolean persist = body == null || !(body.get("persistToContext") instanceof Boolean b) || b;

        AnalyzersService.RepoScanResult scanResult;
        try {
            scanResult = analyzers.scanWorkspaceDirectory(dir);
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, e.getMessage());
        }

        DatabaseHealthService.HealthStatus health = healthService.check();
        boolean persisted = false;

        if (health.connected() && persist) {
            try {
                WorkspaceEntity ws = workspaceService.getOrCreateWorkspace(null);
                for (AnalyzersService.SecretFinding f : scanResult.secretFindings()) {
                    SecurityFindingEntity entity = new SecurityFindingEntity();
                    entity.setWorkspaceId(ws.getId());
                    entity.setSeverity(f.severity());
                    entity.setTitle(f.title());
                    entity.setLocation(f.location());
                    entity.setRuleId(f.ruleId());
                    entity.setMitigated(false);
                    findingRepo.save(entity);
                }

                List<AnalyzersService.ScannedFile> topFiles = scanResult.files().stream().limit(10).toList();
                for (AnalyzersService.ScannedFile f : topFiles) {
                    ContextDocumentEntity doc = new ContextDocumentEntity();
                    doc.setWorkspaceId(ws.getId());
                    doc.setTitle(f.path());
                    doc.setKind("Code");
                    doc.setDivision("Developer Scan");
                    doc.setContent(f.contentPreview());
                    doc.setSummary(f.summary());
                    doc.setTokenEstimate(Math.max(1, Math.round(f.bytes() / 4.0f)));
                    doc.setByteSize(f.bytes());
                    doc.setStatus("Indexed");
                    doc.setLinkedNodes(List.of("node-gateway", "node-auth"));
                    docRepo.save(doc);
                }

                workspaceService.recordAudit(ws.getId(), "Developer & Security",
                        "Scanned workspace directory \"" + scanResult.scannedDir() + "\"",
                        ws.getOperatorName(),
                        Map.of("files", scanResult.fileCount(),
                               "lines", scanResult.totalLines(),
                               "findings", scanResult.secretFindings().size()));
                persisted = true;
            } catch (Exception ignored) {
            }
        }

        return Map.of("persisted", persisted, "health", health.toMap(), "scan", scanResult);
    }
}
