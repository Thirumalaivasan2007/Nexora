package ai.nexora.backend.controller;

import ai.nexora.backend.domain.AiUsageLogEntity;
import ai.nexora.backend.domain.AuditLogEntity;
import ai.nexora.backend.domain.BackgroundJobEntity;
import ai.nexora.backend.domain.ContextDocumentEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.VerificationClaimEntity;
import ai.nexora.backend.domain.WorkflowEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.domain.WorkspaceIntegrationEntity;
import ai.nexora.backend.domain.WorkspaceNotificationEntity;
import ai.nexora.backend.domain.WorkspaceProjectEntity;
import ai.nexora.backend.domain.WorkspaceSettingEntity;
import ai.nexora.backend.repository.AgentRepository;
import ai.nexora.backend.repository.AiUsageLogRepository;
import ai.nexora.backend.repository.AuditLogRepository;
import ai.nexora.backend.repository.BackgroundJobRepository;
import ai.nexora.backend.repository.ContextDocumentRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.repository.VerificationClaimRepository;
import ai.nexora.backend.repository.WorkflowRepository;
import ai.nexora.backend.repository.WorkspaceIntegrationRepository;
import ai.nexora.backend.repository.WorkspaceNotificationRepository;
import ai.nexora.backend.repository.WorkspaceProjectRepository;
import ai.nexora.backend.repository.WorkspaceSettingRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.PublicHttpClientService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/platform")
public class PlatformOpsController {
    private final AuthSessionService sessionService;
    private final WorkspaceService workspaceService;
    private final AiUsageLogRepository usageRepo;
    private final WorkspaceSettingRepository settingRepo;
    private final WorkspaceNotificationRepository notifRepo;
    private final WorkspaceProjectRepository projectRepo;
    private final WorkspaceIntegrationRepository integrationRepo;
    private final BackgroundJobRepository jobRepo;
    private final ContextDocumentRepository docRepo;
    private final WorkflowRepository workflowRepo;
    private final VerificationClaimRepository claimRepo;
    private final AgentRepository agentRepo;
    private final AuditLogRepository auditRepo;
    private final UserRepository userRepo;
    private final AuthCryptoService crypto;
    private final PublicHttpClientService httpService;

    public PlatformOpsController(
            AuthSessionService sessionService,
            WorkspaceService workspaceService,
            AiUsageLogRepository usageRepo,
            WorkspaceSettingRepository settingRepo,
            WorkspaceNotificationRepository notifRepo,
            WorkspaceProjectRepository projectRepo,
            WorkspaceIntegrationRepository integrationRepo,
            BackgroundJobRepository jobRepo,
            ContextDocumentRepository docRepo,
            WorkflowRepository workflowRepo,
            VerificationClaimRepository claimRepo,
            AgentRepository agentRepo,
            AuditLogRepository auditRepo,
            UserRepository userRepo,
            AuthCryptoService crypto,
            PublicHttpClientService httpService) {
        this.sessionService = sessionService;
        this.workspaceService = workspaceService;
        this.usageRepo = usageRepo;
        this.settingRepo = settingRepo;
        this.notifRepo = notifRepo;
        this.projectRepo = projectRepo;
        this.integrationRepo = integrationRepo;
        this.jobRepo = jobRepo;
        this.docRepo = docRepo;
        this.workflowRepo = workflowRepo;
        this.claimRepo = claimRepo;
        this.agentRepo = agentRepo;
        this.auditRepo = auditRepo;
        this.userRepo = userRepo;
        this.crypto = crypto;
        this.httpService = httpService;
    }

    // ==================== COST, USAGE & QUOTA (#134, #135) ====================

    @GetMapping("/usage")
    public Map<String, Object> getUsage(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        UUID wsId = session.workspaceId();
        OffsetDateTime monthStart = OffsetDateTime.now(ZoneOffset.UTC)
                .withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0);
        long monthTokens = usageRepo.sumTokensSince(wsId, monthStart);
        long monthCostMicroUsd = usageRepo.sumCostMicroUsdSince(wsId, monthStart);
        WorkspaceSettingEntity settings = settingRepo.findById(wsId).orElseGet(() -> {
            WorkspaceSettingEntity s = new WorkspaceSettingEntity();
            s.setWorkspaceId(wsId);
            return s;
        });
        List<AiUsageLogEntity> allRecent = usageRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(wsId);
        List<AiUsageLogEntity> recent = "admin".equals(session.role())
                ? allRecent
                : allRecent.stream()
                        .filter(l -> session.email().equalsIgnoreCase(l.getActor()))
                        .toList();
        List<BackgroundJobEntity> jobs = jobRepo.findTop30ByWorkspaceIdOrderByCreatedAtDesc(wsId);
        return Map.of(
                "monthlyTokensUsed", monthTokens,
                "monthlyTokenLimit", settings.getMonthlyTokenLimit(),
                "estimatedMonthCostUsd", Math.round((monthCostMicroUsd / 1_000_000.0) * 10000.0) / 10000.0,
                "retentionDays", settings.getRetentionDays(),
                "piiRedactionEnabled", settings.isPiiRedactionEnabled(),
                "recentLogs", recent,
                "backgroundJobs", jobs
        );
    }

    @PatchMapping("/settings")
    public Map<String, Object> updateSettings(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        WorkspaceSettingEntity s = settingRepo.findById(session.workspaceId()).orElseGet(() -> {
            WorkspaceSettingEntity entity = new WorkspaceSettingEntity();
            entity.setWorkspaceId(session.workspaceId());
            return entity;
        });
        if (body.get("monthlyTokenLimit") instanceof Number n) {
            s.setMonthlyTokenLimit(Math.max(10_000, n.intValue()));
        }
        if (body.get("retentionDays") instanceof Number n) {
            s.setRetentionDays(Math.max(7, Math.min(3650, n.intValue())));
        }
        if (body.get("piiRedactionEnabled") instanceof Boolean b) {
            s.setPiiRedactionEnabled(b);
        }
        s.setUpdatedAt(OffsetDateTime.now());
        settingRepo.save(s);
        return Map.of("ok", true, "settings", s);
    }

    // ==================== GLOBAL SEARCH (#146) ====================

    @GetMapping("/search")
    public Map<String, Object> globalSearch(@RequestParam(required = false) String q, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String query = q != null ? q.trim().toLowerCase() : "";
        UUID wsId = session.workspaceId();
        List<Map<String, Object>> results = new ArrayList<>();
        if (query.isEmpty()) return Map.of("results", results);

        for (ContextDocumentEntity d : docRepo.searchDocuments(wsId, query).stream().limit(6).toList()) {
            results.add(Map.of("type", "Document", "title", d.getTitle(),
                    "subtitle", d.getKind() + " · " + d.getSummary(), "href", "/workspace/context"));
        }
        for (VerificationClaimEntity c : claimRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(wsId)) {
            if (c.getClaim().toLowerCase().contains(query) || c.getCitation().toLowerCase().contains(query)) {
                results.add(Map.of("type", "Verification", "title", c.getClaim(),
                        "subtitle", c.getStatus() + " (" + c.getConfidence() + "%)", "href", "/workspace/verify"));
            }
        }
        for (WorkflowEntity w : workflowRepo.findTop20ByWorkspaceIdOrderByCreatedAtDesc(wsId)) {
            if (w.getName().toLowerCase().contains(query)) {
                results.add(Map.of("type", "Workflow", "title", w.getName(),
                        "subtitle", w.getSchedule(), "href", "/workspace/workflows"));
            }
        }
        for (var a : agentRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(wsId)) {
            if (a.getName().toLowerCase().contains(query) || a.getRole().toLowerCase().contains(query)) {
                results.add(Map.of("type", "Agent", "title", a.getName(),
                        "subtitle", a.getRole(), "href", "/workspace/agents"));
            }
        }
        return Map.of("results", results.stream().limit(15).toList());
    }

    // ==================== NOTIFICATIONS (#145) ====================

    @GetMapping("/notifications")
    public Map<String, Object> listNotifications(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        List<WorkspaceNotificationEntity> items = notifRepo
                .findTop30ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        long unread = notifRepo.countByWorkspaceIdAndReadAtIsNull(session.workspaceId());
        return Map.of("notifications", items, "unreadCount", unread);
    }

    @PostMapping("/notifications/read-all")
    public Map<String, Object> markAllRead(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        List<WorkspaceNotificationEntity> items = notifRepo
                .findTop30ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        OffsetDateTime now = OffsetDateTime.now();
        for (WorkspaceNotificationEntity n : items) {
            if (n.getReadAt() == null) {
                n.setReadAt(now);
                notifRepo.save(n);
            }
        }
        return Map.of("ok", true);
    }

    // ==================== USER PROFILE MANAGER (#147) ====================

    @PatchMapping("/profile")
    public Map<String, Object> updateProfile(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        UserEntity user = userRepo.findById(session.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        String name = body.get("name") instanceof String s ? s.trim() : "";
        String newPassword = body.get("newPassword") instanceof String s ? s : "";
        if (!name.isEmpty()) {
            if (name.length() < 2 || name.length() > 100) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Name must be 2 to 100 characters.");
            }
            user.setName(name);
        }
        if (!newPassword.isEmpty()) {
            if (newPassword.length() < 8 || newPassword.length() > 128) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters.");
            }
            user.setPasswordHash(crypto.hashPassword(newPassword));
        }
        userRepo.save(user);
        workspaceService.recordAudit(session.workspaceId(), "Profile",
                "Updated account profile", user.getEmail(), Map.of());
        return Map.of("ok", true, "name", user.getName());
    }

    // ==================== PROJECTS & INTEGRATIONS (#130, #132, #142) ====================

    @GetMapping("/projects")
    public Map<String, Object> listProjects(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        return Map.of("projects", projectRepo.findByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId()));
    }

    @PostMapping("/projects")
    public Map<String, Object> createProject(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String name = body.get("name") instanceof String s ? s.trim() : "";
        String desc = body.get("description") instanceof String s ? s.trim() : "";
        if (name.length() < 2) throw new ApiException(HttpStatus.BAD_REQUEST, "Project name required.");
        WorkspaceProjectEntity p = new WorkspaceProjectEntity();
        p.setWorkspaceId(session.workspaceId());
        p.setName(name);
        p.setDescription(desc);
        p.setCreatedBy(session.email());
        return Map.of("ok", true, "project", projectRepo.save(p));
    }

    @GetMapping("/integrations")
    public Map<String, Object> listIntegrations(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        return Map.of("integrations", integrationRepo.findByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId()));
    }

    @PostMapping("/integrations")
    public Map<String, Object> addIntegration(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String kind = body.get("kind") instanceof String s ? s.trim() : "mcp";
        String name = body.get("name") instanceof String s ? s.trim() : "";
        String url = body.get("endpointUrl") instanceof String s ? s.trim() : "";
        if (name.length() < 2) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide integration name and valid public https:// endpoint URL.");
        }
        String safeUrl = httpService.validatePublicHttpsUri(url).toString();
        WorkspaceIntegrationEntity i = new WorkspaceIntegrationEntity();
        i.setWorkspaceId(session.workspaceId());
        i.setKind(kind);
        i.setName(name);
        i.setEndpointUrl(safeUrl);
        return Map.of("ok", true, "integration", integrationRepo.save(i));
    }

    @DeleteMapping("/integrations")
    public Map<String, Object> deleteIntegration(@RequestParam String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        UUID iid = UUID.fromString(id.trim());
        WorkspaceIntegrationEntity entity = integrationRepo.findById(iid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Integration not found."));
        if (!entity.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        integrationRepo.deleteById(iid);
        return Map.of("ok", true);
    }

    // ==================== FULL WORKSPACE BACKUP EXPORT (#140) ====================

    @GetMapping("/export")
    public Map<String, Object> exportWorkspaceBackup(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        UUID wsId = session.workspaceId();
        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        List<ContextDocumentEntity> docs = docRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(wsId);
        List<VerificationClaimEntity> claims = claimRepo.findTop50ByWorkspaceIdOrderByCreatedAtDesc(wsId);
        List<WorkflowEntity> wfs = workflowRepo.findTop20ByWorkspaceIdOrderByCreatedAtDesc(wsId);
        List<AuditLogEntity> audits = auditRepo.findByWorkspaceIdOrderByCreatedAtDesc(wsId, PageRequest.of(0, 100));

        Map<String, Object> bundle = new LinkedHashMap<>();
        bundle.put("exportedAt", OffsetDateTime.now().toString());
        bundle.put("workspace", ws);
        bundle.put("documents", docs);
        bundle.put("verificationClaims", claims);
        bundle.put("workflows", wfs);
        bundle.put("auditLogs", audits);
        workspaceService.recordAudit(wsId, "Backup & Recovery",
                "Exported full workspace JSON backup", session.email(), Map.of());
        return bundle;
    }
}
