"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, DownloadSimple, EnvelopeSimple, Trash, Warning } from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { Button, Panel, PanelHeader, StatusBadge } from "@/components/ui/Primitives";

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

export function AccountPrivacyCard() {
  const router = useRouter();
  const { user, refreshAuth } = useAuth();

  // Verified Email Change
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [confirmCurrentEmail, setConfirmCurrentEmail] = useState("");
  const [emailStep, setEmailStep] = useState<"idle" | "otp">("idle");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailPreview, setEmailPreview] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);

  // GDPR Data Export
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Withdrawable Marketing Consent (GDPR Art. 7)
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [consentSaving, setConsentSaving] = useState(false);

  // Self-Service Account Deletion
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/auth/account/consent", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { marketingConsent?: boolean } | null) => {
        if (active && data && typeof data.marketingConsent === "boolean") {
          setMarketingConsent(data.marketingConsent);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const toggleMarketingConsent = async () => {
    setConsentSaving(true);
    try {
      const res = await fetch("/api/auth/account/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketingConsent: !marketingConsent }),
      });
      const data = await safeParseJson<{ marketingConsent?: boolean; error?: string }>(res);
      if (res.ok && typeof data.marketingConsent === "boolean") {
        setMarketingConsent(data.marketingConsent);
      }
    } finally {
      setConsentSaving(false);
    }
  };

  if (!user) return null;

  const isPasswordProvider = user.provider === "password";

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailBusy(true);
    setEmailError(null);
    setEmailNotice(null);
    try {
      const res = await fetch("/api/auth/account/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "send_otp",
          newEmail,
          currentPassword,
          confirmCurrentEmail,
        }),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        message?: string;
        previewCode?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        setEmailError(data.error || "Unable to send email change code.");
        return;
      }
      setEmailStep("otp");
      setEmailPreview(data.previewCode ?? null);
      setEmailNotice(data.message || "Enter the 6-digit verification code sent to your new email.");
    } catch {
      setEmailError("Unable to reach server. Please retry.");
    } finally {
      setEmailBusy(false);
    }
  };

  const handleConfirmEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailBusy(true);
    setEmailError(null);
    setEmailNotice(null);
    try {
      const res = await fetch("/api/auth/account/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "confirm",
          newEmail,
          currentPassword,
          confirmCurrentEmail,
          code: emailOtp,
        }),
      });
      const data = await safeParseJson<{ ok?: boolean; error?: string }>(res);
      if (!res.ok) {
        setEmailError(data.error || "Email change failed.");
        return;
      }
      setEmailStep("idle");
      setNewEmail("");
      setCurrentPassword("");
      setConfirmCurrentEmail("");
      setEmailOtp("");
      setEmailPreview(null);
      setEmailNotice("Account email updated and prior sessions rotated.");
      await refreshAuth();
    } catch {
      setEmailError("Unable to verify code right now.");
    } finally {
      setEmailBusy(false);
    }
  };

  const handleExportData = async () => {
    setExportBusy(true);
    setExportError(null);
    try {
      const res = await fetch("/api/auth/account/export");
      const data = await safeParseJson<{ error?: string } & Record<string, unknown>>(res);
      if (!res.ok) {
        setExportError(data.error || "Unable to export account data.");
        return;
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nexora-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Failed to generate export file.");
    } finally {
      setExportBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isPasswordProvider ? { password: deletePassword } : { confirmText: deleteConfirmText }
        ),
      });
      const data = await safeParseJson<{ ok?: boolean; error?: string }>(res);
      if (!res.ok) {
        setDeleteError(data.error || "Unable to delete account.");
        return;
      }
      await refreshAuth();
      router.replace("/");
      router.refresh();
    } catch {
      setDeleteError("Unable to complete deletion right now.");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Panel>
      <PanelHeader
        title="My Account, Data Export &amp; Privacy Controls"
        description="Change your verified sign-in email, export your GDPR personal record as JSON, or permanently delete your account."
        actions={<StatusBadge tone="verified" label={user.email} />}
      />
      <div className="p-5 space-y-6 text-xs">
        {/* Verified Email Change */}
        <div className="space-y-3">
          <div className="font-semibold text-ink">Change Verified Email Address</div>
          {emailError && (
            <div role="alert" className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-3 py-2 text-[var(--status-danger)]">
              {emailError}
            </div>
          )}
          {emailNotice && (
            <div className="rounded border border-line bg-subtle px-3 py-2 text-ink">
              {emailNotice}
              {emailPreview && (
                <span className="ml-2 font-mono font-semibold text-[var(--accent-text)]">
                  Preview code: {emailPreview}
                </span>
              )}
            </div>
          )}

          {emailStep === "idle" ? (
            <form onSubmit={handleRequestEmailChange} className="grid gap-3 sm:grid-cols-12 items-end">
              <div className="sm:col-span-5">
                <label className="block font-medium text-ink mb-1">New Email Address</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new-address@company.com"
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                />
              </div>
              <div className="sm:col-span-4">
                {isPasswordProvider ? (
                  <>
                    <label className="block font-medium text-ink mb-1">Current Password</label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Verify current password"
                      className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                    />
                  </>
                ) : (
                  <>
                    <label className="block font-medium text-ink mb-1">Confirm Current Email</label>
                    <input
                      type="email"
                      required
                      value={confirmCurrentEmail}
                      onChange={(e) => setConfirmCurrentEmail(e.target.value)}
                      placeholder={user.email}
                      className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                    />
                  </>
                )}
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" variant="secondary" size="md" loading={emailBusy} className="w-full">
                  <EnvelopeSimple size={14} aria-hidden="true" />
                  <span>Send Verification OTP</span>
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirmEmailChange} className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block font-medium text-ink mb-1">6-Digit Code Sent to {newEmail}</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={emailOtp}
                  onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="h-9 w-40 rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
                />
              </div>
              <Button type="submit" variant="primary" size="md" loading={emailBusy}>
                Confirm Email Change
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => {
                  setEmailStep("idle");
                  setEmailOtp("");
                  setEmailError(null);
                }}
              >
                Cancel
              </Button>
            </form>
          )}
        </div>

        {/* GDPR Export, Marketing Consent, Subscription Plan & Account Deletion */}
        <div className="border-t border-line-subtle pt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-ink">Marketing &amp; Release Updates Consent</div>
            <p className="text-ink-muted mt-0.5">
              Grant or withdraw optional email update consent anytime (GDPR Art. 7). Strictly necessary security OTP emails always remain active.
            </p>
          </div>
          <Button variant={marketingConsent ? "primary" : "secondary"} size="md" loading={consentSaving} onClick={toggleMarketingConsent}>
            {marketingConsent ? "Opted In (Click to Withdraw)" : "Withdrawn (Click to Opt In)"}
          </Button>
        </div>

        <div className="border-t border-line-subtle pt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-ink flex items-center gap-1.5">
              <CreditCard size={14} aria-hidden="true" />
              <span>Workspace Subscription &amp; Billing</span>
            </div>
            <p className="text-ink-muted mt-0.5">
              Current Tier: <strong className="text-ink">Starter Evaluation ($0 / month)</strong> — zero card stored or automatic renewals. Review{" "}
              <Link href="/refund-policy" className="text-ink font-medium underline underline-offset-2 hover:text-[var(--accent-text)]">
                Refund &amp; Cancellation Policy
              </Link>
              .
            </p>
          </div>
          <StatusBadge tone="verified" label="Evaluation Free" />
        </div>

        <div className="border-t border-line-subtle pt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-ink">Personal Data Portability (GDPR)</div>
            <p className="text-ink-muted mt-0.5">
              Download your account profile and workspace memberships as structured JSON.
            </p>
            {exportError && <p className="text-[var(--status-danger)] mt-1">{exportError}</p>}
          </div>
          <Button variant="secondary" size="md" loading={exportBusy} onClick={handleExportData}>
            <DownloadSimple size={14} aria-hidden="true" />
            <span>Download My Data (.json)</span>
          </Button>
        </div>

        <div className="border-t border-line-subtle pt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[var(--status-danger)] flex items-center gap-1.5">
                <Warning size={14} aria-hidden="true" />
                <span>Delete Account Permanently</span>
              </div>
              <p className="text-ink-muted mt-0.5">
                Permanently revokes active sessions and erases your user credentials from NEXORA.
              </p>
            </div>
            {!showDeleteConfirm && (
              <Button
                variant="danger"
                size="md"
                onClick={() => {
                  setShowDeleteConfirm(true);
                  setDeleteError(null);
                }}
              >
                <Trash size={14} aria-hidden="true" />
                <span>Delete My Account</span>
              </Button>
            )}
          </div>

          {showDeleteConfirm && (
            <form
              onSubmit={handleDeleteAccount}
              className="rounded-md border border-[var(--status-danger)]/35 bg-[var(--status-danger-soft)] p-4 space-y-3"
            >
              {deleteError && (
                <div role="alert" className="text-[var(--status-danger)] font-medium">
                  {deleteError}
                </div>
              )}
              <div className="flex flex-wrap items-end gap-3">
                {isPasswordProvider ? (
                  <div className="flex-1 min-w-[220px]">
                    <label className="block font-medium text-ink mb-1">
                      Enter your password to permanently delete {user.email}
                    </label>
                    <input
                      type="password"
                      required
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Current password"
                      className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                    />
                  </div>
                ) : (
                  <div className="flex-1 min-w-[220px]">
                    <label className="block font-medium text-ink mb-1">
                      Type <span className="font-mono font-bold">DELETE</span> to permanently erase {user.email}
                    </label>
                    <input
                      type="text"
                      required
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
                    />
                  </div>
                )}
                <Button type="submit" variant="danger" size="md" loading={deleteBusy}>
                  Confirm Permanent Delete
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeletePassword("");
                    setDeleteConfirmText("");
                    setDeleteError(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Panel>
  );
}
