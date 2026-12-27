package ai.nexora.backend.controller;

import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.SecurityFindingEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.SecurityFindingRepository;
import ai.nexora.backend.service.AnalyzersService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.WorkspaceService;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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
    private final GeminiService geminiService;

    public ScanController(
            AuthSessionService sessionService,
            AnalyzersService analyzers,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            SecurityFindingRepository findingRepo,
            ContextDocumentRepository docRepo,
            GeminiService geminiService) {
        this.sessionService = sessionService;
        this.analyzers = analyzers;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.findingRepo = findingRepo;
        this.docRepo = docRepo;
        this.geminiService = geminiService;
    }

    @PostMapping
    public Map<String, Object> scan(@RequestBody(required = false) Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String customTitle = body != null && body.get("filename") instanceof String s && !s.isBlank()
                ? s.trim() : "snippet.ts";
        String customCode = body != null && body.get("code") instanceof String s ? s : "";
        boolean persist = body != null && body.get("persistToContext") instanceof Boolean b && b;

        DatabaseHealthService.HealthStatus health = healthService.check();
        WorkspaceEntity ws = health.connected() ? workspaceService.getWorkspaceForSession(session, null) : null;

        List<AnalyzersService.CodeArtifactInput> artifacts = new ArrayList<>();
        String scopeLabel = "Workspace Context Corpus";

        if (!customCode.isBlank()) {
            artifacts.add(new AnalyzersService.CodeArtifactInput(customTitle, customCode));
            scopeLabel = customTitle;
        } else if (ws != null) {
            List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(ws.getId());
            for (ContextDocumentEntity doc : docs) {
                artifacts.add(new AnalyzersService.CodeArtifactInput(doc.getTitle(), doc.getContent()));
            }
        }

        AnalyzersService.RepoScanResult scanResult = analyzers.scanWorkspaceArtifacts(scopeLabel, artifacts);
        boolean persisted = false;

        if (health.connected() && ws != null) {
            try {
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

                if (persist && !customCode.isBlank()) {
                    ContextDocumentEntity doc = new ContextDocumentEntity();
                    doc.setWorkspaceId(ws.getId());
                    doc.setTitle(customTitle);
                    doc.setKind("Code");
                    doc.setDivision("Developer Scan");
                    doc.setContent(customCode);
                    doc.setSummary("Analyzed code artifact (" + scanResult.totalLines() + " lines)");
                    int bytes = customCode.getBytes(StandardCharsets.UTF_8).length;
                    doc.setTokenEstimate(Math.max(1, Math.round(customCode.length() / 4.0f)));
                    doc.setByteSize(bytes);
                    doc.setStatus("Indexed");
                    doc.setLinkedNodes(List.of("node-gateway", "node-auth"));
                    docRepo.save(doc);
                }

                workspaceService.recordAudit(ws.getId(), "Developer & Security",
                        "Scanned workspace code (" + scanResult.fileCount() + " artifacts, "
                                + scanResult.secretFindings().size() + " findings)",
                        session.name(),
                        Map.of("files", scanResult.fileCount(),
                               "lines", scanResult.totalLines(),
                               "findings", scanResult.secretFindings().size()));
                persisted = true;
            } catch (Exception ignored) {
            }
        }

        String aiSummary = geminiService.summarizeCodeScan(scopeLabel, scanResult, artifacts).orElse(null);
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("persisted", persisted);
        resp.put("health", health.toMap());
        resp.put("scan", scanResult);
        resp.put("aiSummary", aiSummary);
        return resp;
    }
}
