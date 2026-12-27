"use client";

import React, { useState, useSyncExternalStore } from "react";
import { CheckCircle, Play, Plus, Trash, Warning } from "@phosphor-icons/react";
import { AgentItem } from "@/lib/nexora-data";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
  TabStrip,
} from "@/components/ui/Primitives";

type AgentTab = "orchestration" | "studio";

const AGENTS_STORAGE_KEY = "nexora-custom-agents";
const AGENTS_EVENT = "nexora-agents-change";
const EMPTY_JSON = "[]";

function subscribeAgents(cb: () => void) {
  window.addEventListener(AGENTS_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(AGENTS_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getAgentsSnapshot() {
  try {
    return localStorage.getItem(AGENTS_STORAGE_KEY) ?? EMPTY_JSON;
  } catch {
    return EMPTY_JSON;
  }
}

function getAgentsServerSnapshot() {
  return EMPTY_JSON;
}

function saveAgentsList(next: AgentItem[]) {
  try {
    localStorage.setItem(AGENTS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(AGENTS_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

export function AgentOSWorkspace() {
  const [tab, setTab] = useState<AgentTab>("orchestration");
  const rawAgents = useSyncExternalStore(
    subscribeAgents,
    getAgentsSnapshot,
    getAgentsServerSnapshot
  );

  let agents: AgentItem[] = [];
  try {
    const parsed = JSON.parse(rawAgents);
    if (Array.isArray(parsed)) agents = parsed as AgentItem[];
  } catch {
    agents = [];
  }

  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [missionPrompt, setMissionPrompt] = useState("");
  const [dispatching, setDispatching] = useState(false);
  const [handoffLog, setHandoffLog] = useState<
    Array<{ ok: boolean; text: string }>
  >([]);

  // Studio state
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newPerm, setNewPerm] = useState<AgentItem["permission"]>("Read-Only");

  const selectedAgent =
    agents.find((a) => a.id === selectedAgentId) ?? agents[0] ?? null;

  const runMission = async (e: React.FormEvent) => {
    e.preventDefault();
    const goal = missionPrompt.trim();
    if (!goal) return;

    setDispatching(true);
    const stamp = () => new Date().toTimeString().slice(0, 8);
    const nextLogs: Array<{ ok: boolean; text: string }> = [];

    try {
      // Execute real system verification + workspace scan sequentially
      const healthRes = await fetch("/api/health", { cache: "no-store" });
      const healthData = await healthRes.json();
      nextLogs.push({
        ok: healthRes.ok,
        text: `[${stamp()}] Health Check (/api/health) -> ${String(
          healthData?.message ?? healthRes.status
        )}`,
      });

      const scanRes = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persistToContext: false }),
      });
      const scanData = await scanRes.json();
      if (scanRes.ok && scanData?.scan) {
        nextLogs.push({
          ok: true,
          text: `[${stamp()}] Workspace Analyzer (/api/scan) -> Inspected ${scanData.scan.fileCount} artifacts (${scanData.scan.totalLines} lines, ${scanData.scan.secretFindings.length} secret alerts).`,
        });
      } else {
        nextLogs.push({
          ok: false,
          text: `[${stamp()}] Workspace Analyzer (/api/scan) -> ${
            scanData?.error || `HTTP ${scanRes.status}`
          }`,
        });
      }

      const aiRes = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: goal }),
      });
      if (aiRes.ok) {
        const aiData = (await aiRes.json()) as {
          aiPowered?: boolean;
          answer?: string;
          model?: string;
        };
        if (aiData.answer) {
          nextLogs.push({
            ok: true,
            text: `[${stamp()}] ${aiData.aiPowered ? "Gemini Agent" : "Agent Synthesis"} (${aiData.model ?? "ai"}) -> ${aiData.answer}`,
          });
        }
      }

      const verRes = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claim: goal,
          sourceDoc: selectedAgent?.name ?? "AgentOS Runner",
        }),
      });
      const verData = await verRes.json();
      if (verRes.ok && verData?.result) {
        nextLogs.push({
          ok: verData.result.status === "Verified",
          text: `[${stamp()}] Evidence Verifier (/api/verify) -> ${verData.result.status} (${verData.result.confidence}% match · ${verData.result.citation})`,
        });
      } else {
        nextLogs.push({
          ok: false,
          text: `[${stamp()}] Evidence Verifier (/api/verify) -> ${
            verData?.error || `HTTP ${verRes.status}`
          }`,
        });
      }

      if (agents.length > 0) {
        saveAgentsList(
          agents.map((a) => ({
            ...a,
            lastAction: `Executed live checks for: "${goal}" at ${stamp()}`,
          }))
        );
      }

      setHandoffLog((prev) => [...nextLogs.reverse(), ...prev].slice(0, 15));
    } finally {
      setDispatching(false);
    }
  };

  const updatePermission = (
    agentId: string,
    permission: AgentItem["permission"]
  ) => {
    saveAgentsList(
      agents.map((a) => (a.id === agentId ? { ...a, permission } : a))
    );
  };

  const deleteAgent = (agentId: string) => {
    saveAgentsList(agents.filter((a) => a.id !== agentId));
  };

  const handleCreateAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRole.trim()) return;
    const suffix =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().slice(0, 8)
        : String(agents.length + 1);
    const created: AgentItem = {
      id: `ag-${suffix}`,
      name: newName.trim(),
      role: newRole.trim(),
      version: "v1.0.0",
      permission: newPerm,
      status: "Idle",
      evalScore: 100,
      tokensUsed: 0,
      costUsd: 0,
      memoryKeys: ["workspace-default"],
      lastAction: "Registered cleanly; ready for real execution.",
    };
    saveAgentsList([created, ...agents]);
    setSelectedAgentId(created.id);
    setNewName("");
    setNewRole("");
    setTab("orchestration");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
            AgentOS — AI &amp; Agent Runner
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Register custom workspace agents, scope permission boundaries, and dispatch real backend verification &amp; scan runs.
          </p>
        </div>

        <StatusBadge
          tone="info"
          label={`${agents.length} registered agents`}
        />
      </div>

      <TabStrip
        ariaLabel="AgentOS views"
        value={tab}
        onChange={setTab}
        items={[
          { id: "orchestration", label: "Orchestration & Roster", count: agents.length },
          { id: "studio", label: "Create Agent" },
        ]}
      />

      {tab === "orchestration" && (
        <div className="space-y-6">
          <Panel padded>
            <form
              onSubmit={runMission}
              className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end"
            >
              <div className="flex-1">
                <label
                  htmlFor="mission-input"
                  className="block text-xs font-semibold text-ink mb-1"
                >
                  Run Real Workspace Checks (Health + Repo Scan + Claim Verification)
                </label>
                <input
                  id="mission-input"
                  type="text"
                  value={missionPrompt}
                  onChange={(e) => setMissionPrompt(e.target.value)}
                  placeholder="Enter requirement or claim to run against live workspace APIs..."
                  className="h-10 w-full rounded-md border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <Button type="submit" variant="primary" size="md" loading={dispatching}>
                <Play size={14} weight="fill" aria-hidden="true" />
                <span>Run Real Checks</span>
              </Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title="Registered Agent Profiles"
              description="Manage custom agent roles and tool access boundaries."
              actions={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setTab("studio")}
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>New Agent</span>
                </Button>
              }
            />
            {agents.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No custom agents registered yet. Open the{" "}
                <button
                  type="button"
                  onClick={() => setTab("studio")}
                  className="font-semibold text-[var(--accent-text)] underline cursor-pointer"
                >
                  Create Agent
                </button>{" "}
                tab to define your own agent profile, or run real workspace checks directly above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line bg-subtle text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Agent</th>
                      <th className="px-3 py-2.5 font-medium">Permission</th>
                      <th className="px-3 py-2.5 font-medium">Last Activity</th>
                      <th className="px-4 py-2.5 font-medium text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {agents.map((agent) => (
                      <tr
                        key={agent.id}
                        onClick={() => setSelectedAgentId(agent.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedAgent?.id === agent.id
                            ? "bg-brand-soft"
                            : "hover:bg-hover/60"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink text-sm">
                            {agent.name}
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            {agent.role}
                          </div>
                        </td>
                        <td
                          className="px-3 py-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            aria-label={`Permission for ${agent.name}`}
                            value={agent.permission}
                            onChange={(e) =>
                              updatePermission(
                                agent.id,
                                e.target.value as AgentItem["permission"]
                              )
                            }
                            className="h-7 rounded border border-line bg-canvas px-2 text-xs text-ink"
                          >
                            <option value="Read-Only">Read-Only</option>
                            <option value="Scoped Write">Scoped Write</option>
                            <option value="External API">External API</option>
                          </select>
                        </td>
                        <td className="px-3 py-3 text-ink-secondary">
                          {agent.lastAction}
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            size="sm"
                            variant="danger"
                            aria-label={`Remove ${agent.name}`}
                            onClick={() => deleteAgent(agent.id)}
                          >
                            <Trash size={13} aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHeader
              title="Live Execution Output Log"
              description="Actual HTTP & verification outputs from dispatched checks."
            />
            <div className="p-4 space-y-2 font-mono text-xs">
              {handoffLog.length === 0 ? (
                <div className="text-center text-ink-muted py-3">
                  No runs executed yet. Submit a goal above to inspect live API results.
                </div>
              ) : (
                handoffLog.map((entry, i) => (
                  <div
                    key={`${entry.text}-${i}`}
                    className="flex items-start gap-2 rounded border border-line-subtle bg-subtle px-3 py-2 text-ink-secondary"
                  >
                    {entry.ok ? (
                      <CheckCircle
                        size={14}
                        className="text-[var(--status-verified)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Warning
                        size={14}
                        className="text-[var(--status-warning)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span className="break-all">{entry.text}</span>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      )}

      {tab === "studio" && (
        <Panel padded className="max-w-2xl">
          <form onSubmit={handleCreateAgent} className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Create Workspace Agent
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Define a real agent profile and access boundary stored locally for your workspace.
              </p>
            </div>

            <div>
              <label
                htmlFor="studio-name"
                className="block text-xs font-medium text-ink mb-1"
              >
                Agent Name
              </label>
              <input
                id="studio-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Security Audit Agent"
                className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="studio-role"
                className="block text-xs font-medium text-ink mb-1"
              >
                Responsibility / Task Scope
              </label>
              <input
                id="studio-role"
                type="text"
                required
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder="e.g. Run periodic code & schema checks on repository"
                className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="studio-perm"
                className="block text-xs font-medium text-ink mb-1"
              >
                Permission Boundary
              </label>
              <select
                id="studio-perm"
                value={newPerm}
                onChange={(e) =>
                  setNewPerm(e.target.value as AgentItem["permission"])
                }
                className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="Read-Only">Read-Only (Context &amp; Inspect)</option>
                <option value="Scoped Write">Scoped Write (Scan &amp; Verify)</option>
                <option value="External API">External API (Webhooks / Probes)</option>
              </select>
            </div>

            <Button type="submit" variant="primary" size="md">
              <Plus size={14} aria-hidden="true" />
              <span>Register Agent to Roster</span>
            </Button>
          </form>
        </Panel>
      )}
    </div>
  );
}
