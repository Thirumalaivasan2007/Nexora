"use client";

import React, { useEffect, useState } from "react";
import { Play, Plus, Trash } from "@phosphor-icons/react";
import { Button, Panel, PanelHeader, StatusBadge } from "@/components/ui/Primitives";
import { useAuth } from "@/components/auth/AuthContext";

interface UsagePayload {
  monthlyTokensUsed: number;
  monthlyTokenLimit: number;
  estimatedMonthCostUsd: number;
  retentionDays: number;
  recentLogs: Array<{ id: number; division: string; model: string; totalTokens: number; actor: string; createdAt: string }>;
  backgroundJobs: Array<{ id: string; title: string; status: string; resultSummary: string; createdAt: string }>;
}

interface IntegrationItem {
  id: string;
  kind: string;
  name: string;
  endpointUrl: string;
  active: boolean;
}

export function CostOpsWorkspace() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [probeUrl, setProbeUrl] = useState("/api/health");
  const [probeLoading, setProbeLoading] = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [healthInfo, setHealthInfo] = useState<{ connected?: boolean; supabaseStorageConfigured?: boolean; aiConfigured?: boolean } | null>(null);
  const [usage, setUsage] = useState<UsagePayload | null>(null);
  const [quotaInput, setQuotaInput] = useState("2000000");
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);

  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [intKind, setIntKind] = useState("mcp");
  const [intName, setIntName] = useState("");
  const [intUrl, setIntUrl] = useState("");
  const [intNotice, setIntNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/workspace", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { health?: { connected?: boolean; supabaseStorageConfigured?: boolean; aiConfigured?: boolean } } | null) => {
        if (d?.health) setHealthInfo(d.health);
      })
      .catch(() => {});

    fetch("/api/platform/usage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          const u = d as UsagePayload;
          setUsage(u);
          setQuotaInput(String(u.monthlyTokenLimit));
        }
      })
      .catch(() => {});

    fetch("/api/platform/integrations", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { integrations?: IntegrationItem[] } | null) => {
        if (d && Array.isArray(d.integrations)) setIntegrations(d.integrations);
      })
      .catch(() => {});
  }, []);

  const runProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbeLoading(true);
    setPingResult(null);
    try {
      const res = await fetch("/api/operations/probe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: probeUrl }),
      });
      const data = (await res.json()) as { target?: string; status?: number; latencyMs?: number; detail?: string; error?: string };
      setPingResult(data.error ? `Rejected: ${data.error}` : `${data.target} -> HTTP ${data.status} (${data.latencyMs}ms) · ${data.detail}`);
    } finally {
      setProbeLoading(false);
    }
  };

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuotaNotice(null);
    const limit = Number(quotaInput) || 2000000;
    const res = await fetch("/api/platform/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthlyTokenLimit: limit }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok && usage) {
      setUsage({ ...usage, monthlyTokenLimit: limit });
      setQuotaNotice(`Monthly token limit saved (${limit.toLocaleString()} tokens).`);
    } else if (!res.ok) {
      setQuotaNotice(data.error ?? "Unable to update quota.");
    }
  };

  const handleAddIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntNotice(null);
    const res = await fetch("/api/platform/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: intKind, name: intName, endpointUrl: intUrl }),
    });
    const data = (await res.json().catch(() => ({}))) as { integration?: IntegrationItem; error?: string };
    if (res.ok && data.integration) {
      setIntegrations((p) => [data.integration!, ...p]);
      setIntName("");
      setIntUrl("");
      setIntNotice(`Connected "${data.integration.name}".`);
    } else {
      setIntNotice(data.error ?? "Unable to add integration.");
    }
  };

  return (
    <div className="space-y-5">
      {/* AI Token Usage, Cost Tracker & Quota */}
      <Panel>
        <PanelHeader
          title="AI Model Cost Tracker &amp; Token Usage Limits"
          description="Live Gemini token telemetry and monthly workspace spending forecast."
          actions={
            <StatusBadge
              tone={healthInfo?.aiConfigured ? "verified" : "neutral"}
              label={healthInfo?.aiConfigured ? "Gemini Live" : "Deterministic Mode"}
            />
          }
        />
        <div className="p-5 space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded border border-line bg-subtle p-3">
              <div className="text-ink-muted">Tokens Used (Month)</div>
              <div className="mt-1 font-mono text-sm font-semibold text-ink">
                {usage ? usage.monthlyTokensUsed.toLocaleString() : "..."}
              </div>
            </div>
            <div className="rounded border border-line bg-subtle p-3">
              <div className="text-ink-muted">Monthly Token Limit</div>
              <div className="mt-1 font-mono text-sm font-semibold text-ink">
                {usage ? usage.monthlyTokenLimit.toLocaleString() : "..."}
              </div>
            </div>
            <div className="rounded border border-line bg-subtle p-3">
              <div className="text-ink-muted">Est. Month AI Spend</div>
              <div className="mt-1 font-mono text-sm font-semibold text-ink">
                ${usage ? usage.estimatedMonthCostUsd.toFixed(4) : "0.0000"}
              </div>
            </div>
            <div className="rounded border border-line bg-subtle p-3">
              <div className="text-ink-muted">Service Health</div>
              <div className="mt-1 font-mono text-sm font-semibold text-ink">
                {healthInfo?.connected ? "Operational" : "Checking..."}
              </div>
            </div>
          </div>

          {isAdmin && (
            <form onSubmit={handleSaveQuota} className="flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-ink-muted mb-1">Monthly Token Quota</label>
                <input
                  type="number"
                  min={10000}
                  value={quotaInput}
                  onChange={(e) => setQuotaInput(e.target.value)}
                  className="h-8 w-44 rounded border border-line bg-canvas px-2.5 font-mono text-ink"
                />
              </div>
              <Button type="submit" size="sm" variant="secondary">Update Quota</Button>
              {quotaNotice && (
                <span className="text-ink-secondary">{quotaNotice}</span>
              )}
            </form>
          )}
        </div>
      </Panel>

      {/* Endpoint Latency Probe */}
      <Panel>
        <PanelHeader
          title="Live Endpoint &amp; Connector Health Probe"
          description="Measures real HTTP latency cleanly without SSRF risk."
        />
        <div className="p-5 space-y-3 text-xs">
          <form onSubmit={runProbe} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={probeUrl}
              onChange={(e) => setProbeUrl(e.target.value)}
              className="h-9 flex-1 rounded border border-line bg-canvas px-3 font-mono text-ink"
              placeholder="/api/health or https://..."
            />
            <Button type="submit" variant="primary" size="md" loading={probeLoading}>
              <Play size={13} weight="fill" aria-hidden="true" />
              <span>Run Probe</span>
            </Button>
          </form>
          {pingResult && (
            <div className="rounded border border-line bg-subtle px-3.5 py-2.5 font-mono text-ink">
              {pingResult}
            </div>
          )}
        </div>
      </Panel>

      {/* Integration Hub & MCP Connectors */}
      <Panel>
        <PanelHeader
          title="Integration Hub (MCP Servers, Webhooks &amp; REST)"
          description="Register external MCP servers and approved webhook integrations."
        />
        <div className="p-5 space-y-4 text-xs">
          {isAdmin && (
            <form onSubmit={handleAddIntegration} className="grid gap-2 sm:grid-cols-12 items-end">
              <select
                value={intKind}
                onChange={(e) => setIntKind(e.target.value)}
                className="sm:col-span-2 h-9 rounded border border-line bg-canvas px-2 text-ink"
              >
                <option value="mcp">MCP</option>
                <option value="webhook">Webhook</option>
                <option value="rest">REST API</option>
              </select>
              <input
                type="text"
                required
                value={intName}
                onChange={(e) => setIntName(e.target.value)}
                placeholder="Connector Name..."
                className="sm:col-span-4 h-9 rounded border border-line bg-canvas px-3 text-ink"
              />
              <input
                type="url"
                required
                value={intUrl}
                onChange={(e) => setIntUrl(e.target.value)}
                placeholder="https://..."
                className="sm:col-span-4 h-9 rounded border border-line bg-canvas px-3 font-mono text-ink"
              />
              <Button type="submit" size="md" variant="primary" className="sm:col-span-2">
                <Plus size={14} aria-hidden="true" />
                <span>Connect</span>
              </Button>
            </form>
          )}
          {intNotice && (
            <div className="rounded border border-line bg-subtle px-3 py-2 text-ink-secondary">
              {intNotice}
            </div>
          )}
          {integrations.length === 0 ? (
            <div className="text-ink-muted">No external MCP or webhook connectors registered yet.</div>
          ) : (
            <div className="divide-y divide-line-subtle rounded border border-line">
              {integrations.map((i) => (
                <div key={i.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <StatusBadge tone="info" label={i.kind.toUpperCase()} />
                    <span className="ml-2 font-semibold text-ink">{i.name}</span>
                    <div className="font-mono text-[11px] text-ink-muted mt-0.5">{i.endpointUrl}</div>
                  </div>
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        setIntNotice(null);
                        const r = await fetch(`/api/platform/integrations?id=${encodeURIComponent(i.id)}`, { method: "DELETE" });
                        if (r.ok) {
                          setIntegrations((p) => p.filter((x) => x.id !== i.id));
                        } else {
                          const d = (await r.json().catch(() => ({}))) as { error?: string };
                          setIntNotice(d.error ?? "Unable to remove connector.");
                        }
                      }}
                    >
                      <Trash size={13} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {/* AI Call Logs & Background Job Telemetry */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Recent AI Token Calls"
            description="Audited per-division Gemini model usage persisted in PostgreSQL."
          />
          <div className="divide-y divide-line-subtle text-xs">
            {!usage || usage.recentLogs.length === 0 ? (
              <div className="p-5 text-ink-muted">No AI model calls logged yet.</div>
            ) : (
              usage.recentLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">
                      {log.division} <span className="font-mono text-[11px] text-ink-muted">({log.model})</span>
                    </div>
                    <div className="text-[11px] text-ink-muted truncate">{log.actor}</div>
                  </div>
                  <StatusBadge tone="neutral" label={`${log.totalTokens.toLocaleString()} tok`} />
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Background Job Queue"
            description="Execution telemetry across AgentOS & FlowPilot background runs."
          />
          <div className="divide-y divide-line-subtle text-xs">
            {!usage || usage.backgroundJobs.length === 0 ? (
              <div className="p-5 text-ink-muted">No background jobs recorded yet.</div>
            ) : (
              usage.backgroundJobs.map((job) => (
                <div key={job.id} className="flex items-start justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">{job.title}</div>
                    {job.resultSummary && (
                      <div className="text-[11px] text-ink-secondary line-clamp-2">{job.resultSummary}</div>
                    )}
                  </div>
                  <StatusBadge
                    tone={job.status === "completed" ? "verified" : job.status === "failed" ? "danger" : "warning"}
                    label={job.status.toUpperCase()}
                  />
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
