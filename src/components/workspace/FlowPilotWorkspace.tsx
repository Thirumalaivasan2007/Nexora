"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle,
  Play,
  Sparkle,
} from "@phosphor-icons/react";
import { DivisionBadge } from "@/components/ui/DivisionIcon";
import { WorkflowNodeItem, WorkflowPreset } from "@/lib/nexora-data";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/Primitives";
import { DivisionGuideBanner } from "./DivisionGuideBanner";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function FlowPilotWorkspace() {
  const [workflows, setWorkflows] = useState<WorkflowPreset[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("");
  const [nlPrompt, setNlPrompt] = useState("");
  const [runLogs, setRunLogs] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [templates, setTemplates] = useState<Array<{ name: string; schedule: string; nodes: WorkflowNodeItem[] }>>([]);
  const [approvals, setApprovals] = useState<Array<{ id: string; workflowName: string; requestedBy: string; status: string }>>([]);

  useEffect(() => {
    fetch("/api/workflows/templates", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { templates?: typeof templates } | null) => { if (d?.templates) setTemplates(d.templates); })
      .catch(() => {});

    fetch("/api/workflows/approvals", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { approvals?: typeof approvals } | null) => { if (d?.approvals) setApprovals(d.approvals); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/workflows", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            persisted?: boolean;
            workflows?: Array<{
              id: string;
              name: string;
              schedule: string;
              webhookPath: string;
              active: boolean;
              nodes: WorkflowNodeItem[];
            }>;
            runs?: Array<{ logs: string[] }>;
          } | null
        ) => {
          if (
            data?.persisted &&
            Array.isArray(data.workflows) &&
            data.workflows.length > 0
          ) {
            const loaded: WorkflowPreset[] = data.workflows.map((w) => ({
              id: w.id,
              name: w.name,
              schedule: w.schedule,
              webhookPath: w.webhookPath,
              active: w.active,
              successRate: "Synced",
              lastRun: "Saved",
              nodes: w.nodes,
            }));
            setWorkflows(loaded);
            setActiveId(loaded[0].id);
            if (loaded[0].nodes[0]) setSelectedNodeId(loaded[0].nodes[0].id);
          }
          if (data?.persisted && Array.isArray(data.runs) && data.runs.length > 0) {
            const savedLogs = data.runs.flatMap((r) => r.logs);
            if (savedLogs.length > 0) setRunLogs(savedLogs.slice(0, 12));
          }
        }
      )
      .catch(() => {});
  }, []);

  const activeWorkflow =
    workflows.find((w) => w.id === activeId) ?? workflows[0] ?? null;
  const selectedNode = activeWorkflow
    ? activeWorkflow.nodes.find((n) => n.id === selectedNodeId) ??
      activeWorkflow.nodes[0] ??
      null
    : null;

  const handleCompileNaturalLanguage = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const goal = nlPrompt.trim();
    if (goal.length < 4) {
      setNotice("Describe the automation goal or enter steps separated by '->'.");
      return;
    }

    let compiledNodes: WorkflowNodeItem[] = [];
    let compiledByAi = false;

    try {
      const aiRes = await fetch("/api/ai/workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: goal }),
      });
      if (aiRes.ok) {
        const aiData = (await aiRes.json()) as {
          aiPowered?: boolean;
          nodes?: WorkflowNodeItem[];
        };
        if (aiData.aiPowered && Array.isArray(aiData.nodes) && aiData.nodes.length >= 2) {
          compiledNodes = aiData.nodes;
          compiledByAi = true;
        }
      }
    } catch {
      // Fallback to deterministic parser below
    }

    if (compiledNodes.length === 0) {
      const segments = goal
        .split(/->|then|,/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (segments.length < 2) {
        setNotice("Enter a descriptive goal or at least 2 steps separated by '->'.");
        return;
      }

      compiledNodes = segments.map((label, index) => ({
        id: `nl-${Date.now()}-${index}`,
        label,
        kind:
          index === 0
            ? "Trigger"
            : label.toLowerCase().includes("verify") ||
              label.toLowerCase().includes("check")
            ? "Verify"
            : index === segments.length - 1
            ? "Action"
            : "Transform",
        division:
          label.toLowerCase().includes("verify")
            ? "VeriFlow"
            : label.toLowerCase().includes("extract") || label.toLowerCase().includes("scan")
            ? "ContextOS"
            : "FlowPilot",
        detail: `Compiled step: "${label}".`,
        retryPolicy: "2 retries · auto-recover",
      }));
    }

    const flowName = compiledByAi
      ? `${compiledNodes[0].label} -> ${compiledNodes[compiledNodes.length - 1].label}`
      : `${compiledNodes[0].label} -> ${compiledNodes[compiledNodes.length - 1].label}`;
    const webhookPath = `/hooks/v1/workflow/${workflows.length + 1}`;
    let savedId = `flow-${Date.now()}`;
    let persistedToDb = false;

    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: flowName,
          schedule: "On-demand / Webhook",
          webhookPath,
          nodes: compiledNodes,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        persisted?: boolean;
        workflow?: { id: string };
      };
      if (res.status === 401 || res.status === 403) {
        setNotice(data.error || "Only Admin or Developer roles can create workflows.");
        return;
      }
      if (res.ok && data.workflow?.id) {
        savedId = data.workflow.id;
        persistedToDb = true;
      }
    } catch {
      // Session workflow fallback if DB is unconfigured
    }

    const created: WorkflowPreset = {
      id: savedId,
      name: flowName,
      schedule: "On-demand / Webhook",
      webhookPath,
      active: true,
      successRate: persistedToDb ? (compiledByAi ? "Gemini AI" : "Synced") : "Session",
      lastRun: "Not run yet",
      nodes: compiledNodes,
    };

    setWorkflows((prev) => [created, ...prev]);
    setActiveId(created.id);
    setSelectedNodeId(compiledNodes[0].id);
    setNlPrompt("");
    setNotice(
      persistedToDb
        ? `Workflow "${flowName}" saved to your workspace.`
        : `Workflow "${flowName}" compiled in current session.`
    );
  };

  const executePipeline = async () => {
    if (!activeWorkflow) return;
    setNotice(null);

    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "run",
          workflowId: UUID_REGEX.test(activeWorkflow.id)
            ? activeWorkflow.id
            : undefined,
          workflowName: activeWorkflow.name,
          nodes: activeWorkflow.nodes,
        }),
      });
      const data = (await res.json()) as { error?: string; logs?: string[] };
      if (!res.ok && res.status !== 503) {
        const blockedMsg = `[${new Date().toTimeString().slice(0, 8)}] Blocked: ${
          data.error || "Only Admin or Developer roles can run workflows."
        }`;
        setRunLogs((prev) => [blockedMsg, ...prev].slice(0, 12));
        setNotice(data.error || "Permission denied.");
        return;
      }
      if (Array.isArray(data.logs) && data.logs.length > 0) {
        setRunLogs((prev) =>
          [...data.logs!.slice().reverse(), ...prev].slice(0, 12)
        );
      } else {
        const stamp = new Date().toTimeString().slice(0, 8);
        setRunLogs((prev) =>
          [
            `[${stamp}] Executed "${activeWorkflow.name}" in session mode (${activeWorkflow.nodes.length} steps).`,
            ...prev,
          ].slice(0, 12)
        );
      }
      setWorkflows((prev) =>
        prev.map((w) =>
          w.id === activeWorkflow.id ? { ...w, lastRun: "Just now" } : w
        )
      );
    } catch {
      setNotice("Workflow execution request failed.");
    }
  };

  const toggleActive = () => {
    if (!activeWorkflow) return;
    setWorkflows((prev) =>
      prev.map((w) =>
        w.id === activeWorkflow.id ? { ...w, active: !w.active } : w
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <DivisionBadge id="workflows" size={22} boxSize="lg" className="mt-0.5" />
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              FlowPilot — Workflow &amp; Automation
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Natural-language workflow creation, visual node execution, and persistent execution logs for your workspace.
            </p>
          </div>
        </div>

        {activeWorkflow && (
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={toggleActive}>
              {activeWorkflow.active ? "Pause Schedule" : "Enable Schedule"}
            </Button>
            <Button variant="primary" size="sm" onClick={executePipeline}>
              <Play size={14} weight="fill" aria-hidden="true" />
              <span>Execute Pipeline</span>
            </Button>
          </div>
        )}
      </div>

      <DivisionGuideBanner
        divisionId="workflows"
        onSelectExample={(ex) => setNlPrompt(ex.value)}
        actionHint="Click Build Visual Flow below"
      />

      <Panel padded>
        <form
          onSubmit={handleCompileNaturalLanguage}
          className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="nl-workflow"
              className="block text-xs font-semibold text-ink mb-1"
            >
              Create Workflow from Natural Language (Gemini AI or &ldquo;-&gt;&rdquo; steps)
            </label>
            <input
              id="nl-workflow"
              type="text"
              value={nlPrompt}
              onChange={(e) => setNlPrompt(e.target.value)}
              placeholder="e.g. Scan uploaded architecture docs for secrets, verify claims, and publish audit summary"
              className="h-10 w-full rounded-md border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <Button type="submit" variant="primary" size="md">
            <Sparkle size={15} aria-hidden="true" />
            <span>Build Visual Flow</span>
          </Button>
        </form>
        {notice && <p className="mt-2.5 text-xs text-ink-muted">{notice}</p>}
      </Panel>

      {workflows.length === 0 ? (
        <Panel padded className="text-center text-xs text-ink-muted py-10">
          No workflows created or persisted yet. Enter workflow steps above (for example:{" "}
          <code className="font-mono text-ink">Scan Source -&gt; Check Security -&gt; Save Report</code>) to compile your first real pipeline.
        </Panel>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <Panel className="lg:col-span-4 min-w-0">
            <PanelHeader
              title="Active Pipelines"
              description="Select a workflow to inspect nodes and run."
            />
            <div className="divide-y divide-line-subtle">
              {workflows.map((wf) => {
                const selected = wf.id === activeWorkflow?.id;
                return (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => {
                      setActiveId(wf.id);
                      if (wf.nodes[0]) setSelectedNodeId(wf.nodes[0].id);
                    }}
                    className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                      selected ? "bg-brand-soft" : "hover:bg-hover"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        tone={wf.active ? "verified" : "neutral"}
                        label={wf.active ? "Active" : "Paused"}
                      />
                      <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {wf.successRate} · {wf.lastRun}
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-semibold text-ink">
                      {wf.name}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-ink-muted">
                      {wf.schedule}
                    </div>
                  </button>
                );
              })}
            </div>
          </Panel>

          <div className="lg:col-span-8 min-w-0 space-y-6">
            {activeWorkflow && (
              <Panel>
                <PanelHeader
                  title={activeWorkflow.name}
                  description={`Webhook: ${activeWorkflow.webhookPath} · Schedule: ${activeWorkflow.schedule}`}
                />
                <div className="p-5">
                  <div className="grid gap-2.5 sm:grid-cols-2 xl:flex xl:flex-nowrap xl:items-center xl:overflow-x-auto xl:pb-1">
                    {activeWorkflow.nodes.map((node, idx) => {
                      const selected = node.id === selectedNode?.id;
                      return (
                        <React.Fragment key={node.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(node.id)}
                            className={`min-w-[140px] xl:flex-1 rounded-md border p-3 text-left transition-colors cursor-pointer ${
                              selected
                                ? "border-[var(--accent-primary)] bg-brand-soft"
                                : "border-line bg-canvas hover:bg-hover"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-ink-muted">
                              <span>
                                {String(idx + 1).padStart(2, "0")} · {node.kind}
                              </span>
                              <span>{node.division}</span>
                            </div>
                            <div className="mt-1 text-xs font-semibold text-ink">
                              {node.label}
                            </div>
                          </button>
                          {idx < activeWorkflow.nodes.length - 1 && (
                            <ArrowRight
                              size={15}
                              className="hidden xl:block text-ink-muted shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  {selectedNode && (
                    <div className="mt-5 rounded-md border border-line bg-subtle p-4 grid gap-3 sm:grid-cols-3 text-xs">
                      <div>
                        <div className="text-ink-muted">Selected Step</div>
                        <div className="mt-0.5 font-semibold text-ink">
                          {selectedNode.label}
                        </div>
                      </div>
                      <div>
                        <div className="text-ink-muted">Connected Division</div>
                        <div className="mt-0.5 font-mono text-ink">
                          {selectedNode.division}
                        </div>
                      </div>
                      <div>
                        <div className="text-ink-muted">Failure Recovery Policy</div>
                        <div className="mt-0.5 font-mono text-ink">
                          {selectedNode.retryPolicy}
                        </div>
                      </div>
                      <div className="sm:col-span-3 border-t border-line-subtle pt-2.5 text-ink-secondary">
                        {selectedNode.detail}
                      </div>
                    </div>
                  )}
                </div>
              </Panel>
            )}

            <Panel>
              <PanelHeader
                title="Execution Logs"
                description="Real step outputs recorded when running pipelines."
              />
              <div className="p-4 space-y-2 font-mono text-xs">
                {runLogs.length === 0 ? (
                  <div className="text-ink-muted py-3 text-center">
                    No execution runs recorded yet. Click Execute Pipeline above.
                  </div>
                ) : (
                  runLogs.map((line, idx) => (
                    <div
                      key={`${line}-${idx}`}
                      className="flex items-start gap-2 rounded border border-line-subtle bg-subtle px-3 py-2 text-ink-secondary"
                    >
                      <CheckCircle
                        size={14}
                        className="text-[var(--status-verified)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* Templates & Human Approvals Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Workflow Templates" description="Launch common governance or data automation pipelines in one click." />
          <div className="divide-y divide-line-subtle text-xs">
            {templates.map((t) => (
              <div key={t.name} className="flex items-center justify-between gap-2 px-4 py-3">
                <div>
                  <div className="font-semibold text-ink">{t.name}</div>
                  <div className="font-mono text-[11px] text-ink-muted">{t.schedule} · {t.nodes.length} steps</div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    const res = await fetch("/api/workflows", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "create",
                        name: t.name,
                        schedule: t.schedule,
                        webhookPath: `/hooks/v1/tpl/${Date.now()}`,
                        nodes: t.nodes,
                      }),
                    });
                    const d = (await res.json()) as { workflow?: { id: string } };
                    if (res.ok && d.workflow?.id) {
                      const added: WorkflowPreset = {
                        id: d.workflow.id,
                        name: t.name,
                        schedule: t.schedule,
                        webhookPath: `/hooks/v1/tpl/${Date.now()}`,
                        active: true,
                        successRate: "Template",
                        lastRun: "Not run yet",
                        nodes: t.nodes,
                      };
                      setWorkflows((p) => [added, ...p]);
                      setActiveId(added.id);
                    }
                  }}
                >
                  Use Template
                </Button>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Human Approval Queue"
            description="Require Workspace Admin sign-off before sensitive pipelines run."
            actions={
              activeWorkflow && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    setNotice(null);
                    const r = await fetch("/api/workflows/approvals", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ workflowName: activeWorkflow.name, note: "Requested execution approval" }),
                    });
                    const d = (await r.json().catch(() => ({}))) as { approval?: (typeof approvals)[0]; error?: string };
                    if (r.ok && d.approval) {
                      setApprovals((p) => [d.approval!, ...p]);
                    } else {
                      setNotice(d.error ?? "Unable to request approval.");
                    }
                  }}
                >
                  Request Approval
                </Button>
              )
            }
          />
          <div className="divide-y divide-line-subtle text-xs">
            {approvals.length === 0 ? (
              <div className="p-5 text-ink-muted">No pending or completed workflow approvals.</div>
            ) : (
              approvals.map((app) => (
                <div key={app.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <div className="font-semibold text-ink">{app.workflowName}</div>
                    <div className="text-ink-muted">Requested by {app.requestedBy}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      tone={app.status === "approved" ? "verified" : app.status === "rejected" ? "danger" : "warning"}
                      label={app.status.toUpperCase()}
                    />
                    {app.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            setNotice(null);
                            const r = await fetch("/api/workflows/approvals", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: app.id, decision: "approved" }),
                            });
                            if (r.ok) {
                              setApprovals((p) => p.map((x) => (x.id === app.id ? { ...x, status: "approved" } : x)));
                            } else {
                              const d = (await r.json().catch(() => ({}))) as { error?: string };
                              setNotice(d.error ?? "Approval requires Admin or Developer role.");
                            }
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            setNotice(null);
                            const r = await fetch("/api/workflows/approvals", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: app.id, decision: "rejected" }),
                            });
                            if (r.ok) {
                              setApprovals((p) => p.map((x) => (x.id === app.id ? { ...x, status: "rejected" } : x)));
                            } else {
                              const d = (await r.json().catch(() => ({}))) as { error?: string };
                              setNotice(d.error ?? "Rejection requires Admin or Developer role.");
                            }
                          }}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
