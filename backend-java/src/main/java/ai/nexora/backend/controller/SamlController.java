package ai.nexora.backend.controller;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.OAuthAccountEntity;
import ai.nexora.backend.domain.SamlConnectionEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.OAuthAccountRepository;
import ai.nexora.backend.repository.SamlConnectionRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.SamlService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/saml")
public class SamlController {
    private final SamlService samlService;
    private final SamlConnectionRepository samlRepo;
    private final UserRepository userRepo;
    private final WorkspaceService workspaceService;
    private final OAuthAccountRepository oauthRepo;
    private final AuthSessionService sessionService;
    private final NexoraProperties properties;

    public SamlController(
            SamlService samlService,
            SamlConnectionRepository samlRepo,
            UserRepository userRepo,
            WorkspaceService workspaceService,
            OAuthAccountRepository oauthRepo,
            AuthSessionService sessionService,
            NexoraProperties properties) {
        this.samlService = samlService;
        this.samlRepo = samlRepo;
        this.userRepo = userRepo;
        this.workspaceService = workspaceService;
        this.oauthRepo = oauthRepo;
        this.sessionService = sessionService;
        this.properties = properties;
    }

    @GetMapping(value = "/metadata", produces = MediaType.APPLICATION_XML_VALUE)
    public String getMetadata() {
        return samlService.buildMetadataXml(properties.getAppUrl());
    }

    @GetMapping("/login")
    public void login(
            @RequestParam(required = false) String connectionId,
            @RequestParam(required = false) String domain,
            HttpServletResponse response) throws Exception {
        String baseUrl = properties.getAppUrl();
        String lowerDomain = domain != null ? domain.trim().toLowerCase() : null;

        Optional<SamlConnectionEntity> target = samlRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(SamlConnectionEntity::isActive)
                .filter(c -> (connectionId != null && c.getId().toString().equals(connectionId))
                        || (lowerDomain != null && c.getDomain().equalsIgnoreCase(lowerDomain)))
                .findFirst();

        if (target.isEmpty()) {
            response.sendRedirect(baseUrl + "/login?error=saml_not_found");
            return;
        }

        SamlConnectionEntity conn = target.get();
        String authorizeUrl = samlService.buildAuthorizeUrl(conn.getSsoUrl(), baseUrl, conn.getId().toString());
        response.sendRedirect(authorizeUrl);
    }

    @PostMapping("/callback")
    public void callback(
            @RequestParam(name = "SAMLResponse", required = false) String samlResponse,
            @RequestParam(name = "RelayState", required = false) String relayState,
            HttpServletResponse response) throws Exception {
        String baseUrl = properties.getAppUrl();
        if (samlResponse == null || samlResponse.isBlank()) {
            response.sendRedirect(baseUrl + "/login?error=saml_missing_response");
            return;
        }

        List<SamlConnectionEntity> active = samlRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(SamlConnectionEntity::isActive).toList();
        SamlConnectionEntity conn;
        if (relayState != null && !relayState.isBlank()) {
            conn = active.stream()
                    .filter(c -> c.getId().toString().equals(relayState.trim()))
                    .findFirst()
                    .orElse(null);
        } else {
            conn = active.isEmpty() ? null : active.get(0);
        }

        if (conn == null) {
            response.sendRedirect(baseUrl + "/login?error=saml_not_found");
            return;
        }

        SamlService.SamlProfile profile;
        try {
            profile = samlService.validatePostResponse(samlResponse, conn.getCertificatePem(), conn.getIdpEntityId());
        } catch (Exception e) {
            response.sendRedirect(baseUrl + "/login?error=saml_invalid_assertion");
            return;
        }

        if (profile.email().isBlank() || !profile.email().contains("@")) {
            response.sendRedirect(baseUrl + "/login?error=saml_no_email");
            return;
        }

        Optional<UserEntity> existingOpt = userRepo.findByEmailIgnoreCase(profile.email());
        if (existingOpt.isPresent() && "pending".equals(existingOpt.get().getStatus())) {
            response.sendRedirect(baseUrl + "/login?error=invite_pending");
            return;
        }

        UserEntity user;
        if (existingOpt.isEmpty()) {
            UUID targetWsId = conn.getWorkspaceId();
            if (targetWsId == null) {
                WorkspaceEntity ws = workspaceService.createWorkspaceForOwner(profile.displayName(), profile.email());
                targetWsId = ws.getId();
            }
            user = new UserEntity();
            user.setWorkspaceId(targetWsId);
            user.setEmail(profile.email());
            user.setName(profile.displayName());
            user.setPasswordHash(null);
            user.setRole(sessionService.normalizeRole(conn.getDefaultRole()));
            user.setEmailVerified(true);
            user.setStatus("active");
            user = userRepo.save(user);
            workspaceService.ensureMembership(targetWsId, user.getId(), user.getRole(), "active");
        } else {
            user = existingOpt.get();
            if (!user.isEmailVerified()) {
                user.setEmailVerified(true);
                user = userRepo.save(user);
            }
            if (conn.getWorkspaceId() != null) {
                workspaceService.ensureMembership(conn.getWorkspaceId(), user.getId(), conn.getDefaultRole(), "active");
            }
        }

        String accId = conn.getId() + ":" + profile.nameId();
        if (!oauthRepo.existsByProviderAndProviderAccountId("saml", accId)) {
            OAuthAccountEntity acc = new OAuthAccountEntity();
            acc.setUserId(user.getId());
            acc.setProvider("saml");
            acc.setProviderAccountId(accId);
            oauthRepo.save(acc);
        }

        if (user.isMfaEnabled() && user.getMfaSecret() != null) {
            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & SSO",
                    "SAML 2.0 (" + conn.getName() + ") verified; awaiting 2FA", user.getEmail(), Map.of());
            sessionService.issueMfaChallenge(user, "saml", response);
            response.sendRedirect(baseUrl + "/login?step=mfa");
            return;
        }

        sessionService.issueFullSessionForWorkspace(user, conn.getWorkspaceId(), "saml", true, response, null);
        sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & SSO",
                "Signed in via SAML 2.0 (" + conn.getName() + ")", user.getEmail(), Map.of());
        response.sendRedirect(baseUrl + "/workspace");
    }

    @GetMapping("/connections")
    public Map<String, Object> listConnections(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        List<Map<String, Object>> list = samlRepo.findByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId())
                .stream().map(c -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", c.getId().toString());
                    m.put("name", c.getName());
                    m.put("domain", c.getDomain());
                    m.put("idpEntityId", c.getIdpEntityId());
                    m.put("ssoUrl", c.getSsoUrl());
                    m.put("defaultRole", sessionService.normalizeRole(c.getDefaultRole()));
                    m.put("active", c.isActive());
                    m.put("certificatePreview", c.getCertificatePem().substring(0, Math.min(38, c.getCertificatePem().length())) + "...");
                    return m;
                }).toList();
        return Map.of("connections", list);
    }

    @PostMapping("/connections")
    public Map<String, Object> createConnection(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        String name = str(body.get("name"));
        String domain = str(body.get("domain")).toLowerCase();
        String idpEntityId = str(body.get("idpEntityId"));
        String ssoUrl = str(body.get("ssoUrl"));
        String certificatePem = str(body.get("certificatePem"));
        String defaultRole = sessionService.normalizeRole(str(body.get("defaultRole")));

        if (name.length() < 2 || domain.length() < 3 || idpEntityId.length() < 3
                || !(ssoUrl.startsWith("https://") || ssoUrl.startsWith("http://"))
                || certificatePem.length() < 32) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Provide valid IdP Name, Domain, Entity ID, SSO URL, and X.509 Certificate PEM.");
        }

        SamlConnectionEntity conn = new SamlConnectionEntity();
        conn.setWorkspaceId(session.workspaceId());
        conn.setName(name);
        conn.setDomain(domain);
        conn.setIdpEntityId(idpEntityId);
        conn.setSsoUrl(ssoUrl);
        conn.setCertificatePem(certificatePem);
        conn.setDefaultRole(defaultRole);
        conn.setActive(true);
        conn = samlRepo.save(conn);

        sessionService.recordAuthAudit(session.workspaceId(), "Auth & SSO",
                "Configured SAML 2.0 IdP \"" + conn.getName() + "\" (" + conn.getDomain() + ")",
                session.email(), Map.of());

        return Map.of("ok", true, "connection", Map.of(
                "id", conn.getId().toString(),
                "name", conn.getName(),
                "domain", conn.getDomain(),
                "idpEntityId", conn.getIdpEntityId(),
                "ssoUrl", conn.getSsoUrl(),
                "defaultRole", conn.getDefaultRole(),
                "active", conn.isActive()
        ));
    }

    @DeleteMapping("/connections")
    public Map<String, Object> deleteConnection(@RequestParam(required = false) String id, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin");
        if (id == null || id.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Connection id required.");
        }
        UUID connId;
        try {
            connId = UUID.fromString(id.trim());
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid connection id.");
        }

        SamlConnectionEntity conn = samlRepo.findById(connId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "SAML connection not found."));
        if (conn.getWorkspaceId() == null || !conn.getWorkspaceId().equals(session.workspaceId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "SAML connection does not belong to this workspace.");
        }

        samlRepo.deleteById(connId);
        sessionService.recordAuthAudit(session.workspaceId(), "Auth & SSO",
                "Removed SAML 2.0 connection " + id, session.email(), Map.of());
        return Map.of("ok", true);
    }

    private static String str(Object o) {
        return o instanceof String s ? s.trim() : "";
    }
}
