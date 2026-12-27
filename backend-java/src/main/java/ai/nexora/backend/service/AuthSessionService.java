package ai.nexora.backend.service;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.AuditLogEntity;
import ai.nexora.backend.domain.AuthSessionEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.domain.WorkspaceMemberEntity;
import ai.nexora.backend.repository.AuditLogRepository;
import ai.nexora.backend.repository.AuthSessionRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.repository.WorkspaceMemberRepository;
import ai.nexora.backend.repository.WorkspaceRepository;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

@Service
public class AuthSessionService {
    private final AuthCryptoService crypto;
    private final UserRepository userRepo;
    private final WorkspaceRepository workspaceRepo;
    private final WorkspaceMemberRepository memberRepo;
    private final AuthSessionRepository sessionRepo;
    private final AuditLogRepository auditRepo;
    private final NexoraProperties properties;

    public record ActiveSession(
            UUID userId,
            UUID workspaceId,
            String email,
            String name,
            String role,
            boolean mfaEnabled,
            boolean mfaVerified,
            String provider,
            String tokenId
    ) {}

    public AuthSessionService(
            AuthCryptoService crypto,
            UserRepository userRepo,
            WorkspaceRepository workspaceRepo,
            WorkspaceMemberRepository memberRepo,
            AuthSessionRepository sessionRepo,
            AuditLogRepository auditRepo,
            NexoraProperties properties) {
        this.crypto = crypto;
        this.userRepo = userRepo;
        this.workspaceRepo = workspaceRepo;
        this.memberRepo = memberRepo;
        this.sessionRepo = sessionRepo;
        this.auditRepo = auditRepo;
        this.properties = properties;
    }

    public String getCookieValue(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        return Arrays.stream(cookies)
                .filter(c -> name.equals(c.getName()))
                .map(Cookie::getValue)
                .findFirst()
                .orElse(null);
    }

    public ActiveSession getServerSession(HttpServletRequest request) {
        String raw = getCookieValue(request, AuthCryptoService.SESSION_COOKIE);
        if (raw == null || raw.isBlank()) return null;

        AuthCryptoService.SessionPayload payload = crypto.verifySessionJwt(raw);
        if (payload == null) return null;

        if (!payload.tid().isBlank()) {
            Optional<AuthSessionEntity> stored = sessionRepo.findByTokenId(payload.tid());
            if (stored.isPresent() && (stored.get().getRevokedAt() != null
                    || stored.get().getExpiresAt().isBefore(OffsetDateTime.now()))) {
                return null;
            }
        }

        UUID uid;
        try {
            uid = UUID.fromString(payload.sub());
        } catch (IllegalArgumentException e) {
            return null;
        }

        Optional<UserEntity> userOpt = userRepo.findById(uid);
        if (userOpt.isEmpty() || "pending".equals(userOpt.get().getStatus())) {
            return null;
        }
        UserEntity u = userOpt.get();
        if (u.isMfaEnabled() && !payload.mfaVerified()) {
            return null;
        }
        UUID requestedWsId = parseUuidOrNull(payload.wid());
        WorkspaceMemberEntity activeMember = resolveActiveMembership(u, requestedWsId);

        return new ActiveSession(
                u.getId(), activeMember.getWorkspaceId(), u.getEmail(), u.getName(),
                normalizeRole(activeMember.getRole()),
                u.isMfaEnabled(), payload.mfaVerified(), payload.provider(), payload.tid()
        );
    }

    private UUID parseUuidOrNull(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return UUID.fromString(raw.trim());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private WorkspaceMemberEntity resolveActiveMembership(UserEntity u, UUID preferredWsId) {
        List<WorkspaceMemberEntity> allExisting = memberRepo.findByUserIdOrderByCreatedAtAsc(u.getId());
        if (allExisting.isEmpty() && u.getWorkspaceId() != null) {
            WorkspaceMemberEntity backfill = new WorkspaceMemberEntity();
            backfill.setWorkspaceId(u.getWorkspaceId());
            backfill.setUserId(u.getId());
            backfill.setRole(normalizeRole(u.getRole()));
            backfill.setStatus("active");
            memberRepo.save(backfill);
        }

        UUID targetWsId = preferredWsId != null ? preferredWsId : u.getWorkspaceId();
        if (targetWsId != null) {
            Optional<WorkspaceMemberEntity> match = memberRepo.findByWorkspaceIdAndUserId(targetWsId, u.getId());
            if (match.isPresent() && "active".equals(match.get().getStatus())) {
                return match.get();
            }
        }

        List<WorkspaceMemberEntity> activeList = memberRepo.findByUserIdAndStatusOrderByCreatedAtAsc(u.getId(), "active");
        if (!activeList.isEmpty()) {
            return activeList.get(0);
        }

        WorkspaceEntity ws = createDefaultWorkspaceForUser(u);
        u.setWorkspaceId(ws.getId());
        userRepo.save(u);

        WorkspaceMemberEntity created = new WorkspaceMemberEntity();
        created.setWorkspaceId(ws.getId());
        created.setUserId(u.getId());
        created.setRole("admin");
        created.setStatus("active");
        return memberRepo.save(created);
    }

    public List<Map<String, Object>> listWorkspacesForUser(UUID userId) {
        List<WorkspaceMemberEntity> memberships = memberRepo.findByUserIdAndStatusOrderByCreatedAtAsc(userId, "active");
        if (memberships.isEmpty()) return List.of();
        List<UUID> ids = memberships.stream().map(WorkspaceMemberEntity::getWorkspaceId).toList();
        Map<UUID, WorkspaceEntity> wsMap = new LinkedHashMap<>();
        for (WorkspaceEntity ws : workspaceRepo.findAllById(ids)) {
            wsMap.put(ws.getId(), ws);
        }
        return memberships.stream()
                .filter(m -> wsMap.containsKey(m.getWorkspaceId()))
                .map(m -> {
                    WorkspaceEntity ws = wsMap.get(m.getWorkspaceId());
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", ws.getId().toString());
                    item.put("name", ws.getName());
                    item.put("organization", ws.getOrganization());
                    item.put("role", normalizeRole(m.getRole()));
                    return item;
                })
                .toList();
    }

    private WorkspaceEntity createDefaultWorkspaceForUser(UserEntity u) {
        String firstWord = u.getName().split("\\s+")[0];
        WorkspaceEntity ws = new WorkspaceEntity();
        ws.setSlug("ws-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        ws.setName(firstWord + "'s Workspace");
        ws.setOrganization("Primary Workspace");
        ws.setOperatorName(u.getName());
        ws.setOperatorRole("Workspace Admin");
        ws.setConnectedSources(List.of());
        ws.setActiveDivisions(List.of(
                "context", "developer", "verify", "agents", "workflows",
                "twin", "security", "data", "operations", "platform"
        ));
        return workspaceRepo.save(ws);
    }

    public AuthCryptoService.MfaPendingPayload getPendingMfaSession(HttpServletRequest request) {
        String raw = getCookieValue(request, AuthCryptoService.MFA_PENDING_COOKIE);
        if (raw == null || raw.isBlank()) return null;
        return crypto.verifyMfaPendingJwt(raw);
    }

    public ActiveSession requireSession(HttpServletRequest request, String... allowedRoles) {
        ActiveSession session = getServerSession(request);
        if (session == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED,
                    "Authentication required. Sign in to access this workspace endpoint.");
        }
        if (allowedRoles != null && allowedRoles.length > 0) {
            boolean ok = Arrays.asList(allowedRoles).contains(session.role());
            if (!ok) {
                throw new ApiException(HttpStatus.FORBIDDEN,
                        "Permission denied. Role \"" + session.role()
                                + "\" cannot perform this action (requires "
                                + String.join(" or ", allowedRoles) + ").");
            }
        }
        return session;
    }

    public Map<String, Object> issueFullSession(
            UserEntity user,
            String provider,
            boolean mfaVerified,
            HttpServletResponse response,
            Map<String, Object> extras) {
        return issueFullSessionForWorkspace(user, null, provider, mfaVerified, response, extras);
    }

    public Map<String, Object> issueFullSessionForWorkspace(
            UserEntity user,
            UUID preferredWorkspaceId,
            String provider,
            boolean mfaVerified,
            HttpServletResponse response,
            Map<String, Object> extras) {
        WorkspaceMemberEntity activeMember = resolveActiveMembership(user, preferredWorkspaceId);
        UUID activeWsId = activeMember.getWorkspaceId();
        String activeRole = normalizeRole(activeMember.getRole());

        user.setWorkspaceId(activeWsId);

        String tid = UUID.randomUUID().toString();
        String jwt = crypto.signSessionJwt(new AuthCryptoService.SessionPayload(
                user.getId().toString(),
                activeWsId.toString(),
                user.getEmail(),
                user.getName(),
                activeRole,
                provider,
                mfaVerified,
                tid
        ));

        AuthSessionEntity sessionRow = new AuthSessionEntity();
        sessionRow.setUserId(user.getId());
        sessionRow.setTokenId(tid);
        sessionRow.setProvider(provider);
        sessionRow.setExpiresAt(OffsetDateTime.now().plusDays(7));
        sessionRepo.save(sessionRow);

        user.setLastLoginAt(OffsetDateTime.now());
        userRepo.save(user);

        setCookie(response, AuthCryptoService.SESSION_COOKIE, jwt, 7L * 24 * 60 * 60);
        deleteCookie(response, AuthCryptoService.MFA_PENDING_COOKIE);

        Map<String, Object> userDto = new LinkedHashMap<>();
        userDto.put("id", user.getId().toString());
        userDto.put("userId", user.getId().toString());
        userDto.put("workspaceId", activeWsId.toString());
        userDto.put("email", user.getEmail());
        userDto.put("name", user.getName());
        userDto.put("role", activeRole);
        userDto.put("mfaEnabled", user.isMfaEnabled());
        userDto.put("provider", provider);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", true);
        body.put("user", userDto);
        body.put("workspaces", listWorkspacesForUser(user.getId()));
        if (extras != null) body.putAll(extras);
        return body;
    }

    public Map<String, Object> issueMfaChallenge(
            UserEntity user,
            String provider,
            HttpServletResponse response) {
        String pendingJwt = crypto.signMfaPendingJwt(new AuthCryptoService.MfaPendingPayload(
                user.getId().toString(),
                user.getEmail(),
                provider
        ));
        setCookie(response, AuthCryptoService.MFA_PENDING_COOKIE, pendingJwt, 600);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", true);
        body.put("requiresMfa", true);
        body.put("email", user.getEmail());
        return body;
    }

    public int revokeAllUserSessions(UUID userId) {
        if (userId == null) return 0;
        return sessionRepo.revokeAllActiveByUserId(userId, OffsetDateTime.now());
    }

    public boolean rotateSessionIfRequestedOrStale(
            ActiveSession session,
            boolean forceRotate,
            HttpServletResponse response) {
        if (session == null || session.tokenId() == null || session.tokenId().isBlank()) return false;
        Optional<AuthSessionEntity> currentOpt = sessionRepo.findByTokenId(session.tokenId());
        if (currentOpt.isEmpty()) return false;
        AuthSessionEntity current = currentOpt.get();
        if (current.getRevokedAt() != null) return false;

        boolean stale = current.getCreatedAt().isBefore(OffsetDateTime.now().minusHours(12));
        if (!forceRotate && !stale) return false;

        UserEntity user = userRepo.findById(session.userId()).orElse(null);
        if (user == null || !"active".equals(user.getStatus())) return false;

        sessionRepo.revokeByTokenId(session.tokenId(), OffsetDateTime.now());
        issueFullSessionForWorkspace(
                user, session.workspaceId(), session.provider(), session.mfaVerified(), response, Map.of());
        return true;
    }

    public void setCookie(HttpServletResponse response, String name, String value, long maxAgeSeconds) {
        boolean secure = properties.getAppUrl().startsWith("https://");
        ResponseCookie cookie = ResponseCookie.from(name, value)
                .httpOnly(true)
                .sameSite("Lax")
                .path("/")
                .secure(secure)
                .maxAge(maxAgeSeconds)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    public void deleteCookie(HttpServletResponse response, String name) {
        boolean secure = properties.getAppUrl().startsWith("https://");
        ResponseCookie cookie = ResponseCookie.from(name, "")
                .httpOnly(true)
                .sameSite("Lax")
                .path("/")
                .secure(secure)
                .maxAge(0)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    public void recordAuthAudit(UUID workspaceId, String division, String action, String actor, Map<String, Object> metadata) {
        AuditLogEntity log = new AuditLogEntity();
        log.setWorkspaceId(workspaceId);
        log.setDivision(division == null || division.isBlank() ? "Auth & Security" : division);
        log.setAction(action);
        log.setActor(actor);
        log.setMetadata(metadata != null ? metadata : Map.of());
        auditRepo.save(log);
    }

    public String normalizeRole(String role) {
        if ("admin".equals(role) || "developer".equals(role) || "viewer".equals(role)) {
            return role;
        }
        return "developer";
    }
}
