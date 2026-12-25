"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle, Spinner, Warning, XCircle } from "@phosphor-icons/react";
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
}

export function InviteAcceptPortal({ token }: { token: string }) {
  const router = useRouter();
  const { refreshAuth } = useAuth();

  const [inviteInfo, setInviteInfo] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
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

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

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
      await refreshAuth();
      window.setTimeout(() => router.replace("/workspace"), 1200);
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
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Return to NEXORA home">
            <NexoraLogo size={24} />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle compact />
            <Link
              href="/login"
              className="text-xs font-medium text-[var(--accent-text)] hover:underline"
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

          <Panel padded className="space-y-5">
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
                <Button variant="secondary" size="sm" onClick={() => router.replace("/login")}>
                  Go to Sign In
                </Button>
              </div>
            )}

            {!loading && inviteInfo && !outcome && (
              <>
                <div className="rounded-md border border-line bg-subtle p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">Invitation Request</span>
                    <StatusBadge tone="warning" label="Pending Your OK" />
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
                      className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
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
                      className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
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
                      className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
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
              </>
            )}

            {outcome === "accepted" && (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <CheckCircle
                  size={40}
                  className="text-[var(--status-verified)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-ink">
                  Confirmed! Account activated.
                </p>
                <p className="text-xs text-ink-muted">
                  Redirecting to NEXORA Workspace...
                </p>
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
                <Button variant="secondary" size="sm" onClick={() => router.replace("/")}>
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
