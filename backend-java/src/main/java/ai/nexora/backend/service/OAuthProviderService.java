package ai.nexora.backend.service;

import ai.nexora.backend.config.EnvBootstrap;
import ai.nexora.backend.config.NexoraProperties;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class OAuthProviderService {
    private final NexoraProperties properties;

    public record OAuthConfig(
            String id,
            String name,
            String clientId,
            String clientSecret,
            String authorizeUrl,
            String tokenUrl,
            String userInfoUrl,
            List<String> scopes
    ) {}

    public OAuthProviderService(NexoraProperties properties) {
        this.properties = properties;
    }

    public OAuthConfig getConfig(String provider) {
        if ("google".equals(provider)) {
            String cid = EnvBootstrap.get("GOOGLE_CLIENT_ID");
            String sec = EnvBootstrap.get("GOOGLE_CLIENT_SECRET");
            if (cid.isBlank() || sec.isBlank()) return null;
            return new OAuthConfig("google", "Google", cid, sec,
                    "https://accounts.google.com/o/oauth2/v2/auth",
                    "https://oauth2.googleapis.com/token",
                    "https://openidconnect.googleapis.com/v1/userinfo",
                    List.of("openid", "email", "profile"));
        }
        if ("github".equals(provider)) {
            String cid = EnvBootstrap.get("GITHUB_CLIENT_ID");
            String sec = EnvBootstrap.get("GITHUB_CLIENT_SECRET");
            if (cid.isBlank() || sec.isBlank()) return null;
            return new OAuthConfig("github", "GitHub", cid, sec,
                    "https://github.com/login/oauth/authorize",
                    "https://github.com/login/oauth/access_token",
                    "https://api.github.com/user",
                    List.of("read:user", "user:email"));
        }
        if ("microsoft".equals(provider)) {
            String cid = EnvBootstrap.get("MICROSOFT_CLIENT_ID");
            String sec = EnvBootstrap.get("MICROSOFT_CLIENT_SECRET");
            String tenant = EnvBootstrap.get("MICROSOFT_TENANT_ID");
            if (tenant.isBlank()) tenant = "common";
            if (cid.isBlank() || sec.isBlank()) return null;
            return new OAuthConfig("microsoft", "Microsoft Entra ID", cid, sec,
                    "https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/authorize",
                    "https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/token",
                    "https://graph.microsoft.com/oidc/userinfo",
                    List.of("openid", "email", "profile"));
        }
        if ("oidc".equals(provider)) {
            String cid = EnvBootstrap.get("OIDC_CLIENT_ID");
            String sec = EnvBootstrap.get("OIDC_CLIENT_SECRET");
            String issuer = EnvBootstrap.get("OIDC_ISSUER_URL").replaceAll("/+$", "");
            String disp = EnvBootstrap.get("OIDC_DISPLAY_NAME");
            if (disp.isBlank()) disp = "Enterprise OIDC";
            if (cid.isBlank() || sec.isBlank() || issuer.isBlank()) return null;
            return new OAuthConfig("oidc", disp, cid, sec,
                    issuer + "/authorize",
                    issuer + "/oauth/token",
                    issuer + "/userinfo",
                    List.of("openid", "email", "profile"));
        }
        return null;
    }

    public String getRedirectUri(String provider) {
        return properties.getAppUrl() + "/api/auth/oauth/" + provider + "/callback";
    }
}
