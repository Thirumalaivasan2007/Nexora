"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Buildings,
  EnvelopeSimple,
  GithubLogo,
  GoogleLogo,
  Key,
  LockKey,
  ShieldCheck,
  WindowsLogo,
} from "@phosphor-icons/react";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Button, Panel, StatusBadge, ThemeToggle } from "@/components/ui/Primitives";
import { useAuth } from "./AuthContext";

type AuthMethod = "password" | "otp" | "sso";
type PasswordStep = "credentials" | "otp_sent";

async function safeParseJson<T extends { error?: string }>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    return {
      error: raw.trim()
        ? `${raw.trim().slice(0, 180)} (HTTP ${res.status})`
        : `Unexpected server response (HTTP ${res.status}).`,
    } as T;
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  provider_unconfigured:
    "Single Sign-On for that provider is not enabled yet. Use Email + Password, Email OTP, or Google.",
  oauth_state: "OAuth verification state expired or did not match. Try again.",
  oauth_token: "OAuth token exchange failed with the provider.",
  oauth_profile: "Could not read profile info from the OAuth provider.",
  no_email: "The OAuth provider did not share a verified email address.",
  invite_pending:
    "Your invitation is pending confirmation. Open the invite link sent to you and confirm OK first.",
  saml_not_found: "No active SAML 2.0 IdP configuration matches that domain.",
  saml_missing_response: "No SAMLResponse assertion received from Identity Provider.",
  saml_invalid_assertion:
    "SAML 2.0 XML signature or certificate verification failed.",
  saml_no_email: "SAML assertion did not include an email or NameID attribute.",
};

export function AuthPortal({ initialMode = "login" }: { initialMode?: "login" | "signup" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loading: authLoading, providers, refreshAuth } = useAuth();

  const rawNext = searchParams.get("next") || searchParams.get("redirect") || "/workspace";
  const nextUrl =
    rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\")
      ? rawNext
      : "/workspace";
  const initialStep = searchParams.get("step");
  const errorKey = searchParams.get("error");
  const errorProvider = searchParams.get("provider");

  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [method, setMethod] = useState<AuthMethod>("password");
  const [mfaRequired, setMfaRequired] = useState(initialStep === "mfa");

  // Shared form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Password + Email OTP 2-step state
  const [pwStep, setPwStep] = useState<PasswordStep>("credentials");
  const [pwOtpCode, setPwOtpCode] = useState("");
  const [pwOtpPreview, setPwOtpPreview] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Standalone Email OTP tab state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpPreview, setOtpPreview] = useState<string | null>(null);

  // MFA challenge state
  const [mfaCode, setMfaCode] = useState("");

  // SAML domain lookup
  const [ssoDomain, setSsoDomain] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    errorKey
      ? `${ERROR_MESSAGES[errorKey] ?? "Authentication failed."}${
          errorProvider ? ` (${errorProvider})` : ""
        }`
      : null
  );

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; pendingMfa?: { email: string } | null }) => {
        if (data.authenticated) {
          router.replace(nextUrl);
        } else if (data.pendingMfa) {
          setMfaRequired(true);
          setEmail(data.pendingMfa.email);
        }
      })
      .catch(() => {});
  }, [nextUrl, router]);

  const sendPasswordStepOtp = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const endpoint =
        mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? { step: "send_otp", name, email, password }
          : { step: "send_otp", email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        step?: string;
        previewCode?: string;
        message?: string;
        error?: string;
      }>(res);

      if (!res.ok) {
        setErrorMsg(data.error || "Failed to send verification code.");
        return;
      }

      setPwOtpPreview(data.previewCode ?? null);
      setPwStep("otp_sent");
      if (data.message) setInfoMsg(data.message);
    } catch {
      setErrorMsg("Unable to reach authentication server. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPasswordStepOtp();
  };

  const handlePasswordStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const endpoint =
        mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? { step: "verify_otp", name, email, password, code: pwOtpCode }
          : { step: "verify_otp", email, password, code: pwOtpCode };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        requiresMfa?: boolean;
        error?: string;
      }>(res);

      if (!res.ok) {
        setErrorMsg(data.error || "Verification failed.");
        return;
      }

      if (data.requiresMfa) {
        setMfaRequired(true);
        return;
      }

      await refreshAuth();
      router.push(nextUrl);
      router.refresh();
    } catch {
      setErrorMsg("Unable to verify code right now. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const requestStandaloneOtp = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        previewCode?: string;
        message?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to issue verification code.");
        return;
      }
      setOtpSent(true);
      setOtpPreview(data.previewCode ?? null);
      if (data.message) setInfoMsg(data.message);
    } catch {
      setErrorMsg("Unable to reach authentication server. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestStandaloneOtp();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: otpCode }),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        requiresMfa?: boolean;
        error?: string;
      }>(res);
      if (!res.ok) {
        setErrorMsg(data.error || "Invalid verification code.");
        return;
      }
      if (data.requiresMfa) {
        setMfaRequired(true);
        return;
      }
      await refreshAuth();
      router.push(nextUrl);
      router.refresh();
    } catch {
      setErrorMsg("Unable to verify OTP right now. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", code: mfaCode }),
      });
      const data = await safeParseJson<{ ok?: boolean; error?: string }>(res);
      if (!res.ok) {
        setErrorMsg(data.error || "Invalid 2FA or recovery code.");
        return;
      }
      await refreshAuth();
      router.push(nextUrl);
      router.refresh();
    } catch {
      setErrorMsg("Unable to verify 2FA right now. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetPwFlow = () => {
    setPwStep("credentials");
    setPwOtpCode("");
    setPwOtpPreview(null);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Return to NEXORA home">
            <NexoraLogo size={24} />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle compact />
            <Link
              href={mode === "login" ? "/signup" : "/login"}
              className="text-xs font-medium text-[var(--accent-text)] hover:underline"
            >
              {mode === "login" ? "Create account" : "Sign in instead"}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {mfaRequired
                ? "Two-factor verification"
                : mode === "signup"
                ? "Create your NEXORA account"
                : "Sign in to NEXORA"}
            </h1>
            <p className="text-sm text-ink-secondary">
              {mfaRequired
                ? "Enter the 6-digit code from your authenticator app or a backup recovery code."
                : mode === "signup"
                ? "Verify your email with a 6-digit OTP or continue with Google to launch your workspace."
                : "Sign in with your password + Email OTP, Email OTP, or Google."}
            </p>
          </div>

          {authLoading && !providers && (
            <div className="rounded-md border border-line bg-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
              Waking up backend API server... Please wait a few seconds for SSO &amp; OTP providers to load.
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-[color-mix(in_srgb,var(--status-danger)_35%,transparent)] bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]"
            >
              {errorMsg}
            </div>
          )}

          <Panel padded className="space-y-5">
            {mfaRequired ? (
              <form onSubmit={handleMfaVerify} className="space-y-4">
                <div>
                  <label
                    htmlFor="mfa-code"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    Authenticator 6-digit Code or Backup Code
                  </label>
                  <input
                    id="mfa-code"
                    type="text"
                    required
                    autoFocus
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456 or A1B2-C3D4"
                    className="h-10 w-full rounded-md border border-line bg-canvas px-3 font-mono text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>Verify &amp; Enter Workspace</span>
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setMfaRequired(false);
                    setMfaCode("");
                  }}
                  className="w-full text-center text-xs text-ink-muted hover:text-ink cursor-pointer"
                >
                  Back to sign-in methods
                </button>
              </form>
            ) : (
              <>
                {mode === "login" && (
                  <div
                    className={`grid gap-1 rounded-md border border-line bg-subtle p-1 ${
                      providers?.oauth.oidc ||
                      providers?.samlConfigured ||
                      (providers?.samlConnections?.length ?? 0) > 0
                        ? "grid-cols-3"
                        : "grid-cols-2"
                    }`}
                  >
                    {(
                      [
                        { id: "password", label: "Password + OTP" },
                        { id: "otp", label: "Email OTP" },
                        ...(providers?.oauth.oidc ||
                        providers?.samlConfigured ||
                        (providers?.samlConnections?.length ?? 0) > 0
                          ? [{ id: "sso", label: "SAML / SSO" }]
                          : []),
                      ] as Array<{
                        id: "password" | "otp" | "sso";
                        label: string;
                      }>
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setMethod(item.id);
                          setErrorMsg(null);
                          setInfoMsg(null);
                          resetPwFlow();
                        }}
                        className={`rounded py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          method === item.id
                            ? "bg-surface text-ink shadow-[var(--shadow-sm)]"
                            : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}

                {(method === "password" || mode === "signup") && (
                  <>
                    {pwStep === "credentials" ? (
                      <form onSubmit={handlePasswordStep1} className="space-y-3.5">
                        {mode === "signup" && (
                          <div>
                            <label
                              htmlFor="auth-name"
                              className="block text-xs font-medium text-ink mb-1"
                            >
                              Full Name
                            </label>
                            <input
                              id="auth-name"
                              type="text"
                              required
                              minLength={2}
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Enter your full name"
                              className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                            />
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="auth-email"
                            className="block text-xs font-medium text-ink mb-1"
                          >
                            Work Email
                          </label>
                          <input
                            id="auth-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="auth-pass"
                            className="block text-xs font-medium text-ink mb-1"
                          >
                            Password
                          </label>
                          <input
                            id="auth-pass"
                            type="password"
                            required
                            minLength={8}
                            autoComplete={
                              mode === "signup" ? "new-password" : "current-password"
                            }
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Minimum 8 characters"
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>

                        <Button
                          type="submit"
                          variant="primary"
                          size="lg"
                          loading={submitting}
                          className="w-full"
                        >
                          <EnvelopeSimple size={15} aria-hidden="true" />
                          <span>
                            {mode === "signup"
                              ? "Continue — Send Verification OTP"
                              : "Continue — Send Login OTP"}
                          </span>
                        </Button>

                        <div className="text-center text-xs text-ink-muted">
                          {mode === "login" ? (
                            <>
                              New to NEXORA?{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  setMode("signup");
                                  resetPwFlow();
                                }}
                                className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                              >
                                Create an account
                              </button>
                            </>
                          ) : (
                            <>
                              Already registered?{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  setMode("login");
                                  resetPwFlow();
                                }}
                                className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                              >
                                Sign in
                              </button>
                            </>
                          )}
                        </div>
                      </form>
                    ) : (
                      <form onSubmit={handlePasswordStep2} className="space-y-3.5">
                        <div className="flex items-center justify-between text-xs text-ink-muted">
                          <span>Step 2 of 2: Email OTP Verification</span>
                          <StatusBadge tone="warning" label="Verify Email" />
                        </div>

                        {pwOtpPreview ? (
                          <div className="rounded-md border border-[color-mix(in_srgb,var(--status-warning)_35%,transparent)] bg-[var(--status-warning-soft)] p-3 text-xs text-ink">
                            <span className="font-medium">SMTP not configured</span> — preview
                            OTP for <strong>{email}</strong>:{" "}
                            <span className="font-mono font-bold tracking-widest">
                              {pwOtpPreview}
                            </span>
                          </div>
                        ) : (
                          <div className="rounded-md border border-[color-mix(in_srgb,var(--status-verified)_35%,transparent)] bg-[var(--status-verified-soft)] p-3 text-xs text-ink">
                            {infoMsg || `6-digit code sent to ${email}. Check your inbox.`}
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="pw-otp-code"
                            className="block text-xs font-medium text-ink mb-1"
                          >
                            6-Digit Email Verification Code
                          </label>
                          <input
                            id="pw-otp-code"
                            type="text"
                            inputMode="numeric"
                            pattern="\d{6}"
                            required
                            autoFocus
                            value={pwOtpCode}
                            onChange={(e) => setPwOtpCode(e.target.value)}
                            placeholder="000000"
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 font-mono text-sm tracking-widest text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>

                        <Button
                          type="submit"
                          variant="primary"
                          size="lg"
                          loading={submitting}
                          className="w-full"
                        >
                          <LockKey size={15} aria-hidden="true" />
                          <span>
                            {mode === "signup"
                              ? "Verify OTP & Create Account"
                              : "Verify OTP & Sign In"}
                          </span>
                        </Button>

                        <div className="flex items-center justify-between text-xs">
                          <button
                            type="button"
                            onClick={resetPwFlow}
                            className="text-ink-muted hover:text-ink cursor-pointer"
                          >
                            Edit email / password
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={sendPasswordStepOtp}
                            className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Resend OTP
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}

                {method === "otp" && mode === "login" && (
                  <div className="space-y-3.5">
                    {!otpSent ? (
                      <form onSubmit={handleRequestOtp} className="space-y-3.5">
                        <div>
                          <label
                            htmlFor="otp-email"
                            className="block text-xs font-medium text-ink mb-1"
                          >
                            Email Address
                          </label>
                          <input
                            id="otp-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>
                        <Button
                          type="submit"
                          variant="primary"
                          size="lg"
                          loading={submitting}
                          className="w-full"
                        >
                          <EnvelopeSimple size={15} aria-hidden="true" />
                          <span>Send 6-Digit OTP</span>
                        </Button>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                        {otpPreview ? (
                          <div className="rounded-md border border-[color-mix(in_srgb,var(--status-warning)_35%,transparent)] bg-[var(--status-warning-soft)] p-3 text-xs text-ink">
                            SMTP not configured — preview code for <strong>{email}</strong>:{" "}
                            <span className="font-mono font-bold tracking-widest">
                              {otpPreview}
                            </span>
                          </div>
                        ) : (
                          <div className="rounded-md border border-line bg-subtle p-3 text-xs text-ink-secondary">
                            {infoMsg || `6-digit OTP sent to ${email}.`}
                          </div>
                        )}
                        <div>
                          <label
                            htmlFor="otp-code"
                            className="block text-xs font-medium text-ink mb-1"
                          >
                            6-Digit Verification Code
                          </label>
                          <input
                            id="otp-code"
                            type="text"
                            inputMode="numeric"
                            pattern="\d{6}"
                            required
                            autoFocus
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="000000"
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 font-mono text-sm tracking-widest text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>
                        <Button
                          type="submit"
                          variant="primary"
                          size="lg"
                          loading={submitting}
                          className="w-full"
                        >
                          Verify OTP &amp; Sign In
                        </Button>
                        <div className="flex items-center justify-between text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setOtpSent(false);
                              setOtpCode("");
                              setOtpPreview(null);
                              setErrorMsg(null);
                            }}
                            className="text-ink-muted hover:text-ink cursor-pointer"
                          >
                            Use another email
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={requestStandaloneOtp}
                            className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Resend OTP
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {method === "sso" && mode === "login" && (
                  <div className="space-y-3.5">
                    {providers?.samlConnections &&
                    providers.samlConnections.length > 0 ? (
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-ink">
                          Configured SAML 2.0 Connections
                        </div>
                        {providers.samlConnections.map((conn) => (
                          <button
                            key={conn.id}
                            type="button"
                            onClick={() => {
                              const target = new URL(
                                `/api/auth/saml/login?connectionId=${encodeURIComponent(
                                  conn.id
                                )}`,
                                window.location.origin
                              );
                              window.location.assign(target.toString());
                            }}
                            className="flex w-full items-center justify-between rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-hover transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <Buildings size={16} aria-hidden="true" />
                              <span>{conn.name}</span>
                            </span>
                            <span className="font-mono text-xs text-ink-muted">
                              @{conn.domain}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : providers?.samlConfigured ? (
                      <div className="rounded-md border border-line bg-subtle p-3 text-xs text-ink-secondary">
                        Enterprise SAML 2.0 is active. Enter your company email domain
                        below (e.g. <span className="font-mono">company.com</span>) to
                        redirect to your Identity Provider.
                      </div>
                    ) : (
                      <div className="rounded-md border border-line bg-subtle p-3 text-xs text-ink-secondary">
                        No SAML 2.0 Identity Providers configured yet. An Admin can add
                        Okta, Azure AD, or Google SAML under{" "}
                        <strong>Platform -&gt; SSO &amp; Security</strong>.
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!ssoDomain.trim()) return;
                        const target = new URL(
                          `/api/auth/saml/login?domain=${encodeURIComponent(
                            ssoDomain.trim()
                          )}`,
                          window.location.origin
                        );
                        window.location.assign(target.toString());
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={ssoDomain}
                        onChange={(e) => setSsoDomain(e.target.value)}
                        placeholder="company.com"
                        aria-label="Company SSO domain"
                        className="h-9 flex-1 rounded-md border border-line bg-canvas px-3 text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                      <Button type="submit" variant="secondary" size="md">
                        SAML Sign In
                      </Button>
                    </form>

                    {providers?.oauth.oidc && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = new URL(
                            "/api/auth/oauth/oidc",
                            window.location.origin
                          );
                          target.searchParams.set("redirect", nextUrl);
                          window.location.assign(target.toString());
                        }}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-line bg-surface text-xs font-medium text-ink hover:bg-hover transition-colors cursor-pointer"
                      >
                        <Key size={15} aria-hidden="true" />
                        <span>
                          Continue with {providers.oauth.oidcName || "Enterprise OIDC"}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {(providers?.oauth.google ||
                  providers?.oauth.github ||
                  providers?.oauth.microsoft) && (
                  <div className="space-y-2.5 border-t border-line-subtle pt-4">
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span>Or continue with</span>
                    </div>
                    <div
                      className={`grid gap-2 ${
                        [
                          providers?.oauth.google,
                          providers?.oauth.github,
                          providers?.oauth.microsoft,
                        ].filter(Boolean).length === 1
                          ? "grid-cols-1"
                          : [
                              providers?.oauth.google,
                              providers?.oauth.github,
                              providers?.oauth.microsoft,
                            ].filter(Boolean).length === 2
                          ? "grid-cols-2"
                          : "grid-cols-3"
                      }`}
                    >
                      {providers?.oauth.google && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = new URL(
                              "/api/auth/oauth/google",
                              window.location.origin
                            );
                            target.searchParams.set("redirect", nextUrl);
                            window.location.assign(target.toString());
                          }}
                          className="flex h-9 items-center justify-center gap-2 rounded-md border border-line bg-surface text-xs font-medium text-ink hover:bg-hover transition-colors cursor-pointer"
                        >
                          <GoogleLogo size={15} aria-hidden="true" />
                          <span>
                            {mode === "signup"
                              ? "Sign up with Google"
                              : "Continue with Google"}
                          </span>
                        </button>
                      )}
                      {providers?.oauth.github && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = new URL(
                              "/api/auth/oauth/github",
                              window.location.origin
                            );
                            target.searchParams.set("redirect", nextUrl);
                            window.location.assign(target.toString());
                          }}
                          className="flex h-9 items-center justify-center gap-2 rounded-md border border-line bg-surface text-xs font-medium text-ink hover:bg-hover transition-colors cursor-pointer"
                        >
                          <GithubLogo size={15} aria-hidden="true" />
                          <span>GitHub</span>
                        </button>
                      )}
                      {providers?.oauth.microsoft && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = new URL(
                              "/api/auth/oauth/microsoft",
                              window.location.origin
                            );
                            target.searchParams.set("redirect", nextUrl);
                            window.location.assign(target.toString());
                          }}
                          className="flex h-9 items-center justify-center gap-2 rounded-md border border-line bg-surface text-xs font-medium text-ink hover:bg-hover transition-colors cursor-pointer"
                        >
                          <WindowsLogo size={15} aria-hidden="true" />
                          <span>Microsoft</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </Panel>
        </div>
      </main>
    </div>
  );
}
