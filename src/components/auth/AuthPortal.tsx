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
  ShieldCheck,
  WindowsLogo,
} from "@phosphor-icons/react";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Button, Panel, StatusBadge, ThemeToggle } from "@/components/ui/Primitives";
import { useAuth } from "./AuthContext";
import { OtpCodeStage } from "./OtpCodeStage";

type AuthMethod = "password" | "otp" | "sso";
type PasswordStep = "credentials" | "otp_sent";
type ResetStep = "none" | "request" | "verify";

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
  const urlResetToken = searchParams.get("resetToken") || "";
  const urlResetEmail = searchParams.get("email") || "";

  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [method, setMethod] = useState<AuthMethod>("password");
  const [mfaRequired, setMfaRequired] = useState(initialStep === "mfa");

  // Shared form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState(urlResetEmail);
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

  // Forgot / Reset Password flow state
  const [resetStep, setResetStep] = useState<ResetStep>(urlResetToken ? "verify" : "none");
  const [resetCode, setResetCode] = useState("");
  const [resetToken, setResetToken] = useState(urlResetToken);
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetPreview, setResetPreview] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  // Legal / Marketing Form Consent (Signup)
  const [agreedLegal, setAgreedLegal] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  // MFA challenge state
  const [mfaCode, setMfaCode] = useState("");
  const [otpShakeTick, setOtpShakeTick] = useState(0);
  const [otpVerified, setOtpVerified] = useState(false);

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
          ? {
              step: "send_otp",
              name,
              email,
              password,
              termsAccepted: agreedLegal,
              marketingConsent: marketingOptIn,
            }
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
    if (mode === "signup" && !agreedLegal) {
      setErrorMsg("Please accept the Terms of Service and Privacy Policy to continue.");
      return;
    }
    await sendPasswordStepOtp();
  };

  const requestPasswordReset = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setResetSuccessMsg(null);
    try {
      const res = await fetch("/api/auth/password/forgot", {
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
        setErrorMsg(data.error || "Unable to send password reset code.");
        return;
      }
      setResetPreview(data.previewCode ?? null);
      setResetStep("verify");
      setInfoMsg(
        data.message ||
          "If an active account exists for this email, a 6-digit password reset code has been sent."
      );
    } catch {
      setErrorMsg("Unable to reach authentication server. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          resetToken
            ? { email, resetToken, newPassword: resetNewPassword }
            : { email, code: resetCode, newPassword: resetNewPassword }
        ),
      });
      const data = await safeParseJson<{ ok?: boolean; message?: string; error?: string }>(res);
      if (!res.ok) {
        setErrorMsg(data.error || "Invalid, expired, or already-used reset code.");
        setOtpShakeTick((t) => t + 1);
        return;
      }
      setResetStep("none");
      setResetCode("");
      setResetToken("");
      setResetNewPassword("");
      setResetPreview(null);
      setPassword("");
      setResetSuccessMsg(
        data.message || "Password updated and old sessions revoked. Sign in with your new password."
      );
    } catch {
      setErrorMsg("Unable to reset password right now. Please retry.");
    } finally {
      setSubmitting(false);
    }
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
          ? {
              step: "verify_otp",
              name,
              email,
              password,
              code: pwOtpCode,
              termsAccepted: agreedLegal,
              marketingConsent: marketingOptIn,
            }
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
        setOtpShakeTick((t) => t + 1);
        return;
      }

      if (data.requiresMfa) {
        setMfaRequired(true);
        return;
      }

      setOtpVerified(true);
      await refreshAuth();
      await new Promise((r) => setTimeout(r, 380));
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
        setOtpShakeTick((t) => t + 1);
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
        <div className="w-full max-w-[460px] space-y-5">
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

          {resetSuccessMsg && (
            <div
              role="status"
              className="rounded-md border border-[color-mix(in_srgb,var(--status-verified)_35%,transparent)] bg-[var(--status-verified-soft)] px-3.5 py-2.5 text-xs text-[var(--status-verified)]"
            >
              {resetSuccessMsg}
            </div>
          )}

          <Panel padded className="space-y-5">
            {resetStep !== "none" ? (
              resetStep === "request" ? (
                <form onSubmit={requestPasswordReset} className="space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Reset your password</h2>
                    <p className="text-xs text-ink-muted mt-1">
                      Enter your account email. We will issue a single-use 6-digit verification
                      code and revoke old sessions once reset.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="reset-email" className="block text-xs font-medium text-ink mb-1">
                      Work Email
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      spellCheck={false}
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-base sm:text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
                    <EnvelopeSimple size={15} aria-hidden="true" />
                    <span>Send Reset Verification Code</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep("none");
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="w-full text-center text-xs text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </form>
              ) : resetToken ? (
                <form onSubmit={confirmPasswordReset} className="space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Set a new password</h2>
                    <p className="text-xs text-ink-muted mt-1">
                      Single-use reset token verified from link for <span className="font-mono text-ink">{email}</span>.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="reset-link-pass" className="block text-xs font-medium text-ink mb-1">
                      New Password (minimum 8 characters)
                    </label>
                    <input
                      id="reset-link-pass"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Choose a strong new password"
                      className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-base sm:text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
                    Reset Password &amp; Sign Out Old Sessions
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setResetToken("");
                      setResetStep("request");
                    }}
                    className="w-full text-center text-xs text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Use 6-digit email code instead
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="reset-new-pass" className="block text-xs font-medium text-ink mb-1">
                      New Password (minimum 8 characters)
                    </label>
                    <input
                      id="reset-new-pass"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Choose a strong new password"
                      className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  <OtpCodeStage
                    email={email}
                    value={resetCode}
                    onChange={(code) => {
                      setResetCode(code);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    onSubmit={confirmPasswordReset}
                    onResend={() => requestPasswordReset()}
                    onEditAction={() => {
                      setResetStep("request");
                      setResetCode("");
                      setErrorMsg(null);
                    }}
                    editLabel="Change email address"
                    submitLabel="Reset Password & Sign Out Old Sessions"
                    submitting={submitting}
                    previewCode={resetPreview}
                    infoMsg={infoMsg}
                    hasError={Boolean(errorMsg)}
                    shakeTick={otpShakeTick}
                    stageLabel="Single-Use Password Reset Code"
                  />
                </div>
              )
            ) : mfaRequired ? (
              <form onSubmit={handleMfaVerify} className="space-y-4 otp-stage-enter">
                <div className="flex items-center justify-between rounded-lg border border-line bg-subtle px-3.5 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-canvas text-[var(--accent-text)]">
                      <ShieldCheck size={17} weight="duotone" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-ink">Authenticator 2FA Gate</div>
                      <div className="text-[11px] text-ink-muted font-mono">{email || "Protected Session"}</div>
                    </div>
                  </div>
                  <StatusBadge tone="info" label="TOTP Required" />
                </div>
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
                    className="h-11 w-full rounded-md border border-line bg-canvas px-3 text-center font-mono text-base tracking-[0.25em] text-ink focus:border-[var(--accent-primary)] focus:outline-none"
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
                              autoComplete="name"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Enter your full name"
                              className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-base sm:text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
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
                            spellCheck={false}
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-base sm:text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label
                              htmlFor="auth-pass"
                              className="block text-xs font-medium text-ink"
                            >
                              Password
                            </label>
                            {mode === "login" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setResetStep("request");
                                  setErrorMsg(null);
                                  setResetSuccessMsg(null);
                                }}
                                className="text-[11px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                              >
                                Forgot password?
                              </button>
                            )}
                          </div>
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
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-base sm:text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>

                        {mode === "signup" && (
                          <div className="space-y-2 rounded-md border border-line bg-subtle p-3 text-xs text-ink-secondary">
                            <label className="flex items-start gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                required
                                checked={agreedLegal}
                                onChange={(e) => setAgreedLegal(e.target.checked)}
                                className="mt-0.5 h-3.5 w-3.5 rounded border-line accent-[var(--accent-primary)]"
                              />
                              <span>
                                I agree to the{" "}
                                <Link href="/terms" className="text-ink font-medium underline underline-offset-2 hover:text-[var(--accent-text)]">
                                  Terms of Service
                                </Link>{" "}
                                and{" "}
                                <Link href="/privacy" className="text-ink font-medium underline underline-offset-2 hover:text-[var(--accent-text)]">
                                  Privacy Policy
                                </Link>
                                .
                              </span>
                            </label>
                            <label className="flex items-start gap-2 cursor-pointer text-[11px] text-ink-muted">
                              <input
                                type="checkbox"
                                checked={marketingOptIn}
                                onChange={(e) => setMarketingOptIn(e.target.checked)}
                                className="mt-0.5 h-3.5 w-3.5 rounded border-line accent-[var(--accent-primary)]"
                              />
                              <span>
                                Send me important product and security release notices (optional).
                              </span>
                            </label>
                          </div>
                        )}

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
                      <OtpCodeStage
                        email={email}
                        value={pwOtpCode}
                        onChange={(code) => {
                          setPwOtpCode(code);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        onSubmit={handlePasswordStep2}
                        onResend={sendPasswordStepOtp}
                        onEditAction={resetPwFlow}
                        editLabel="Edit email / password"
                        submitLabel={
                          mode === "signup"
                            ? "Verify OTP & Create Account"
                            : "Verify OTP & Sign In"
                        }
                        submitting={submitting}
                        previewCode={pwOtpPreview}
                        infoMsg={infoMsg}
                        hasError={Boolean(errorMsg)}
                        verifiedSuccess={otpVerified}
                        shakeTick={otpShakeTick}
                        stageLabel="6-Digit Email Verification Code"
                      />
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
                            spellCheck={false}
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-base sm:text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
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
                      <OtpCodeStage
                        email={email}
                        value={otpCode}
                        onChange={(code) => {
                          setOtpCode(code);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        onSubmit={handleVerifyOtp}
                        onResend={requestStandaloneOtp}
                        onEditAction={() => {
                          setOtpSent(false);
                          setOtpCode("");
                          setOtpPreview(null);
                          setErrorMsg(null);
                        }}
                        editLabel="Use another email"
                        submitLabel="Verify OTP & Sign In"
                        submitting={submitting}
                        previewCode={otpPreview}
                        infoMsg={infoMsg}
                        hasError={Boolean(errorMsg)}
                        verifiedSuccess={otpVerified}
                        shakeTick={otpShakeTick}
                        stageLabel="6-Digit Sign-In Code"
                      />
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

          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-ink-muted">
            <Link href="/privacy" className="hover:text-ink hover:underline">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-ink hover:underline">
              Terms of Service
            </Link>
            <Link href="/cookies" className="hover:text-ink hover:underline">
              Cookie Policy
            </Link>
            <Link href="/refund-policy" className="hover:text-ink hover:underline">
              Refund Policy
            </Link>
            <Link href="/dpa" className="hover:text-ink hover:underline">
              DPA
            </Link>
            <Link href="/security-policy" className="hover:text-ink hover:underline">
              Security
            </Link>
            <Link href="/licenses" className="hover:text-ink hover:underline">
              Licenses
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
