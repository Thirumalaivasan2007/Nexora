"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle, Spinner, Warning, XCircle } from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Button, Panel, StatusBadge, ThemeToggle } from "@/components/ui/Primitives";

interface InviteInfo {
  email: string;
  name: string;
  role: string;
  invitedBy: string;
  status: string;
  expiresAt: string;
  existingAccount?: boolean;
  hasPassword?: boolean;
  workspaceName?: string;
  organization?: string;
}

export function InviteAcceptPortal({ token }: { token: string }) {
  const { user } = useAuth();

  const [inviteInfo, setInviteInfo] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [existingPassword, setExistingPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<"accepted" | "declined" | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/auth/invite/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then(
        (data: {
          ok?: boolean;
          email?: string;
          name?: string;
          role?: string;
          invitedBy?: string;
          status?: string;
          expiresAt?: string;
          existingAccount?: boolean;
          hasPassword?: boolean;
          workspaceName?: string;
          organization?: string;
          error?: string;
        }) => {
          if (!active) return;
          if (data.ok && data.email) {
            setInviteInfo({
              email: data.email,
              name: data.name ?? "",
              role: data.role ?? "developer",
              invitedBy: data.invitedBy ?? "",
              status: data.status ?? "pending",
              expiresAt: data.expiresAt ?? "",
              existingAccount: Boolean(data.existingAccount),
              hasPassword: Boolean(data.hasPassword),
              workspaceName: data.workspaceName ?? "NEXORA Workspace",
              organization: data.organization ?? "",
            });
            if (data.name) setName(data.name);
          } else {
            setLoadError(data.error ?? "Invalid or expired invite link.");
          }
        }
      )
      .catch(() => {
        if (active) setLoadError("Could not validate invitation link.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const signedInAsInvitee = Boolean(
    user && inviteInfo && user.email.toLowerCase() === inviteInfo.email.toLowerCase()
  );

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (inviteInfo?.existingAccount) {
      if (!signedInAsInvitee && inviteInfo.hasPassword && !existingPassword) {
        setErrorMsg("Enter your existing account password or sign in first.");
        return;
      }
      setSubmitting(true);
      try {
        const res = await fetch("/api/auth/invite/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "accept",
            token,
            password: signedInAsInvitee ? "" : existingPassword,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          requiresMfa?: boolean;
          error?: string;
        };
        if (!res.ok) {
          setErrorMsg(data.error ?? "Failed to accept invitation.");
          return;
        }
        if (data.requiresMfa) {
          window.location.assign(
            new URL(
              `/login?step=mfa&next=${encodeURIComponent("/workspace")}`,
              window.location.origin
            ).toString()
          );
          return;
        }
        setOutcome("accepted");
        window.setTimeout(
          () =>
            window.location.assign(
              new URL("/workspace", window.location.origin).toString()
            ),
          700
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password !== confirm) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept", token, name, password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to accept invitation.");
        return;
      }
      setOutcome("accepted");
      window.setTimeout(
        () =>
          window.location.assign(
            new URL("/workspace", window.location.origin).toString()
          ),
        700
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "decline", token }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to decline invitation.");
        return;
      }
      setOutcome("declined");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="nexora-mesh-bg min-h-dvh flex flex-col bg-canvas text-ink overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-line bg-[var(--glass-elevated)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Return to NEXORA home">
            <NexoraLogo size={24} />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle compact />
            <Link
              href="/login"
              className="btn-fill-center rounded-lg liquid-glass px-3 py-1.5 text-xs font-medium text-ink hover:text-[var(--accent-text)]"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              Workspace Invitation
            </h1>
            <p className="text-sm text-ink-secondary">
              Review your invitation request and confirm OK to activate your account.
            </p>
          </div>

          <Panel padded className="liquid-glass-elevated space-y-5">
            {loading && (
              <div className="flex items-center justify-center gap-2 py-8 text-ink-muted text-sm">
                <Spinner size={18} className="animate-spin" aria-hidden="true" />
                <span>Validating invitation...</span>
              </div>
            )}

            {!loading && loadError && (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <Warning size={36} className="text-[var(--status-warning)]" aria-hidden="true" />
                <p className="text-sm font-medium text-ink">{loadError}</p>
                <p className="text-xs text-ink-muted">
                  Ask your workspace admin to send a fresh invite.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    window.location.assign(
                      new URL("/login", window.location.origin).toString()
                    )
                  }
                >
                  Go to Sign In
                </Button>
              </div>
            )}

            {!loading && inviteInfo && !outcome && (
              <>
                <div className="rounded-xl border border-line bg-subtle/75 backdrop-blur-sm p-4 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">Invitation Request</span>
                    <StatusBadge tone="warning" label="Pending Your OK" />
                  </div>
                  <div className="text-ink-secondary">
                    <span className="font-medium text-ink">Workspace:</span>{" "}
                    <span className="font-semibold text-ink">
                      {inviteInfo.workspaceName ?? "NEXORA Workspace"}
                    </span>
                    {inviteInfo.organization ? ` (${inviteInfo.organization})` : ""}
                  </div>
                  <div className="text-ink-secondary">
                    <span className="font-medium text-ink">Invited by:</span>{" "}
                    {inviteInfo.invitedBy}
                  </div>
                  <div className="text-ink-secondary">
                    <span className="font-medium text-ink">Your Email:</span>{" "}
                    <span className="font-mono">{inviteInfo.email}</span>
                  </div>
                  <div className="text-ink-secondary">
                    <span className="font-medium text-ink">Assigned Role:</span>{" "}
                    <span className="capitalize font-medium text-ink">
                      {inviteInfo.role}
                    </span>
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-md border border-[color-mix(in_srgb,var(--status-danger)_35%,transparent)] bg-[var(--status-danger-soft)] p-3 text-xs text-[var(--status-danger)]"
                  >
                    {errorMsg}
                  </div>
                )}

                {inviteInfo.existingAccount ? (
                  <div className="space-y-4">
                    <div className="rounded-md border border-line bg-canvas p-3 text-xs text-ink-secondary leading-relaxed">
                      Your existing NEXORA account and current workspaces will remain completely intact. Joining adds{" "}
                      <strong className="text-ink">{inviteInfo.workspaceName}</strong> as an additional workspace with the{" "}
                      <strong className="capitalize text-ink">{inviteInfo.role}</strong> role.
                    </div>

                    {signedInAsInvitee ? (
                      <form onSubmit={handleAccept} className="flex flex-col sm:flex-row gap-2">
                        <Button
                          type="submit"
                          variant="primary"
                          size="lg"
                          loading={submitting}
                          className="flex-1"
                        >
                          <CheckCircle size={15} aria-hidden="true" />
                          <span>OK — Join {inviteInfo.workspaceName}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="lg"
                          disabled={submitting}
                          onClick={handleDecline}
                        >
                          Decline
                        </Button>
                      </form>
                    ) : (
                      <div className="space-y-3">
                        <Button
                          type="button"
                          variant="primary"
                          size="lg"
                          className="w-full"
                          onClick={() =>
                            window.location.assign(
                              new URL(
                                `/login?next=${encodeURIComponent(`/invite/${token}`)}`,
                                window.location.origin
                              ).toString()
                            )
                          }
                        >
                          <span>Sign in as {inviteInfo.email} to Confirm OK</span>
                        </Button>

                        {inviteInfo.hasPassword && (
                          <form onSubmit={handleAccept} className="space-y-3 border-t border-line-subtle pt-3">
                            <div>
                              <label
                                htmlFor="existing-invite-pass"
                                className="block text-xs font-medium text-ink mb-1"
                              >
                                Or verify with your existing password
                              </label>
                              <input
                                id="existing-invite-pass"
                                type="password"
                                required
                                value={existingPassword}
                                onChange={(e) => setExistingPassword(e.target.value)}
                                placeholder="Enter existing account password"
                                className="glass-input h-11 w-full rounded-xl px-3.5 text-base sm:text-sm text-ink"
                              />
                            </div>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <Button
                                type="submit"
                                variant="secondary"
                                size="lg"
                                loading={submitting}
                                className="flex-1"
                              >
                                <CheckCircle size={15} aria-hidden="true" />
                                <span>Verify &amp; Join Workspace</span>
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="lg"
                                disabled={submitting}
                                onClick={handleDecline}
                              >
                                Decline
                              </Button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleAccept} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="invite-name"
                      className="block text-xs font-medium text-ink mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="invite-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="glass-input h-11 w-full rounded-xl px-3.5 text-base sm:text-sm text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="invite-pass"
                      className="block text-xs font-medium text-ink mb-1"
                    >
                      Set Password
                    </label>
                    <input
                      id="invite-pass"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="glass-input h-11 w-full rounded-xl px-3.5 text-base sm:text-sm text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="invite-confirm"
                      className="block text-xs font-medium text-ink mb-1"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="invite-confirm"
                      type="password"
                      required
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Repeat password"
                      className="glass-input h-11 w-full rounded-xl px-3.5 text-base sm:text-sm text-ink"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      loading={submitting}
                      className="flex-1"
                    >
                      <CheckCircle size={15} aria-hidden="true" />
                      <span>OK — Confirm &amp; Join</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      disabled={submitting}
                      onClick={handleDecline}
                    >
                      Decline
                    </Button>
                  </div>
                </form>
                )}
              </>
            )}

            {outcome === "accepted" && (
              <div className="flex flex-col items-center gap-3 py-6 text-center otp-stage-enter">
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <span aria-hidden="true" className="verified-ring-pulse absolute inset-0 rounded-full border-2 border-[var(--status-verified)]" />
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--status-verified)] bg-surface text-[var(--status-verified)]">
                    <CheckCircle size={28} weight="fill" aria-hidden="true" />
                  </div>
                </div>
                <p className="text-sm font-semibold text-ink">
                  Confirmed! Account activated.
                </p>
                <p className="text-xs text-ink-muted">
                  Redirecting to NEXORA Workspace...
                </p>
                <a
                  href="/workspace"
                  className="btn-ripple inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--status-verified)] px-4 text-xs font-semibold text-white"
                >
                  <span>Enter Workspace</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </a>
              </div>
            )}

            {outcome === "declined" && (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <XCircle
                  size={40}
                  className="text-ink-muted"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-ink">
                  Invitation Declined
                </p>
                <p className="text-xs text-ink-muted">
                  You have declined this workspace invitation.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    window.location.assign(
                      new URL("/", window.location.origin).toString()
                    )
                  }
                >
                  Return Home
                </Button>
              </div>
            )}
          </Panel>
        </div>
      </main>
    </div>
  );
}
