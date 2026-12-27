package ai.nexora.backend.controller;

import ai.nexora.backend.config.EnvBootstrap;
import ai.nexora.backend.domain.AuthSessionEntity;
import ai.nexora.backend.domain.SamlConnectionEntity;
import ai.nexora.backend.repository.AuthSessionRepository;
import ai.nexora.backend.repository.SamlConnectionRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.EmailService;
import ai.nexora.backend.service.OAuthProviderService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthSessionController {
    private final AuthSessionService sessionService;
    private final AuthSessionRepository sessionRepo;
    private final SamlConnectionRepository samlRepo;
    private final OAuthProviderService oauthService;
    private final EmailService emailService;

    public AuthSessionController(
            AuthSessionService sessionService,
            AuthSessionRepository sessionRepo,
            SamlConnectionRepository samlRepo,
            OAuthProviderService oauthService,
            EmailService emailService) {
        this.sessionService = sessionService;
        this.sessionRepo = sessionRepo;
        this.samlRepo = samlRepo;
        this.oauthService = oauthService;
        this.emailService = emailService;
    }

    @GetMapping("/session")
    public Map<String, Object> getSession(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.getServerSession(request);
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
                : samlRepo.findAllByOrderByCreatedAtDesc();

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

        Map<String, Object> providers = new LinkedHashMap<>();
        providers.put("password", true);
        providers.put("emailOtp", true);
        providers.put("totpMfa", true);
        providers.put("smtpConfigured", emailService.isSmtpConfigured());
        providers.put("oauth", oauthMap);
        providers.put("samlConnections", samlConnections);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("authenticated", session != null);
        resp.put("user", session);
        resp.put("pendingMfa", pendingMfa != null ? Map.of("email", pendingMfa.email()) : null);
        resp.put("providers", providers);
        return resp;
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
