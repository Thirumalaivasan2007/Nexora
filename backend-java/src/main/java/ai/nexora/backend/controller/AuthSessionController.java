package ai.nexora.backend.controller;

import ai.nexora.backend.config.EnvBootstrap;
import ai.nexora.backend.domain.AuthSessionEntity;
import ai.nexora.backend.domain.SamlConnectionEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceMemberEntity;
import ai.nexora.backend.repository.AuthSessionRepository;
import ai.nexora.backend.repository.SamlConnectionRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.repository.WorkspaceMemberRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.EmailService;
import ai.nexora.backend.service.MfaPolicyService;
import ai.nexora.backend.service.OAuthProviderService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthSessionController {
    private final AuthSessionService sessionService;
    private final AuthSessionRepository sessionRepo;
    private final SamlConnectionRepository samlRepo;
    private final WorkspaceMemberRepository memberRepo;
    private final UserRepository userRepo;
    private final OAuthProviderService oauthService;
    private final EmailService emailService;
    private final MfaPolicyService mfaPolicy;

    public AuthSessionController(
            AuthSessionService sessionService,
            AuthSessionRepository sessionRepo,
            SamlConnectionRepository samlRepo,
            WorkspaceMemberRepository memberRepo,
            UserRepository userRepo,
            OAuthProviderService oauthService,
            EmailService emailService,
            MfaPolicyService mfaPolicy) {
        this.sessionService = sessionService;
        this.sessionRepo = sessionRepo;
        this.samlRepo = samlRepo;
        this.memberRepo = memberRepo;
        this.userRepo = userRepo;
        this.oauthService = oauthService;
        this.emailService = emailService;
        this.mfaPolicy = mfaPolicy;
    }

    @GetMapping("/session")
    public Map<String, Object> getSession(HttpServletRequest request, HttpServletResponse response) {
        AuthSessionService.ActiveSession session = sessionService.getServerSession(request);
        if (session != null) {
            sessionService.rotateSessionIfRequestedOrStale(session, false, response);
        }
        AuthCryptoService.MfaPendingPayload pendingMfa = sessionService.getPendingMfaSession(request);

        Map<String, Object> oauthMap = new LinkedHashMap<>();
        oauthMap.put("google", oauthService.getConfig("google") != null);
        oauthMap.put("github", oauthService.getConfig("github") != null);
        oauthMap.put("microsoft", oauthService.getConfig("microsoft") != null);
        oauthMap.put("oidc", oauthService.getConfig("oidc") != null);
        String oidcName = EnvBootstrap.get("OIDC_DISPLAY_NAME");
        oauthMap.put("oidcName", oidcName.isBlank() ? "Enterprise OIDC" : oidcName);

        List<SamlConnectionEntity> rawSaml = session != null && session.workspaceId() != null
                ? samlRepo.findByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId())
                : List.of();

        List<Map<String, Object>> samlConnections = rawSaml.stream()
                .filter(SamlConnectionEntity::isActive)
                .map(s -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", s.getId().toString());
                    m.put("name", s.getName());
                    m.put("domain", s.getDomain());
                    m.put("defaultRole", sessionService.normalizeRole(s.getDefaultRole()));
                    return m;
                })
                .toList();

        boolean samlConfigured = samlRepo.findAllByOrderByCreatedAtDesc().stream()
                .anyMatch(SamlConnectionEntity::isActive);

        Map<String, Object> providers = new LinkedHashMap<>();
        providers.put("password", true);
        providers.put("emailOtp", true);
        providers.put("totpMfa", true);
        providers.put("smtpConfigured", emailService.isSmtpConfigured());
        providers.put("oauth", oauthMap);
        providers.put("samlConfigured", samlConfigured);
        providers.put("samlConnections", samlConnections);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("authenticated", session != null);
        resp.put("user", session);
        resp.put("adminMfaRequired", session != null && mfaPolicy.isAdminMfaEnforced(session.workspaceId()));
        resp.put("workspaces", session != null ? sessionService.listWorkspacesForUser(session.userId()) : List.of());
        resp.put("pendingMfa", pendingMfa != null ? Map.of("email", pendingMfa.email()) : null);
        resp.put("providers", providers);
        return resp;
    }

    @PostMapping("/switch-workspace")
    public Map<String, Object> switchWorkspace(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request,
            HttpServletResponse response) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String wsIdRaw = body != null && body.get("workspaceId") instanceof String s ? s.trim() : "";
        if (wsIdRaw.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Workspace ID is required.");
        }

        UUID targetWsId;
        try {
            targetWsId = UUID.fromString(wsIdRaw);
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid workspace ID.");
        }

        WorkspaceMemberEntity membership = memberRepo.findByWorkspaceIdAndUserId(targetWsId, session.userId())
                .filter(m -> "active".equals(m.getStatus()))
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN,
                        "You are not an active member of the requested workspace."));

        UserEntity user = userRepo.findById(session.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));

        sessionService.recordAuthAudit(targetWsId, "Auth & Security",
                "Switched active workspace view (role: " + membership.getRole() + ")",
                user.getEmail(), Map.of("workspaceId", targetWsId.toString()));

        return sessionService.issueFullSessionForWorkspace(
                user, targetWsId, session.provider(), session.mfaVerified(), response,
                Map.of("switchedWorkspace", true)
        );
    }

    @PostMapping("/refresh")
    public Map<String, Object> refreshSession(HttpServletRequest request, HttpServletResponse response) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        boolean rotated = sessionService.rotateSessionIfRequestedOrStale(session, true, response);
        if (!rotated) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Session could not be rotated. Please sign in again.");
        }
        return Map.of("ok", true, "rotated", true, "email", session.email());
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpServletRequest request, HttpServletResponse response) {
        AuthSessionService.ActiveSession session = sessionService.getServerSession(request);
        if (session != null && session.tokenId() != null && !session.tokenId().isBlank()) {
            Optional<AuthSessionEntity> stored = sessionRepo.findByTokenId(session.tokenId());
            stored.ifPresent(s -> {
                s.setRevokedAt(OffsetDateTime.now());
                sessionRepo.save(s);
            });
            sessionService.recordAuthAudit(session.workspaceId(), "Auth & Security", "Signed out", session.email(), Map.of());
        }
        sessionService.deleteCookie(response, AuthCryptoService.SESSION_COOKIE);
        sessionService.deleteCookie(response, AuthCryptoService.MFA_PENDING_COOKIE);
        return Map.of("ok", true);
    }
}
