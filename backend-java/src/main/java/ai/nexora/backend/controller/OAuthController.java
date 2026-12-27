package ai.nexora.backend.controller;

import ai.nexora.backend.config.NexoraProperties;
import ai.nexora.backend.domain.OAuthAccountEntity;
import ai.nexora.backend.domain.UserEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.OAuthAccountRepository;
import ai.nexora.backend.repository.UserRepository;
import ai.nexora.backend.service.AuthCryptoService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.OAuthProviderService;
import ai.nexora.backend.service.WorkspaceService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth/oauth")
public class OAuthController {
    private final OAuthProviderService oauthService;
    private final AuthCryptoService crypto;
    private final AuthSessionService sessionService;
    private final UserRepository userRepo;
    private final WorkspaceService workspaceService;
    private final OAuthAccountRepository oauthRepo;
    private final NexoraProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    public OAuthController(
            OAuthProviderService oauthService,
            AuthCryptoService crypto,
            AuthSessionService sessionService,
            UserRepository userRepo,
            WorkspaceService workspaceService,
            OAuthAccountRepository oauthRepo,
            NexoraProperties properties,
            ObjectMapper objectMapper) {
        this.oauthService = oauthService;
        this.crypto = crypto;
        this.sessionService = sessionService;
        this.userRepo = userRepo;
        this.workspaceService = workspaceService;
        this.oauthRepo = oauthRepo;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/{provider}")
    public void startOAuth(
            @PathVariable String provider,
            @RequestParam(required = false) String redirect,
            HttpServletResponse response) throws Exception {
        String baseUrl = properties.getAppUrl();
        OAuthProviderService.OAuthConfig cfg = oauthService.getConfig(provider);
        if (cfg == null) {
            response.sendRedirect(baseUrl + "/login?error=provider_unconfigured&provider=" + enc(provider));
            return;
        }

        String safeRedirect = (redirect != null && redirect.startsWith("/")
                && !redirect.startsWith("//") && !redirect.contains("\\"))
                ? redirect
                : "/workspace";

        String state = crypto.randomHex(24);
        String codeVerifier = crypto.randomBase64Url(32);
        String codeChallenge = crypto.sha256UrlSafeBase64(codeVerifier);

        StringBuilder url = new StringBuilder(cfg.authorizeUrl())
                .append("?client_id=").append(enc(cfg.clientId()))
                .append("&redirect_uri=").append(enc(oauthService.getRedirectUri(cfg.id())))
                .append("&response_type=code")
                .append("&scope=").append(enc(String.join(" ", cfg.scopes())))
                .append("&state=").append(enc(state));

        if (!"github".equals(cfg.id())) {
            url.append("&code_challenge=").append(enc(codeChallenge))
               .append("&code_challenge_method=S256");
        }

        byte[] stateJsonBytes = objectMapper.writeValueAsBytes(Map.of(
                "state", state,
                "codeVerifier", codeVerifier,
                "provider", cfg.id(),
                "redirect", safeRedirect
        ));
        String encodedStateCookie = Base64.getUrlEncoder().withoutPadding().encodeToString(stateJsonBytes);
        sessionService.setCookie(response, AuthCryptoService.OAUTH_STATE_COOKIE, encodedStateCookie, 600);
        response.sendRedirect(url.toString());
    }

    @GetMapping("/{provider}/callback")
    public void oauthCallback(
            @PathVariable String provider,
            @RequestParam(required = false) String code,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String error,
            HttpServletRequest request,
            HttpServletResponse response) throws Exception {
        String baseUrl = properties.getAppUrl();
        OAuthProviderService.OAuthConfig cfg = oauthService.getConfig(provider);
        if (cfg == null) {
            response.sendRedirect(baseUrl + "/login?error=provider_unconfigured");
            return;
        }

        if (error != null && !error.isBlank()) {
            sessionService.deleteCookie(response, AuthCryptoService.OAUTH_STATE_COOKIE);
            response.sendRedirect(baseUrl + "/login?error=oauth_state");
            return;
        }

        String stateCookie = sessionService.getCookieValue(request, AuthCryptoService.OAUTH_STATE_COOKIE);
        if (code == null || state == null || stateCookie == null) {
            response.sendRedirect(baseUrl + "/login?error=oauth_state");
            return;
        }

        Map<String, String> parsedState;
        try {
            byte[] decodedState = Base64.getUrlDecoder().decode(stateCookie);
            parsedState = objectMapper.readValue(decodedState, new TypeReference<>() {});
        } catch (Exception e) {
            response.sendRedirect(baseUrl + "/login?error=oauth_state");
            return;
        }

        if (!state.equals(parsedState.get("state")) || !provider.equals(parsedState.get("provider"))) {
            response.sendRedirect(baseUrl + "/login?error=oauth_state");
            return;
        }

        StringBuilder form = new StringBuilder()
                .append("client_id=").append(enc(cfg.clientId()))
                .append("&client_secret=").append(enc(cfg.clientSecret()))
                .append("&code=").append(enc(code))
                .append("&redirect_uri=").append(enc(oauthService.getRedirectUri(cfg.id())))
                .append("&grant_type=authorization_code");
        if (!"github".equals(cfg.id())) {
            form.append("&code_verifier=").append(enc(parsedState.getOrDefault("codeVerifier", "")));
        }

        HttpRequest tokenReq = HttpRequest.newBuilder()
                .uri(URI.create(cfg.tokenUrl()))
                .timeout(Duration.ofSeconds(10))
                .header("Accept", "application/json")
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form.toString()))
                .build();

        HttpResponse<String> tokenRes = httpClient.send(tokenReq, HttpResponse.BodyHandlers.ofString());
        if (tokenRes.statusCode() < 200 || tokenRes.statusCode() >= 300) {
            response.sendRedirect(baseUrl + "/login?error=oauth_token");
            return;
        }

        JsonNode tokenJson = objectMapper.readTree(tokenRes.body());
        String accessToken = tokenJson.path("access_token").asText("");
        if (accessToken.isBlank()) {
            response.sendRedirect(baseUrl + "/login?error=oauth_token");
            return;
        }

        HttpRequest profileReq = HttpRequest.newBuilder()
                .uri(URI.create(cfg.userInfoUrl()))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + accessToken)
                .header("Accept", "application/json")
                .GET()
                .build();

        HttpResponse<String> profileRes = httpClient.send(profileReq, HttpResponse.BodyHandlers.ofString());
        if (profileRes.statusCode() < 200 || profileRes.statusCode() >= 300) {
            response.sendRedirect(baseUrl + "/login?error=oauth_profile");
            return;
        }

        JsonNode profile = objectMapper.readTree(profileRes.body());
        String email = profile.path("email").asText("").trim().toLowerCase();

        if (email.isBlank() && "github".equals(cfg.id())) {
            HttpRequest emailReq = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.github.com/user/emails"))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + accessToken)
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> emailRes = httpClient.send(emailReq, HttpResponse.BodyHandlers.ofString());
            if (emailRes.statusCode() >= 200 && emailRes.statusCode() < 300) {
                JsonNode arr = objectMapper.readTree(emailRes.body());
                if (arr.isArray() && !arr.isEmpty()) {
                    for (JsonNode row : arr) {
                        if (row.path("primary").asBoolean() && row.path("verified").asBoolean()) {
                            email = row.path("email").asText("").trim().toLowerCase();
                            break;
                        }
                    }
                    if (email.isBlank()) {
                        email = arr.get(0).path("email").asText("").trim().toLowerCase();
                    }
                }
            }
        }

        if (email.isBlank()) {
            response.sendRedirect(baseUrl + "/login?error=no_email");
            return;
        }

        Optional<UserEntity> existingOpt = userRepo.findByEmailIgnoreCase(email);
        if (existingOpt.isPresent() && "pending".equals(existingOpt.get().getStatus())) {
            sessionService.deleteCookie(response, AuthCryptoService.OAUTH_STATE_COOKIE);
            response.sendRedirect(baseUrl + "/login?error=invite_pending");
            return;
        }

        String displayName = profile.path("name").asText("").trim();
        if (displayName.isBlank()) displayName = profile.path("login").asText("").trim();
        if (displayName.isBlank()) displayName = email.substring(0, email.indexOf('@'));

        UserEntity user;
        if (existingOpt.isEmpty()) {
            // SaaS multi-tenant: new customer signing up via Google/OAuth creates their own workspace as Admin (Owner)
            WorkspaceEntity ws = workspaceService.createWorkspaceForOwner(displayName, email);

            user = new UserEntity();
            user.setWorkspaceId(ws.getId());
            user.setEmail(email);
            user.setName(displayName);
            user.setPasswordHash(null);
            user.setRole("admin");
            user.setEmailVerified(true);
            user.setStatus("active");
            user = userRepo.save(user);
            workspaceService.ensureMembership(ws.getId(), user.getId(), "admin", "active");
        } else {
            user = existingOpt.get();
            if (!user.isEmailVerified()) {
                user.setEmailVerified(true);
                user = userRepo.save(user);
            }
        }

        String accountId = !profile.path("sub").asText("").isBlank()
                ? profile.path("sub").asText()
                : (!profile.path("id").asText("").isBlank() ? profile.path("id").asText() : email);

        if (!oauthRepo.existsByProviderAndProviderAccountId(cfg.id(), accountId)) {
            OAuthAccountEntity acc = new OAuthAccountEntity();
            acc.setUserId(user.getId());
            acc.setProvider(cfg.id());
            acc.setProviderAccountId(accountId);
            oauthRepo.save(acc);
        }

        sessionService.deleteCookie(response, AuthCryptoService.OAUTH_STATE_COOKIE);
        String rawRedirect = parsedState.getOrDefault("redirect", "/workspace");
        String safeRedirect = (rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") && !rawRedirect.contains("\\"))
                ? rawRedirect
                : "/workspace";

        if (user.isMfaEnabled() && user.getMfaSecret() != null) {
            sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                    "OAuth (" + cfg.name() + ") verified; awaiting 2FA", user.getEmail(), Map.of());
            sessionService.issueMfaChallenge(user, cfg.id(), response);
            response.sendRedirect(baseUrl + "/login?step=mfa&redirect=" + enc(safeRedirect));
            return;
        }

        sessionService.issueFullSession(user, cfg.id(), true, response, null);
        sessionService.recordAuthAudit(user.getWorkspaceId(), "Auth & Security",
                "Signed in via " + cfg.name() + " OAuth", user.getEmail(), Map.of());
        response.sendRedirect(baseUrl + safeRedirect);
    }

    private static String enc(String val) {
        return URLEncoder.encode(val, StandardCharsets.UTF_8);
    }
}
