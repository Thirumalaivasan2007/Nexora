package ai.nexora.backend.controller;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.AuditLogEntity;
import ai.nexora.backend.domain.InvitationEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.repository.AuditLogRepository;
import ai.nexora.backend.repository.InvitationRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/team")
public class TeamController {
    private final AuthSessionService sessionService;
    private final UserRepository userRepo;
    private final InvitationRepository inviteRepo;
    private final AuditLogRepository auditRepo;
    private final NexoraProperties properties;

    public TeamController(
            AuthSessionService sessionService,
            UserRepository userRepo,
            InvitationRepository inviteRepo,
            AuditLogRepository auditRepo,
            NexoraProperties properties) {
        this.sessionService = sessionService;
        this.userRepo = userRepo;
        this.inviteRepo = inviteRepo;
        this.auditRepo = auditRepo;
        this.properties = properties;
    }

    @GetMapping
    public Map<String, Object> listTeam(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        UUID workspaceId = session.workspaceId();

        List<UserEntity> members = userRepo.findTop100ByWorkspaceIdOrderByCreatedAtDesc(workspaceId);
        List<InvitationEntity> invites = inviteRepo.findTop100ByWorkspaceIdOrderByCreatedAtDesc(workspaceId);
        List<AuditLogEntity> logs = auditRepo.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId, PageRequest.of(0, 25));
        String baseUrl = properties.getAppUrl();

        List<Map<String, Object>> memberDtos = members.stream().map(m -> {
            Optional<InvitationEntity> pending = "pending".equals(m.getStatus())
                    ? invites.stream()
                        .filter(i -> i.getEmail().equalsIgnoreCase(m.getEmail()) && "pending".equals(i.getStatus()))
                        .findFirst()
                    : Optional.empty();

            Map<String, Object> dto = new LinkedHashMap<>();
            dto.put("id", m.getId().toString());
            dto.put("email", m.getEmail());
            dto.put("name", m.getName());
            dto.put("role", sessionService.normalizeRole(m.getRole()));
            dto.put("status", "pending".equals(m.getStatus()) ? "pending" : "active");
            dto.put("mfaEnabled", m.isMfaEnabled());
            dto.put("emailVerified", m.isEmailVerified());
            dto.put("lastLoginAt", m.getLastLoginAt());
            dto.put("createdAt", m.getCreatedAt());
            if (pending.isPresent()) {
                InvitationEntity inv = pending.get();
                Map<String, Object> pMap = new LinkedHashMap<>();
                pMap.put("id", inv.getId().toString());
                pMap.put("invitedBy", inv.getInvitedBy());
                pMap.put("expiresAt", inv.getExpiresAt());
                pMap.put("acceptUrl", baseUrl + "/invite/" + inv.getToken());
                dto.put("pendingInvite", pMap);
            } else {
                dto.put("pendingInvite", null);
            }
            return dto;
        }).toList();

        List<Map<String, Object>> inviteDtos = invites.stream().map(i -> {
            Map<String, Object> im = new LinkedHashMap<>();
            im.put("id", i.getId().toString());
            im.put("email", i.getEmail());
            im.put("name", i.getName());
            im.put("role", sessionService.normalizeRole(i.getRole()));
            im.put("invitedBy", i.getInvitedBy());
            im.put("token", i.getToken());
            im.put("status", i.getStatus());
            im.put("expiresAt", i.getExpiresAt());
            im.put("acceptedAt", i.getAcceptedAt());
            im.put("createdAt", i.getCreatedAt());
            im.put("acceptUrl", baseUrl + "/invite/" + i.getToken());
            return im;
        }).toList();

        return Map.of(
                "members", memberDtos,
                "invites", inviteDtos,
                "auditLogs", logs
        );
    }

    @PatchMapping
    public Map<String, Object> updateRole(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String userIdStr = body.get("userId") instanceof String s ? s.trim() : "";
        String role = body.get("role") instanceof String s ? s.trim() : "";

        if (userIdStr.isEmpty() || (!"admin".equals(role) && !"developer".equals(role) && !"viewer".equals(role))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid role payload.");
        }

        UUID uid;
        try {
            uid = UUID.fromString(userIdStr);
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid userId.");
        }

        UserEntity target = userRepo.findById(uid)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        if (target.getWorkspaceId() == null || !target.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "User does not belong to this workspace.");
        }

        if ("admin".equals(target.getRole()) && !"admin".equals(role)) {
            long adminCount = userRepo.countByWorkspaceIdAndRoleAndStatus(session.workspaceId(), "admin", "active");
            if (adminCount <= 1) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Cannot demote the only remaining active Admin in your workspace.");
            }
        }

        String oldRole = target.getRole();
        target.setRole(role);
        userRepo.save(target);

        sessionService.recordAuthAudit(session.workspaceId(), "Auth & Security",
                "Changed " + target.getEmail() + " role from " + oldRole + " to " + role,
                session.email(), Map.of());

        return Map.of("ok", true);
    }
}
