"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  EnvelopeSimple,
  Key,
  PaperPlaneTilt,
  ShieldCheck,
  Trash,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { UserRole } from "@/lib/auth-crypto";
import { useAuth } from "@/components/auth/AuthContext";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/Primitives";

interface PendingInviteSummary {
  id: string;
  invitedBy: string;
  expiresAt: string;
  acceptUrl: string;
}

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

interface TeamMember {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: "active" | "pending";
  mfaEnabled: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  pendingInvite?: PendingInviteSummary | null;
}

interface SamlConnection {
  id: string;
  name: string;
  domain: string;
  idpEntityId: string;
  ssoUrl: string;
  defaultRole: UserRole;
  active: boolean;
}

export function SecurityAccessPanel() {
  const { user, refreshAuth } = useAuth();
  const isAdmin = user?.role === "admin";

  // MFA Setup State
  const [mfaSetup, setMfaSetup] = useState<{
    secretBase32: string;
    qrDataUrl: string;
  } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [mfaMessage, setMfaMessage] = useState<string | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [adminMfaEnforced, setAdminMfaEnforced] = useState(false);
  const [policySaving, setPolicySaving] = useState(false);

  // Team RBAC + 2-step Invite State (Admin)
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<UserRole>("developer");
  const [inviteStep, setInviteStep] = useState<"details" | "otp">("details");
  const [adminOtp, setAdminOtp] = useState("");
  const [adminOtpPreview, setAdminOtpPreview] = useState<string | null>(null);
  const [inviteSending, setInviteSending] = useState(false);
  const [lastAcceptUrl, setLastAcceptUrl] = useState<string | null>(null);
  const [teamMsg, setTeamMsg] = useState<string | null>(null);
  const [teamError, setTeamError] = useState<string | null>(null);

  // SAML 2.0 Connections State (Admin)
  const [samlList, setSamlList] = useState<SamlConnection[]>([]);
  const [samlName, setSamlName] = useState("");
  const [samlDomain, setSamlDomain] = useState("");
  const [samlEntityId, setSamlEntityId] = useState("");
  const [samlSsoUrl, setSamlSsoUrl] = useState("");
  const [samlCert, setSamlCert] = useState("");
  const [samlRole, setSamlRole] = useState<UserRole>("developer");
  const [samlMsg, setSamlMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [teamRes, samlRes] = await Promise.all([
        fetch("/api/auth/team", { cache: "no-store" }),
        fetch("/api/auth/saml/connections", { cache: "no-store" }),
      ]);
      if (teamRes.ok) {
        const teamData = (await teamRes.json()) as { members?: TeamMember[] };
        if (Array.isArray(teamData.members)) setMembers(teamData.members);
      }
      if (samlRes.ok) {
        const samlData = (await samlRes.json()) as {
          connections?: SamlConnection[];
        };
        if (Array.isArray(samlData.connections)) setSamlList(samlData.connections);
      }
    } catch {
      // Ignore transient errors
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    Promise.all([
      fetch("/api/auth/team", { cache: "no-store" }),
      fetch("/api/auth/saml/connections", { cache: "no-store" }),
      fetch("/api/auth/mfa/policy", { cache: "no-store" }),
    ])
      .then(async ([teamRes, samlRes, policyRes]) => {
        if (!active) return;
        if (teamRes.ok) {
          const teamData = (await teamRes.json()) as { members?: TeamMember[] };
          if (active && Array.isArray(teamData.members)) {
            setMembers(teamData.members);
          }
        }
        if (samlRes.ok) {
          const samlData = (await samlRes.json()) as {
            connections?: SamlConnection[];
          };
          if (active && Array.isArray(samlData.connections)) {
            setSamlList(samlData.connections);
          }
        }
        if (policyRes.ok) {
          const policyData = (await policyRes.json()) as { requireAdminMfa?: boolean };
          if (active) setAdminMfaEnforced(Boolean(policyData.requireAdminMfa));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const startMfaSetup = async () => {
    setMfaError(null);
    setMfaMessage(null);
    const res = await fetch("/api/auth/mfa", { cache: "no-store" });
    const data = (await res.json()) as {
      secretBase32?: string;
      qrDataUrl?: string;
      error?: string;
    };
    if (!res.ok || !data.secretBase32 || !data.qrDataUrl) {
      setMfaError(data.error || "Sign in to configure 2FA.");
      return;
    }
    setMfaSetup({ secretBase32: data.secretBase32, qrDataUrl: data.qrDataUrl });
  };

  const confirmEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaSetup) return;
    setMfaError(null);
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "enable",
        secretBase32: mfaSetup.secretBase32,
        code: mfaCode,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      recoveryCodes?: string[];
      error?: string;
    };
    if (!res.ok) {
      setMfaError(data.error || "Invalid authenticator code.");
      return;
    }
    setRecoveryCodes(data.recoveryCodes ?? []);
    setMfaSetup(null);
    setMfaCode("");
    setMfaMessage("2FA Authenticator enabled. Save your 8 backup recovery codes safely.");
    await refreshAuth();
  };

  const toggleAdminMfaPolicy = async () => {
    setPolicySaving(true);
    setMfaError(null);
    setMfaMessage(null);
    try {
      const next = !adminMfaEnforced;
      const res = await fetch("/api/auth/mfa/policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requireAdminMfa: next }),
      });
      const data = await safeParseJson<{ requireAdminMfa?: boolean; error?: string }>(res);
      if (!res.ok) {
        setMfaError(data.error || "Unable to update Admin 2FA policy.");
        return;
      }
      setAdminMfaEnforced(Boolean(data.requireAdminMfa));
      setMfaMessage(
        data.requireAdminMfa
          ? "Workspace policy updated: Authenticator 2FA is strictly required for Admin actions."
          : "Workspace Admin 2FA enforcement policy turned off."
      );
      await refreshAuth();
    } catch {
      setMfaError("Failed to update Admin 2FA policy.");
    } finally {
      setPolicySaving(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "disable", code: disableCode }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setMfaError(data.error || "Could not disable 2FA.");
      return;
    }
    setDisableCode("");
    setRecoveryCodes(null);
    setMfaMessage("2FA has been disabled on your account.");
    await refreshAuth();
  };

  // Invite Step 1: Send 6-digit OTP to Admin (inviter) email
  const requestInviterOtp = async () => {
    setTeamError(null);
    setTeamMsg(null);
    setLastAcceptUrl(null);
    setInviteSending(true);
    try {
      const res = await fetch("/api/auth/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "send_admin_otp",
          name: inviteName,
          email: inviteEmail,
          role: inviteRole,
        }),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        previewCode?: string;
        message?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        setTeamError(data.error || "Unable to send inviter verification OTP.");
        return;
      }
      setAdminOtpPreview(data.previewCode ?? null);
      setInviteStep("otp");
      setTeamMsg(
        data.message || "Enter the verification code sent to your email."
      );
    } catch {
      setTeamError("Unable to reach server while sending inviter OTP.");
    } finally {
      setInviteSending(false);
    }
  };

  const handleInviteStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestInviterOtp();
  };

  // Invite Step 2: Verify inviter OTP and dispatch pending invite request
  const handleInviteStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamError(null);
    setTeamMsg(null);
    setInviteSending(true);
    try {
      const res = await fetch("/api/auth/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "confirm_and_send",
          name: inviteName,
          email: inviteEmail,
          role: inviteRole,
          adminOtp,
        }),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        acceptUrl?: string;
        message?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        setTeamError(data.error || "Invalid verification code.");
        return;
      }
      setInviteStep("details");
      setInviteName("");
      setInviteEmail("");
      setAdminOtp("");
      setAdminOtpPreview(null);
      setLastAcceptUrl(data.acceptUrl ?? null);
      setTeamMsg(
        data.message ||
          "Invite sent! User status remains Pending until they confirm OK."
      );
      await loadAdminData();
    } catch {
      setTeamError("Unable to confirm invite right now. Please try again.");
    } finally {
      setInviteSending(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    setTeamError(null);
    setTeamMsg(null);
    const res = await fetch(
      `/api/auth/invite?id=${encodeURIComponent(inviteId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setTeamError("Could not cancel pending invite.");
      return;
    }
    setTeamMsg("Cancelled pending invite.");
    await loadAdminData();
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    setTeamError(null);
    setTeamMsg(null);
    const res = await fetch("/api/auth/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setTeamError(data.error || "Role update rejected.");
      return;
    }
    setTeamMsg("Updated user role.");
    await loadAdminData();
  };

  const handleAddSaml = async (e: React.FormEvent) => {
    e.preventDefault();
    setSamlMsg(null);
    const res = await fetch("/api/auth/saml/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: samlName,
        domain: samlDomain,
        idpEntityId: samlEntityId,
        ssoUrl: samlSsoUrl,
        certificatePem: samlCert,
        defaultRole: samlRole,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setSamlMsg(data.error || "Could not save SAML connection.");
      return;
    }
    setSamlDomain("");
    setSamlEntityId("");
    setSamlSsoUrl("");
    setSamlCert("");
    setSamlMsg("Saved SAML 2.0 Identity Provider.");
    await loadAdminData();
    await refreshAuth();
  };

  const handleDeleteSaml = async (id: string) => {
    await fetch(`/api/auth/saml/connections?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadAdminData();
    await refreshAuth();
  };

  const copyValue = (key: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  return (
    <div className="space-y-6 min-w-0">
      {/* Personal 2FA / MFA Card */}
      <Panel>
        <PanelHeader
          title="Multi-Factor Authentication (2FA Authenticator + Recovery Codes)"
          description="Protect your account with Google Authenticator, Microsoft Authenticator, or 1Password."
          actions={
            <StatusBadge
              tone={user?.mfaEnabled ? "verified" : "warning"}
              label={user?.mfaEnabled ? "2FA Active" : "2FA Not Enabled"}
            />
          }
        />
        <div className="p-5 space-y-4 text-xs">
          {isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-subtle px-3.5 py-2.5">
              <div>
                <div className="font-semibold text-ink">Enforce 2FA for All Workspace Admins</div>
                <div className="text-[11px] text-ink-muted">
                  Blocks Admin invites and role modifications unless the Admin has TOTP 2FA enabled.
                </div>
              </div>
              <Button
                variant={adminMfaEnforced ? "primary" : "secondary"}
                size="sm"
                loading={policySaving}
                onClick={toggleAdminMfaPolicy}
              >
                <ShieldCheck size={13} aria-hidden="true" />
                <span>{adminMfaEnforced ? "Enforced (On)" : "Enforce Admin 2FA"}</span>
              </Button>
            </div>
          )}

          {isAdmin && !user?.mfaEnabled && (
            <div className="rounded-md border border-[color-mix(in_srgb,var(--status-warning)_35%,transparent)] bg-[var(--status-warning-soft)] px-3.5 py-2.5 text-xs text-ink">
              <strong className="text-[var(--status-warning)]">Admin 2FA Protection Recommended:</strong>{" "}
              Your workspace carries Admin privileges without an authenticator app bound. Enable TOTP 2FA below to lock team invites, secrets, and RBAC settings with 2FA.
            </div>
          )}
          {mfaError && (
            <div className="rounded border border-[color-mix(in_srgb,var(--status-danger)_35%,transparent)] bg-[var(--status-danger-soft)] p-3 text-[var(--status-danger)]">
              {mfaError}
            </div>
          )}
          {mfaMessage && (
            <div className="rounded border border-[color-mix(in_srgb,var(--status-verified)_35%,transparent)] bg-[var(--status-verified-soft)] p-3 text-ink">
              {mfaMessage}
            </div>
          )}

          {!user?.mfaEnabled ? (
            !mfaSetup ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-ink-secondary">
                  Scan a QR code with your phone authenticator app to enforce a 6-digit
                  2FA check on Password, Email OTP, OAuth, and SAML logins.
                </p>
                <Button variant="primary" size="sm" onClick={startMfaSetup}>
                  <ShieldCheck size={14} aria-hidden="true" />
                  <span>Setup 2FA Authenticator</span>
                </Button>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-12 items-start">
                <div className="sm:col-span-4 min-w-0 flex flex-col items-center rounded-md border border-line bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mfaSetup.qrDataUrl}
                    alt="Scan this QR code in your authenticator app"
                    width={180}
                    height={180}
                  />
                </div>
                <form
                  onSubmit={confirmEnableMfa}
                  className="sm:col-span-8 min-w-0 space-y-3"
                >
                  <div>
                    <div className="text-ink-muted mb-1">Manual Secret Key</div>
                    <div className="rounded border border-line bg-subtle px-3 py-2 font-mono text-ink select-all break-all">
                      {mfaSetup.secretBase32}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="enable-mfa-code"
                      className="block font-medium text-ink mb-1"
                    >
                      Enter 6-digit code from Authenticator App
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        id="enable-mfa-code"
                        type="text"
                        required
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder="123456"
                        className="h-9 w-40 rounded-md border border-line bg-canvas px-3 font-mono text-sm text-ink"
                      />
                      <Button type="submit" variant="primary" size="md">
                        Verify &amp; Activate 2FA
                      </Button>
                    </div>
                  </div>
                </form>
              </div>
            )
          ) : (
            <form
              onSubmit={handleDisableMfa}
              className="flex flex-wrap items-end justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="font-semibold text-ink">
                  2FA Authenticator is active on {user.email}
                </div>
                <p className="text-ink-muted">
                  Enter a current 6-digit authenticator code or backup code to turn off 2FA.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  aria-label="Current 2FA code to disable MFA"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder="2FA code"
                  className="h-9 w-36 rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
                />
                <Button type="submit" variant="danger" size="sm">
                  Disable 2FA
                </Button>
              </div>
            </form>
          )}

          {recoveryCodes && recoveryCodes.length > 0 && (
            <div className="rounded-md border border-line bg-subtle p-4 space-y-2">
              <div className="font-semibold text-ink">
                Single-Use Backup Recovery Codes (Store safely)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                {recoveryCodes.map((c) => (
                  <div
                    key={c}
                    className="rounded border border-line bg-surface px-2.5 py-1.5 text-center text-ink"
                  >
                    {c}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Panel>

      {/* Team Members & RBAC (Admin Only Invite with Inviter OTP -> Pending until Invitee OK) */}
      <Panel>
        <PanelHeader
          title="Team Members & Role-Based Permissions (RBAC)"
          description="Inviting verifies your email via OTP first, sends a request link to the invitee, and keeps their status Pending until they confirm OK."
          actions={
            <StatusBadge
              tone={isAdmin ? "verified" : "neutral"}
              label={`Your Role: ${(user?.role ?? "viewer").toUpperCase()}`}
            />
          }
        />
        {!isAdmin ? (
          <div className="p-5 text-xs text-ink-muted flex items-center gap-2">
            <UsersThree size={16} aria-hidden="true" />
            <span>
              Only a Workspace <strong>Admin</strong> can invite team members or change role
              permissions.
            </span>
          </div>
        ) : (
          <div className="p-5 space-y-5 text-xs">
            {inviteStep === "details" ? (
              <form
                onSubmit={handleInviteStep1}
                className="grid gap-2.5 sm:grid-cols-12 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block font-medium text-ink mb-1">
                    Invitee Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Member full name"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-medium text-ink mb-1">
                    Invitee Email
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="member@company.com"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-ink mb-1">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as UserRole)}
                    className="h-9 w-full rounded-md border border-line bg-canvas px-2.5 py-1 text-xs text-ink"
                  >
                    <option value="developer">Developer</option>
                    <option value="viewer">Viewer</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={inviteSending}
                    className="w-full"
                  >
                    <EnvelopeSimple size={14} aria-hidden="true" />
                    <span>Send Invite (OTP Verify)</span>
                  </Button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleInviteStep2}
                className="rounded-md border border-line bg-subtle p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-ink">
                      Step 2: Verify Inviter Email ({user?.email})
                    </div>
                    <div className="text-ink-muted">
                      Inviting <strong>{inviteName}</strong> ({inviteEmail}) as{" "}
                      <span className="capitalize">{inviteRole}</span>
                    </div>
                  </div>
                  <StatusBadge tone="warning" label="Inviter OTP Required" />
                </div>

                {adminOtpPreview && (
                  <div className="rounded-md border border-[color-mix(in_srgb,var(--status-warning)_35%,transparent)] bg-[var(--status-warning-soft)] p-3 text-xs text-ink">
                    SMTP not configured — preview OTP for <strong>{user?.email}</strong>:{" "}
                    <span className="font-mono font-bold tracking-widest">
                      {adminOtpPreview}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-44">
                    <label
                      htmlFor="inviter-otp-code"
                      className="block font-medium text-ink mb-1"
                    >
                      6-Digit Inviter OTP
                    </label>
                    <input
                      id="inviter-otp-code"
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      required
                      autoFocus
                      value={adminOtp}
                      onChange={(e) => setAdminOtp(e.target.value)}
                      placeholder="000000"
                      className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-sm tracking-widest text-ink"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={inviteSending}
                  >
                    <PaperPlaneTilt size={14} aria-hidden="true" />
                    <span>Verify OTP &amp; Send Invite</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={inviteSending}
                    onClick={requestInviterOtp}
                  >
                    Resend OTP
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={() => {
                      setInviteStep("details");
                      setAdminOtp("");
                      setAdminOtpPreview(null);
                      setTeamError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            {teamError && (
              <div
                role="alert"
                className="rounded border border-[color-mix(in_srgb,var(--status-danger)_35%,transparent)] bg-[var(--status-danger-soft)] p-3 text-[var(--status-danger)]"
              >
                {teamError}
              </div>
            )}

            {teamMsg && (
              <div className="rounded border border-[color-mix(in_srgb,var(--status-verified)_35%,transparent)] bg-[var(--status-verified-soft)] p-3 text-ink space-y-2">
                <div>{teamMsg}</div>
                {lastAcceptUrl && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="font-mono text-[11px] break-all text-ink-secondary">
                      {lastAcceptUrl}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => copyValue("invite-url", lastAcceptUrl)}
                    >
                      {copiedKey === "invite-url" ? (
                        <Check size={12} aria-hidden="true" />
                      ) : (
                        <Copy size={12} aria-hidden="true" />
                      )}
                      <span>Copy Invite Link</span>
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="overflow-x-auto rounded-md border border-line">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-subtle text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Member</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Role</th>
                    <th className="px-4 py-2.5 font-medium">2FA</th>
                    <th className="px-4 py-2.5 font-medium">Access / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-ink">{m.name}</div>
                        <div className="font-mono text-[11px] text-ink-muted">
                          {m.email}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          tone={m.status === "pending" ? "warning" : "verified"}
                          label={m.status === "pending" ? "Pending OK" : "Active"}
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          aria-label={`Role for ${m.email}`}
                          value={m.role}
                          onChange={(e) =>
                            handleRoleChange(m.id, e.target.value as UserRole)
                          }
                          className="h-8 rounded border border-line bg-canvas px-2 py-1 text-xs text-ink"
                        >
                          <option value="admin">admin</option>
                          <option value="developer">developer</option>
                          <option value="viewer">viewer</option>
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          tone={m.mfaEnabled ? "verified" : "neutral"}
                          label={m.mfaEnabled ? "Enabled" : "Off"}
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        {m.status === "pending" && m.pendingInvite ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                copyValue(
                                  `row-${m.id}`,
                                  m.pendingInvite!.acceptUrl
                                )
                              }
                            >
                              {copiedKey === `row-${m.id}` ? (
                                <Check size={12} aria-hidden="true" />
                              ) : (
                                <Copy size={12} aria-hidden="true" />
                              )}
                              <span>Copy Link</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Cancel invite for ${m.email}`}
                              onClick={() =>
                                handleRevokeInvite(m.pendingInvite!.id)
                              }
                            >
                              <X size={13} aria-hidden="true" />
                            </Button>
                          </div>
                        ) : (
                          <span className="font-mono text-ink-muted">
                            {m.lastLoginAt
                              ? new Date(m.lastLoginAt).toLocaleDateString()
                              : "Ready"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      {/* Enterprise SAML 2.0 SSO Configuration */}
      <Panel>
        <PanelHeader
          title="Enterprise SAML 2.0 Single Sign-On"
          description="Connect Okta, Microsoft Entra ID, Google Workspace, or Keycloak to your workspace."
        />
        <div className="p-5 space-y-5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                key: "meta",
                label: "SP Metadata XML URL",
                value: `${origin}/api/auth/saml/metadata`,
              },
              {
                key: "acs",
                label: "ACS Callback URL (POST)",
                value: `${origin}/api/auth/saml/callback`,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="min-w-0 flex items-center justify-between gap-2 rounded-md border border-line bg-subtle p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-ink-muted">{item.label}</div>
                  <div className="truncate font-mono text-ink mt-0.5">
                    {item.value}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => copyValue(item.key, item.value)}
                >
                  {copiedKey === item.key ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                </Button>
              </div>
            ))}
          </div>

          {isAdmin && (
            <>
              <form onSubmit={handleAddSaml} className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-ink mb-1">
                    Identity Provider Name
                  </label>
                  <input
                    type="text"
                    required
                    value={samlName}
                    onChange={(e) => setSamlName(e.target.value)}
                    placeholder="e.g. Okta / Entra ID"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink mb-1">
                    Company Email Domain
                  </label>
                  <input
                    type="text"
                    required
                    value={samlDomain}
                    onChange={(e) => setSamlDomain(e.target.value)}
                    placeholder="company.com"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink mb-1">
                    IdP Entity ID / Issuer
                  </label>
                  <input
                    type="text"
                    required
                    value={samlEntityId}
                    onChange={(e) => setSamlEntityId(e.target.value)}
                    placeholder="http://www.okta.com/exk..."
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink mb-1">
                    IdP SSO Login URL
                  </label>
                  <input
                    type="url"
                    required
                    value={samlSsoUrl}
                    onChange={(e) => setSamlSsoUrl(e.target.value)}
                    placeholder="https://idp.company.com/app/sso/saml"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-ink mb-1">
                    X.509 Public Certificate (PEM)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={samlCert}
                    onChange={(e) => setSamlCert(e.target.value)}
                    placeholder="-----BEGIN CERTIFICATE----- ..."
                    className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs text-ink"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-ink-muted">Default Role:</label>
                  <select
                    value={samlRole}
                    onChange={(e) => setSamlRole(e.target.value as UserRole)}
                    className="h-8 rounded border border-line bg-canvas px-2 py-1 text-xs text-ink"
                  >
                    <option value="developer">Developer</option>
                    <option value="viewer">Viewer</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="md">
                    <Key size={14} aria-hidden="true" />
                    <span>Save SAML 2.0 Connection</span>
                  </Button>
                </div>
              </form>

              {samlMsg && <div className="text-ink-muted">{samlMsg}</div>}

              {samlList.length > 0 && (
                <div className="divide-y divide-line-subtle rounded-md border border-line">
                  {samlList.map((conn) => (
                    <div
                      key={conn.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <div>
                        <div className="font-semibold text-ink">
                          {conn.name} (@{conn.domain})
                        </div>
                        <div className="font-mono text-[11px] text-ink-muted">
                          {conn.ssoUrl} · Default role: {conn.defaultRole}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteSaml(conn.id)}
                        aria-label={`Delete ${conn.name}`}
                      >
                        <Trash size={14} aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
