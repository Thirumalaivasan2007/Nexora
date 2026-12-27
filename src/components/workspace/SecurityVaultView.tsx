"use client";

import React, { useEffect, useState } from "react";
import { DownloadSimple, FolderOpen, Key, LockKey, Plus, ShieldCheck, Trash } from "@phosphor-icons/react";
import { Button, Panel, PanelHeader, StatusBadge } from "@/components/ui/Primitives";
import { useAuth } from "@/components/auth/AuthContext";

interface SecretMeta {
  id: string;
  name: string;
  hint: string;
  createdBy: string;
}

interface ComplianceData {
  score: number;
  activeMembers: number;
  mfaEnabledCount: number;
  mfaPercent: number;
  openHighFindings: number;
  totalFindings: number;
  samlConfigured: boolean;
  piiAlerts: Array<{ document: string; emails: number; phones: number; cardsOrSsn: number }>;
}

export function SecurityVaultView() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [findings, setFindings] = useState<Array<{ id: string; severity: string; title: string; location: string }>>([]);
  const [resolvedIds, setResolvedIds] = useState<string[]>([]);

  const [compliance, setCompliance] = useState<ComplianceData | null>(null);
  const [secrets, setSecrets] = useState<SecretMeta[]>([]);
  const [secName, setSecName] = useState("");
  const [secValue, setSecValue] = useState("");
  const [secMsg, setSecMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/security/compliance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setCompliance(d as ComplianceData); })
      .catch(() => {});

    fetch("/api/security/secrets", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { secrets?: SecretMeta[] } | null) => {
        if (d && Array.isArray(d.secrets)) setSecrets(d.secrets);
      })
      .catch(() => {});
  }, []);

  const runScan = async () => {
    setScanning(true);
    setScanNotice(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persistToContext: false }),
      });
      const data = (await res.json()) as {
        error?: string;
        scan?: {
          fileCount: number;
          secretFindings: Array<{ severity: string; title: string; location: string }>;
        };
      };
      if (!res.ok) {
        setScanNotice(data.error ?? "Scan requires Admin or Developer role.");
      } else if (data.scan) {
        setFindings(data.scan.secretFindings.map((f, i) => ({ id: `sec-${i}`, ...f })));
        setScanNotice(
          `Inspected ${data.scan.fileCount} workspace artifacts — ${data.scan.secretFindings.length} secret findings.`
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const handleSaveSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecMsg(null);
    const res = await fetch("/api/security/secrets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: secName, value: secValue }),
    });
    const data = (await res.json()) as { ok?: boolean; secret?: SecretMeta; error?: string };
    if (!res.ok || !data.secret) {
      setSecMsg(data.error ?? "Unable to store encrypted secret.");
      return;
    }
    setSecrets((prev) => [data.secret!, ...prev.filter((s) => s.id !== data.secret!.id)]);
    setSecName("");
    setSecValue("");
    setSecMsg(`Encrypted "${data.secret.name}" using AES-256-GCM.`);
  };

  const handleDeleteSecret = async (id: string) => {
    const res = await fetch(`/api/security/secrets?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) setSecrets((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-5">
      {/* Compliance Posture & PII Monitor */}
      <Panel>
        <PanelHeader
          title="Security &amp; Compliance Posture Monitor"
          description="Evaluates workspace MFA adoption, open secret alerts, SSO posture, and ContextOS PII exposure."
          actions={
            compliance && (
              <StatusBadge
                tone={compliance.score >= 85 ? "verified" : compliance.score >= 65 ? "warning" : "danger"}
                label={`Posture Score: ${compliance.score}/100`}
              />
            )
          }
        />
        <div className="p-5 grid gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded border border-line bg-subtle p-3">
            <div className="text-ink-muted">MFA Coverage</div>
            <div className="mt-1 font-mono text-sm font-semibold text-ink">
              {compliance ? `${compliance.mfaPercent}% (${compliance.mfaEnabledCount}/${compliance.activeMembers})` : "..."}
            </div>
          </div>
          <div className="rounded border border-line bg-subtle p-3">
            <div className="text-ink-muted">Open High Secrets</div>
            <div className="mt-1 font-mono text-sm font-semibold text-ink">
              {compliance ? compliance.openHighFindings : "..."}
            </div>
          </div>
          <div className="rounded border border-line bg-subtle p-3">
            <div className="text-ink-muted">Enterprise SAML 2.0</div>
            <div className="mt-1 font-mono text-sm font-semibold text-ink">
              {compliance?.samlConfigured ? "Configured" : "Optional"}
            </div>
          </div>
          <div className="rounded border border-line bg-subtle p-3">
            <div className="text-ink-muted">Docs w/ PII Patterns</div>
            <div className="mt-1 font-mono text-sm font-semibold text-ink">
              {compliance ? compliance.piiAlerts.length : "..."}
            </div>
          </div>
        </div>
        {compliance && compliance.piiAlerts.length > 0 && (
          <div className="border-t border-line-subtle px-5 py-3 text-xs space-y-1">
            <div className="font-semibold text-[var(--status-warning)]">Detected PII in ContextOS Documents:</div>
            {compliance.piiAlerts.map((a) => (
              <div key={a.document} className="font-mono text-ink-secondary">
                {a.document}: {a.emails} emails · {a.phones} phones · {a.cardsOrSsn} card/SSN matches
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Workspace Secret Scanner */}
      <Panel>
        <PanelHeader
          title="Workspace Credential &amp; Artifact Scanner"
          description="Scans your workspace ContextOS code & documents for exposed credentials."
          actions={
            <Button size="sm" variant="primary" loading={scanning} onClick={runScan}>
              <FolderOpen size={14} aria-hidden="true" />
              <span>Scan Workspace Artifacts</span>
            </Button>
          }
        />
        {scanNotice && (
          <div className="border-b border-line-subtle bg-subtle px-5 py-2.5 text-xs text-ink-secondary">
            {scanNotice}
          </div>
        )}
        <div className="divide-y divide-line-subtle">
          {findings.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-ink-muted">
              {scanNotice ? "0 exposed credentials detected." : "Click Scan Workspace Artifacts to inspect your workspace."}
            </div>
          ) : (
            findings.map((f) => {
              const resolved = resolvedIds.includes(f.id);
              return (
                <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={resolved ? "verified" : "danger"} label={resolved ? "Mitigated" : f.severity} />
                      <span className="font-medium text-ink">{f.title}</span>
                    </div>
                    <div className="font-mono text-ink-muted mt-0.5">{f.location}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setResolvedIds((p) => (p.includes(f.id) ? p.filter((x) => x !== f.id) : [...p, f.id]))}
                  >
                    {resolved ? "Reopen" : "Mark Mitigated"}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </Panel>

      {/* Encrypted Secret Manager (AES-256-GCM) */}
      <Panel>
        <PanelHeader
          title="Encrypted Secret Vault (AES-256-GCM)"
          description="Store workspace integration tokens and webhook secrets encrypted at rest."
          actions={<ShieldCheck size={16} className="text-[var(--status-verified)]" aria-hidden="true" />}
        />
        <div className="p-5 space-y-4 text-xs">
          {isAdmin && (
            <form onSubmit={handleSaveSecret} className="grid gap-2.5 sm:grid-cols-12 items-end">
              <div className="sm:col-span-4">
                <label className="block font-medium text-ink mb-1">Secret Name</label>
                <input
                  type="text"
                  required
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  placeholder="STRIPE_WEBHOOK_SECRET"
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-ink"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block font-medium text-ink mb-1">Secret Value</label>
                <input
                  type="password"
                  required
                  value={secValue}
                  onChange={(e) => setSecValue(e.target.value)}
                  placeholder="Enter secret value..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" variant="primary" size="md" className="w-full">
                  <LockKey size={14} aria-hidden="true" />
                  <span>Encrypt &amp; Store</span>
                </Button>
              </div>
            </form>
          )}
          {secMsg && <div className="text-ink-secondary">{secMsg}</div>}

          {secrets.length === 0 ? (
            <div className="text-ink-muted">No encrypted secrets stored in this workspace yet.</div>
          ) : (
            <div className="divide-y divide-line-subtle rounded border border-line">
              {secrets.map((s) => (
                <div key={s.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <span className="font-mono font-semibold text-ink">{s.name}</span>
                    <span className="ml-2 font-mono text-ink-muted">{s.hint}</span>
                  </div>
                  {isAdmin && (
                    <Button size="sm" variant="ghost" onClick={() => handleDeleteSecret(s.id)} aria-label={`Delete ${s.name}`}>
                      <Trash size={13} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}

export function PlatformExtensions() {
  const { user, refreshAuth } = useAuth();
  const isAdmin = user?.role === "admin";

  const [apiKeys, setApiKeys] = useState<Array<{ id: string; name: string; keyPrefix: string; role: string }>>([]);
  const [keyName, setKeyName] = useState("");
  const [keyRole, setKeyRole] = useState("developer");
  const [plainKey, setPlainKey] = useState<string | null>(null);

  const [projects, setProjects] = useState<Array<{ id: string; name: string; description: string; status: string }>>([]);
  const [projName, setProjName] = useState("");
  const [projDesc, setProjDesc] = useState("");

  const [profileName, setProfileName] = useState(user?.name ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [extNotice, setExtNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isAdmin) {
      fetch("/api/security/api-keys", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { apiKeys?: Array<{ id: string; name: string; keyPrefix: string; role: string }> } | null) => {
          if (d && Array.isArray(d.apiKeys)) setApiKeys(d.apiKeys);
        })
        .catch(() => {});
    }
    fetch("/api/platform/projects", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { projects?: Array<{ id: string; name: string; description: string; status: string }> } | null) => {
        if (d && Array.isArray(d.projects)) setProjects(d.projects);
      })
      .catch(() => {});
  }, [isAdmin]);

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlainKey(null);
    setExtNotice(null);
    const res = await fetch("/api/security/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: keyName, role: keyRole }),
    });
    const data = (await res.json().catch(() => ({}))) as { plainTextKey?: string; apiKey?: { id: string; name: string; keyPrefix: string; role: string }; error?: string };
    if (res.ok && data.apiKey) {
      setApiKeys((p) => [data.apiKey!, ...p]);
      setPlainKey(data.plainTextKey ?? null);
      setKeyName("");
    } else {
      setExtNotice(data.error ?? "Unable to generate API key.");
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtNotice(null);
    const res = await fetch("/api/platform/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: projName, description: projDesc }),
    });
    const data = (await res.json().catch(() => ({}))) as { project?: { id: string; name: string; description: string; status: string }; error?: string };
    if (res.ok && data.project) {
      setProjects((p) => [data.project!, ...p]);
      setProjName("");
      setProjDesc("");
    } else {
      setExtNotice(data.error ?? "Only Admin or Developer roles can create projects.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const res = await fetch("/api/platform/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: profileName, newPassword }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok) {
      setNewPassword("");
      setProfileMsg("Profile updated cleanly.");
      await refreshAuth();
    } else {
      setProfileMsg(data.error ?? "Failed to update profile.");
    }
  };

  const handleExportBackup = async () => {
    setExtNotice(null);
    const res = await fetch("/api/platform/export", { cache: "no-store" });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setExtNotice(d.error ?? "Export requires Admin role.");
      return;
    }
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nexora-workspace-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {extNotice && (
        <div role="alert" className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3.5 py-2 text-xs text-[var(--status-danger)]">
          {extNotice}
        </div>
      )}
      {/* Projects & Profile Row */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Workspace Projects" description="Organize initiatives inside this workspace." />
          <div className="p-5 space-y-4 text-xs">
            <form onSubmit={handleCreateProject} className="grid gap-2 sm:grid-cols-12 items-end">
              <input
                type="text"
                required
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
                placeholder="Project name..."
                className="sm:col-span-5 h-9 rounded border border-line bg-canvas px-3 text-ink"
              />
              <input
                type="text"
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                placeholder="Short scope..."
                className="sm:col-span-5 h-9 rounded border border-line bg-canvas px-3 text-ink"
              />
              <Button type="submit" size="md" variant="primary" className="sm:col-span-2">
                <Plus size={14} aria-hidden="true" />
              </Button>
            </form>
            {projects.length === 0 ? (
              <div className="text-ink-muted">No sub-projects created yet.</div>
            ) : (
              <div className="divide-y divide-line-subtle rounded border border-line">
                {projects.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-3 py-2.5">
                    <div>
                      <div className="font-semibold text-ink">{p.name}</div>
                      {p.description && <div className="text-ink-muted">{p.description}</div>}
                    </div>
                    <StatusBadge tone="verified" label={p.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Your User Profile" description="Update display name or account password." />
          <form onSubmit={handleSaveProfile} className="p-5 space-y-3 text-xs">
            <div>
              <label className="block font-medium text-ink mb-1">Full Name</label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink mb-1">New Password (optional)</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep current password"
                className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
              />
            </div>
            {profileMsg && <div className="text-ink-secondary">{profileMsg}</div>}
            <Button type="submit" size="sm" variant="primary">Save Profile</Button>
          </form>
        </Panel>
      </div>

      {/* Developer API Platform & Backup Export (Admin Only) */}
      {isAdmin && (
        <Panel>
          <PanelHeader
            title="Developer API Platform (/api/v1/**) &amp; Backup Export"
            description="Generate Bearer API keys for external integrations or export full workspace JSON."
            actions={
              <Button size="sm" variant="secondary" onClick={handleExportBackup}>
                <DownloadSimple size={14} aria-hidden="true" />
                <span>Export Backup JSON</span>
              </Button>
            }
          />
          <div className="p-5 space-y-4 text-xs">
            <form onSubmit={handleCreateApiKey} className="grid gap-2 sm:grid-cols-12 items-end">
              <div className="sm:col-span-6">
                <label className="block font-medium text-ink mb-1">API Key Label</label>
                <input
                  type="text"
                  required
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="CI/CD Pipeline Token"
                  className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium text-ink mb-1">Scope Role</label>
                <select
                  value={keyRole}
                  onChange={(e) => setKeyRole(e.target.value)}
                  className="h-9 w-full rounded border border-line bg-canvas px-2 text-ink"
                >
                  <option value="developer">developer</option>
                  <option value="viewer">viewer</option>
                  <option value="admin">admin</option>
                </select>
              </div>
              <Button type="submit" size="md" variant="primary" className="sm:col-span-3">
                <Key size={14} aria-hidden="true" />
                <span>Create API Key</span>
              </Button>
            </form>

            {plainKey && (
              <div className="rounded border border-[var(--status-verified)] bg-[var(--status-verified-soft)] p-3 font-mono space-y-1">
                <div className="font-semibold text-ink">Copy your API key now (shown once):</div>
                <div className="break-all text-ink">{plainKey}</div>
                <div className="text-[11px] text-ink-secondary">
                  Usage: Authorization: Bearer {plainKey} -&gt; POST /api/v1/ask or GET /api/v1/context
                </div>
              </div>
            )}

            {apiKeys.length > 0 && (
              <div className="divide-y divide-line-subtle rounded border border-line">
                {apiKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <span className="font-semibold text-ink">{k.name}</span>
                      <span className="ml-2 font-mono text-ink-muted">{k.keyPrefix}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone="neutral" label={k.role} />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          const r = await fetch(`/api/security/api-keys?id=${encodeURIComponent(k.id)}`, { method: "DELETE" });
                          if (r.ok) setApiKeys((p) => p.filter((x) => x.id !== k.id));
                        }}
                      >
                        <Trash size={13} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
