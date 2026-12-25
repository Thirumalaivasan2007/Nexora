package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.AuditLogEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.AuditLogRepository;
import ai.nexora.backend.repository.WorkspaceRepository;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

@Service
public class WorkspaceService {
    public static final String DEFAULT_SLUG = "default-workspace";

    private final WorkspaceRepository workspaceRepo;
    private final AuditLogRepository auditRepo;
    private final NexoraProperties properties;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(6))
            .build();

    public record WorkspaceUpdate(
            String name,
            String organization,
            String operatorName,
            String operatorRole,
            List<String> connectedSources,
            List<String> activeDivisions
    ) {}

    public WorkspaceService(
            WorkspaceRepository workspaceRepo,
            AuditLogRepository auditRepo,
            NexoraProperties properties) {
        this.workspaceRepo = workspaceRepo;
        this.auditRepo = auditRepo;
        this.properties = properties;
    }

    public WorkspaceEntity getOrCreateWorkspace(WorkspaceUpdate update) {
        Optional<WorkspaceEntity> existingOpt = workspaceRepo.findBySlug(DEFAULT_SLUG);
        if (existingOpt.isPresent()) {
            WorkspaceEntity ws = existingOpt.get();
            if (update != null) {
                if (update.name() != null) ws.setName(update.name());
                if (update.organization() != null) ws.setOrganization(update.organization());
                if (update.operatorName() != null) ws.setOperatorName(update.operatorName());
                if (update.operatorRole() != null) ws.setOperatorRole(update.operatorRole());
                if (update.connectedSources() != null) ws.setConnectedSources(update.connectedSources());
                if (update.activeDivisions() != null) ws.setActiveDivisions(update.activeDivisions());
                ws.setUpdatedAt(OffsetDateTime.now());
                return workspaceRepo.save(ws);
            }
            return ws;
        }

        WorkspaceEntity ws = new WorkspaceEntity();
        ws.setSlug(DEFAULT_SLUG);
        ws.setName(update != null && update.name() != null ? update.name() : "NEXORA Enterprise Workspace");
        ws.setOrganization(update != null && update.organization() != null ? update.organization() : "Primary Organization");
        ws.setOperatorName(update != null && update.operatorName() != null ? update.operatorName() : "Workspace Owner");
        ws.setOperatorRole(update != null && update.operatorRole() != null ? update.operatorRole() : "Principal Architect");
        ws.setConnectedSources(update != null && update.connectedSources() != null
                ? update.connectedSources() : List.of("src/"));
        ws.setActiveDivisions(update != null && update.activeDivisions() != null
                ? update.activeDivisions() : List.of("context", "developer", "verify", "agents", "workflows"));
        return workspaceRepo.save(ws);
    }

    public void recordAudit(UUID workspaceId, String division, String action, String actor, Map<String, Object> metadata) {
        AuditLogEntity log = new AuditLogEntity();
        log.setWorkspaceId(workspaceId);
        log.setDivision(division);
        log.setAction(action);
        log.setActor(actor);
        log.setMetadata(metadata != null ? metadata : Map.of());
        auditRepo.save(log);
    }

    public List<AuditLogEntity> getRecentAudits(int limit) {
        return auditRepo.findAllByOrderByCreatedAtDesc(PageRequest.of(0, limit));
    }

    public String uploadToSupabaseBucket(String slug, String title, String content) {
        String baseUrl = properties.getSupabaseUrl();
        String key = properties.getSupabaseKey();
        if (baseUrl == null || baseUrl.isBlank() || key == null || key.isBlank()) {
            return null;
        }
        try {
            String safeName = title.replaceAll("[^a-zA-Z0-9._-]", "_");
            String objectPath = slug + "/" + System.currentTimeMillis() + "-" + safeName;
            String cleanBase = baseUrl.replaceAll("/+$", "");
            String url = cleanBase + "/storage/v1/object/nexora-context/"
                    + URLEncoder.encode(objectPath, StandardCharsets.UTF_8).replace("%2F", "/");

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + key)
                    .header("apikey", key)
                    .header("Content-Type", "text/plain; charset=utf-8")
                    .POST(HttpRequest.BodyPublishers.ofString(content, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                return "supabase://nexora-context/" + objectPath;
            }
        } catch (Exception ignored) {
        }
        return null;
    }
}
