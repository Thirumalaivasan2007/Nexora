package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.AuditLogEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.domain.WorkspaceMemberEntity;
import ai.nexora.backend.repository.AuditLogRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.repository.WorkspaceMemberRepository;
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
    private final WorkspaceRepository workspaceRepo;
    private final WorkspaceMemberRepository memberRepo;
    private final UserRepository userRepo;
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
            WorkspaceMemberRepository memberRepo,
            UserRepository userRepo,
            AuditLogRepository auditRepo,
            NexoraProperties properties) {
        this.workspaceRepo = workspaceRepo;
        this.memberRepo = memberRepo;
        this.userRepo = userRepo;
        this.auditRepo = auditRepo;
        this.properties = properties;
    }

    public WorkspaceMemberEntity ensureMembership(UUID workspaceId, UUID userId, String role, String status) {
        String normalizedRole = ("admin".equals(role) || "developer".equals(role) || "viewer".equals(role))
                ? role
                : "developer";
        String normalizedStatus = "pending".equals(status) ? "pending" : "active";
        WorkspaceMemberEntity member = memberRepo.findByWorkspaceIdAndUserId(workspaceId, userId)
                .orElseGet(WorkspaceMemberEntity::new);
        member.setWorkspaceId(workspaceId);
        member.setUserId(userId);
        member.setRole(normalizedRole);
        member.setStatus(normalizedStatus);
        return memberRepo.save(member);
    }

    public WorkspaceEntity createWorkspaceForOwner(String ownerName, String email) {
        String cleanName = (ownerName != null && !ownerName.isBlank()) ? ownerName.trim() : "My";
        String firstWord = cleanName.split("\\s+")[0];
        String domain = (email != null && email.contains("@"))
                ? email.substring(email.indexOf('@') + 1).toLowerCase()
                : "Personal Workspace";
        String org = (domain.equals("gmail.com") || domain.equals("outlook.com") || domain.equals("yahoo.com"))
                ? cleanName + " Team"
                : domain;

        WorkspaceEntity ws = new WorkspaceEntity();
        ws.setSlug("ws-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        ws.setName(firstWord + "'s Workspace");
        ws.setOrganization(org);
        ws.setOperatorName(cleanName);
        ws.setOperatorRole("Workspace Admin");
        ws.setConnectedSources(List.of());
        ws.setActiveDivisions(List.of(
                "context", "developer", "verify", "agents", "workflows",
                "twin", "security", "data", "operations", "platform"
        ));
        return workspaceRepo.save(ws);
    }

    public WorkspaceEntity getWorkspaceForSession(AuthSessionService.ActiveSession session, WorkspaceUpdate update) {
        WorkspaceEntity ws = null;
        if (session.workspaceId() != null) {
            Optional<WorkspaceEntity> opt = workspaceRepo.findById(session.workspaceId());
            if (opt.isPresent()) {
                ws = opt.get();
            }
        }

        if (ws == null) {
            ws = createWorkspaceForOwner(session.name(), session.email());
            Optional<UserEntity> userOpt = userRepo.findById(session.userId());
            if (userOpt.isPresent()) {
                UserEntity u = userOpt.get();
                u.setWorkspaceId(ws.getId());
                userRepo.save(u);
            }
        }

        if (update != null) {
            if (update.name() != null && !update.name().isBlank()) ws.setName(update.name());
            if (update.organization() != null && !update.organization().isBlank()) ws.setOrganization(update.organization());
            if (update.operatorName() != null && !update.operatorName().isBlank()) ws.setOperatorName(update.operatorName());
            if (update.operatorRole() != null && !update.operatorRole().isBlank()) ws.setOperatorRole(update.operatorRole());
            if (update.connectedSources() != null) ws.setConnectedSources(update.connectedSources());
            if (update.activeDivisions() != null) ws.setActiveDivisions(update.activeDivisions());
            ws.setUpdatedAt(OffsetDateTime.now());
            ws = workspaceRepo.save(ws);
        }
        return ws;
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

    public List<AuditLogEntity> getRecentAudits(UUID workspaceId, int limit) {
        if (workspaceId == null) return List.of();
        return auditRepo.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId, PageRequest.of(0, limit));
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
