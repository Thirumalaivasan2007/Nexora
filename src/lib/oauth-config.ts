import { getAppBaseUrl } from "./auth-session";

export type OAuthProviderId = "google" | "github" | "microsoft" | "oidc";

export interface OAuthProviderConfig {
  id: OAuthProviderId;
  name: string;
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string[];
}

export function getOAuthConfig(
  provider: string
): OAuthProviderConfig | null {
  if (provider === "google") {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return null;
    return {
      id: "google",
      name: "Google",
      clientId,
      clientSecret,
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      userInfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
      scopes: ["openid", "email", "profile"],
    };
  }

  if (provider === "github") {
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return null;
    return {
      id: "github",
      name: "GitHub",
      clientId,
      clientSecret,
      authorizeUrl: "https://github.com/login/oauth/authorize",
      tokenUrl: "https://github.com/login/oauth/access_token",
      userInfoUrl: "https://api.github.com/user",
      scopes: ["read:user", "user:email"],
    };
  }

  if (provider === "microsoft") {
    const clientId = process.env.MICROSOFT_CLIENT_ID?.trim();
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim();
    const tenant = process.env.MICROSOFT_TENANT_ID?.trim() || "common";
    if (!clientId || !clientSecret) return null;
    return {
      id: "microsoft",
      name: "Microsoft Entra ID",
      clientId,
      clientSecret,
      authorizeUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
      tokenUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      userInfoUrl: "https://graph.microsoft.com/oidc/userinfo",
      scopes: ["openid", "email", "profile"],
    };
  }

  if (provider === "oidc") {
    const clientId = process.env.OIDC_CLIENT_ID?.trim();
    const clientSecret = process.env.OIDC_CLIENT_SECRET?.trim();
    const issuer = process.env.OIDC_ISSUER_URL?.trim().replace(/\/+$/, "");
    if (!clientId || !clientSecret || !issuer) return null;
    return {
      id: "oidc",
      name: process.env.OIDC_DISPLAY_NAME?.trim() || "Enterprise OIDC",
      clientId,
      clientSecret,
      authorizeUrl: `${issuer}/authorize`,
      tokenUrl: `${issuer}/oauth/token`,
      userInfoUrl: `${issuer}/userinfo`,
      scopes: ["openid", "email", "profile"],
    };
  }

  return null;
}

export function getOAuthRedirectUri(provider: OAuthProviderId): string {
  return `${getAppBaseUrl()}/api/auth/oauth/${provider}/callback`;
}
