"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle, Eye, Microphone, Play, Plus, Sparkle, Trash } from "@phosphor-icons/react";
import { DivisionBadge } from "@/components/ui/DivisionIcon";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
  TabStrip,
} from "@/components/ui/Primitives";
import { DivisionGuideBanner } from "./DivisionGuideBanner";

type AgentTab = "orchestration" | "studio" | "multimodal";

interface AgentRecord {
  id: string;
  name: string;
  role: string;
  systemPrompt: string;
  model: string;
  permission: string;
  status: string;
}

interface AgentRunRecord {
  id: string;
  goal: string;
  agentNames: string[];
  status: string;
  outputSummary: string;
  logs: string[];
  durationMs: number;
  createdAt: string;
}

interface AgentTemplate {
  name: string;
  role: string;
  permission: string;
  model: string;
  systemPrompt: string;
}

export function AgentOSWorkspace() {
  const [tab, setTab] = useState<AgentTab>("orchestration");
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [runs, setRuns] = useState<AgentRunRecord[]>([]);
  const [templates, setTemplates] = useState<AgentTemplate[]>([]);

  const [missionPrompt, setMissionPrompt] = useState("");
  const [dispatching, setDispatching] = useState(false);
  const [agentNotice, setAgentNotice] = useState<string | null>(null);

  // Studio fields
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [newModel, setNewModel] = useState("gemini-3.5-flash-lite");
  const [newPerm, setNewPerm] = useState("Read-Only");

  // Multimodal Vision / Voice fields
  const [visionPrompt, setVisionPrompt] = useState("Describe all UI, architecture, or text inside this image.");
  const [visionOutput, setVisionOutput] = useState<string | null>(null);
  const [visionLoading, setVisionLoading] = useState(false);

  const [voiceOutput, setVoiceOutput] = useState<string | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);

  useEffect(() => {
    fetch("/api/agents", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { agents?: AgentRecord[]; runs?: AgentRunRecord[]; templates?: AgentTemplate[] } | null) => {
        if (!d) return;
        if (Array.isArray(d.agents)) setAgents(d.agents);
        if (Array.isArray(d.runs)) setRuns(d.runs);
        if (Array.isArray(d.templates)) setTemplates(d.templates);
      })
      .catch(() => {});
  }, []);

  const runMission = async (e: React.FormEvent) => {
    e.preventDefault();
    const goal = missionPrompt.trim();
    if (!goal) return;
    setDispatching(true);
    setAgentNotice(null);
    try {
      const res = await fetch("/api/agents/orchestrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal }),
      });
      const d = (await res.json().catch(() => ({}))) as { run?: AgentRunRecord; error?: string };
      if (res.ok && d.run) {
        setRuns((p) => [d.run!, ...p]);
        setMissionPrompt("");
      } else {
        setAgentNotice(d.error ?? "Agent orchestration requires Admin or Developer role.");
      }
    } catch {
      setAgentNotice("Orchestration request failed.");
    } finally {
      setDispatching(false);
    }
  };

  const createAgent = async (payload: { name: string; role: string; systemPrompt: string; model: string; permission: string }) => {
    setAgentNotice(null);
    const res = await fetch("/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = (await res.json().catch(() => ({}))) as { agent?: AgentRecord; error?: string };
    if (res.ok && d.agent) {
      setAgents((p) => [d.agent!, ...p]);
      setTab("orchestration");
    } else {
      setAgentNotice(d.error ?? "Only Admin or Developer roles can create agents.");
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRole.trim()) return;
    await createAgent({
      name: newName.trim(),
      role: newRole.trim(),
      systemPrompt: newPrompt.trim(),
      model: newModel,
      permission: newPerm,
    });
    setNewName("");
    setNewRole("");
    setNewPrompt("");
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVisionLoading(true);
    setVisionOutput(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch("/api/ai/vision", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mimeType: file.type || "image/png",
            base64Data: String(reader.result ?? ""),
            prompt: visionPrompt,
          }),
        });
        const d = (await res.json()) as { analysis?: string; error?: string };
        setVisionOutput(d.analysis ?? d.error ?? "Vision analysis failed.");
      } finally {
        setVisionLoading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVoiceLoading(true);
    setVoiceOutput(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch("/api/ai/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mimeType: file.type || "audio/mp3",
            base64Data: String(reader.result ?? ""),
          }),
        });
        const d = (await res.json()) as { transcript?: string; error?: string };
        setVoiceOutput(d.transcript ?? d.error ?? "Voice transcription failed.");
      } finally {
        setVoiceLoading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <DivisionBadge id="agents" size={22} boxSize="lg" className="mt-0.5" />
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              AgentOS — Multi-Agent Orchestration &amp; Multimodal Studio
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Build persistent Gemini agents, install marketplace blueprints, coordinate multi-agent runs, and process Vision &amp; Voice inputs.
            </p>
          </div>
        </div>
        <StatusBadge tone="info" label={`${agents.length} workspace agents`} />
      </div>

      <DivisionGuideBanner
        divisionId="agents"
        onSelectExample={(ex) => {
          setTab("orchestration");
          setMissionPrompt(ex.value);
        }}
        actionHint="Click Orchestrate Agents below"
      />

      <TabStrip
        ariaLabel="AgentOS views"
        value={tab}
        onChange={setTab}
        items={[
          { id: "orchestration", label: "Multi-Agent Orchestrator", count: runs.length },
          { id: "studio", label: "Agent Studio & Marketplace", count: agents.length },
          { id: "multimodal", label: "Vision & Voice Agents" },
        ]}
      />

      {agentNotice && (
        <div role="alert" className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3.5 py-2 text-xs text-[var(--status-danger)]">
          {agentNotice}
        </div>
      )}

      {tab === "orchestration" && (
        <div className="space-y-6">
          <Panel padded>
            <form onSubmit={runMission} className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
              <div className="flex-1">
                <label htmlFor="mission-input" className="block text-xs font-semibold text-ink mb-1">
                  Coordinate Multi-Agent Goal across Active Workspace Agents
                </label>
                <input
                  id="mission-input"
                  type="text"
                  value={missionPrompt}
                  onChange={(e) => setMissionPrompt(e.target.value)}
                  placeholder="e.g. Audit our latest architecture specs for security gaps and recommend deployment steps..."
                  className="glass-input h-11 w-full rounded-xl px-3.5 text-base sm:text-sm text-ink"
                />
              </div>
              <Button type="submit" variant="primary" size="md" loading={dispatching}>
                <Play size={14} weight="fill" aria-hidden="true" />
                <span>Orchestrate Agents</span>
              </Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title="Persisted Multi-Agent Runs"
              description="Step-by-step coordination output saved to PostgreSQL."
            />
            {runs.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No agent runs executed yet. Submit a mission above to coordinate your agents.
              </div>
            ) : (
              <div className="divide-y divide-line-subtle">
                {runs.map((run) => (
                  <div key={run.id} className="p-5 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">{run.goal}</span>
                      <div className="flex items-center gap-2">
                        <StatusBadge tone="verified" label={run.status} />
                        <span className="font-mono text-ink-muted">{run.durationMs}ms</span>
                      </div>
                    </div>
                    <p className="text-sm text-ink-secondary leading-relaxed">{run.outputSummary}</p>
                    <div className="space-y-1 pt-1 font-mono text-[11px] text-ink-muted">
                      {run.logs.map((l, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <CheckCircle size={13} className="text-[var(--status-verified)] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{l}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "studio" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Panel padded className="lg:col-span-6 space-y-4">
            <h2 className="text-base font-semibold text-ink">Create Custom Agent</h2>
            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-ink mb-1">Agent Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Security Reviewer"
                  className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div>
                <label className="block font-medium text-ink mb-1">Role</label>
                <input
                  type="text"
                  required
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder="Vulnerability & Auth Reviewer"
                  className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div>
                <label className="block font-medium text-ink mb-1">System Instructions</label>
                <textarea
                  rows={3}
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="Focus on tenant isolation and OWASP top 10..."
                  className="w-full rounded border border-line bg-canvas p-2.5 text-ink"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-ink mb-1">Gemini Model Tier</label>
                  <select
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    className="h-9 w-full rounded border border-line bg-canvas px-2 text-ink"
                  >
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast)</option>
                    <option value="gemini-3.5-flash">gemini-3.5-flash (Balanced)</option>
                    <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview (Pro)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-ink mb-1">Permission Boundary</label>
                  <select
                    value={newPerm}
                    onChange={(e) => setNewPerm(e.target.value)}
                    className="h-9 w-full rounded border border-line bg-canvas px-2 text-ink"
                  >
                    <option value="Read-Only">Read-Only</option>
                    <option value="Propose Actions">Propose Actions</option>
                    <option value="Scoped Execution">Scoped Execution</option>
                  </select>
                </div>
              </div>
              <Button type="submit" variant="primary" size="md">
                <Plus size={14} aria-hidden="true" />
                <span>Save Agent to Workspace</span>
              </Button>
            </form>
          </Panel>

          <div className="lg:col-span-6 space-y-5">
            <Panel>
              <PanelHeader title="Active Agents" description="Persisted in your workspace." />
              <div className="divide-y divide-line-subtle text-xs">
                {agents.length === 0 ? (
                  <div className="p-5 text-ink-muted">No custom agents added yet. Install one from Marketplace below.</div>
                ) : (
                  agents.map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 px-4 py-3">
                      <div>
                        <div className="font-semibold text-ink">{a.name}</div>
                        <div className="text-ink-muted">{a.role} · {a.model} · {a.permission}</div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          setAgentNotice(null);
                          const r = await fetch(`/api/agents?id=${encodeURIComponent(a.id)}`, { method: "DELETE" });
                          if (r.ok) {
                            setAgents((p) => p.filter((x) => x.id !== a.id));
                          } else {
                            const d = (await r.json().catch(() => ({}))) as { error?: string };
                            setAgentNotice(d.error ?? "Unable to delete agent.");
                          }
                        }}
                      >
                        <Trash size={13} aria-hidden="true" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </Panel>

            <Panel>
              <PanelHeader title="Agent Marketplace Templates" description="Install prebuilt agent roles in one click." />
              <div className="divide-y divide-line-subtle text-xs">
                {templates.map((tpl) => (
                  <div key={tpl.name} className="flex items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <div className="font-semibold text-ink">{tpl.name}</div>
                      <div className="text-ink-muted">{tpl.role} · {tpl.model}</div>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => createAgent(tpl)}>
                      <Sparkle size={13} aria-hidden="true" />
                      <span>Install</span>
                    </Button>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === "multimodal" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel padded className="space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sm text-ink">
              <Eye size={17} className="text-[var(--accent-text)]" aria-hidden="true" />
              <span>AI Vision Agent (gemini-3.5-flash)</span>
            </div>
            <input
              type="text"
              value={visionPrompt}
              onChange={(e) => setVisionPrompt(e.target.value)}
              className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
              placeholder="Instruction for image analysis..."
            />
            <label className="inline-flex h-9 items-center gap-2 rounded border border-line bg-surface px-3 font-medium text-ink hover:bg-hover cursor-pointer">
              <span>{visionLoading ? "Analyzing Image..." : "Upload Screenshot / Diagram"}</span>
              <input type="file" accept="image/*" onChange={handleImageFile} className="sr-only" />
            </label>
            {visionOutput && (
              <div className="rounded border border-line bg-subtle p-3.5 text-sm text-ink whitespace-pre-line">
                {visionOutput}
              </div>
            )}
          </Panel>

          <Panel padded className="space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sm text-ink">
              <Microphone size={17} className="text-[var(--accent-text)]" aria-hidden="true" />
              <span>AI Voice Transcriber (gemini-transcribe-1)</span>
            </div>
            <p className="text-ink-muted">Upload voice notes (.mp3, .wav, .m4a, .webm) to transcribe and extract action items.</p>
            <label className="inline-flex h-9 items-center gap-2 rounded border border-line bg-surface px-3 font-medium text-ink hover:bg-hover cursor-pointer">
              <span>{voiceLoading ? "Transcribing Audio..." : "Upload Audio Recording"}</span>
              <input type="file" accept="audio/*" onChange={handleAudioFile} className="sr-only" />
            </label>
            {voiceOutput && (
              <div className="rounded border border-line bg-subtle p-3.5 text-sm text-ink whitespace-pre-line">
                {voiceOutput}
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
