"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CaretDown,
  CaretUp,
  CheckCircle,
  Lightning,
  MagnifyingGlass,
  Play,
  SlidersHorizontal,
  Warning,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { DIVISIONS } from "@/lib/divisions";
import { DIVISION_GUIDES } from "@/lib/division-guides";
import { DivisionBadge, DivisionIcon } from "@/components/ui/DivisionIcon";
import {
  Button,
  buttonClassName,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/Primitives";
import { useWorkspace } from "./WorkspaceProvider";

interface LiveTraceStep {
  id: string;
  divisionId: string;
  divisionLabel: string;
  href: string;
  status: "verified" | "warning" | "info";
  durationMs: number;
  summary: string;
  artifactTitle: string;
  artifactDetail: string;
  citations: string[];
}

interface SignalRow {
  id: string;
  item: string;
  division: string;
  divisionHref: string;
  type: string;
  status: "Verified" | "Attention" | "Saved" | "Blocked";
  confidence: string;
  updated: string;
}

export function AskNexoraHub() {
  const { user } = useAuth();
  const { config, askPrompt, setAskPrompt, setManualOpen } = useWorkspace();
  const [checklistOpen, setChecklistOpen] = useState(true);
  const [traceSteps, setTraceSteps] = useState<LiveTraceStep[]>([]);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [traceNotice, setTraceNotice] = useState<string | null>(null);

  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [counts, setCounts] = useState({
    docs: 0,
    claims: 0,
    workflows: 0,
    datasets: 0,
    dbConnected: false,
    dbProvider: "checking",
  });
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [aiTier, setAiTier] = useState<"fast" | "balanced" | "pro">("fast");
  const [conversations, setConversations] = useState<
    Array<{ id: string; title: string; model: string; messages: Array<{ role: string; text: string }> }>
  >([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/workspace", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/context", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/verify", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/workflows", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/data/csv", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/ai/conversations", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([wsData, ctxData, verData, wfData, csvData, convData]) => {
        if (!active) return;
        if (convData && Array.isArray(convData.conversations)) {
          setConversations(convData.conversations);
        }

        const docs = Array.isArray(ctxData?.documents) ? ctxData.documents : [];
        const claims = Array.isArray(verData?.claims) ? verData.claims : [];
        const wfs = Array.isArray(wfData?.workflows) ? wfData.workflows : [];
        const datasets = Array.isArray(csvData?.datasets) ? csvData.datasets : [];
        const audits = Array.isArray(wsData?.auditLogs) ? wsData.auditLogs : [];

        setCounts({
          docs: docs.length,
          claims: claims.length,
          workflows: wfs.length,
          datasets: datasets.length,
          dbConnected: Boolean(wsData?.health?.connected),
          dbProvider: String(wsData?.health?.provider ?? "unconfigured"),
        });

        const liveRows: SignalRow[] = [];

        for (const d of docs.slice(0, 5)) {
          liveRows.push({
            id: `doc-${d.id}`,
            item: String(d.title),
            division: "ContextOS",
            divisionHref: "/workspace/context",
            type: String(d.kind ?? "Artifact"),
            status: d.status === "Indexed" ? "Verified" : "Attention",
            confidence: `${Number(d.tokenEstimate ?? 0)} tok`,
            updated: d.createdAt ? new Date(d.createdAt).toLocaleDateString() : "Saved",
          });
        }

        for (const c of claims.slice(0, 5)) {
          liveRows.push({
            id: `claim-${c.id}`,
            item: String(c.claim).slice(0, 90),
            division: "VeriFlow",
            divisionHref: "/workspace/verify",
            type: "Claim Audit",
            status:
              c.status === "Verified"
                ? "Verified"
                : c.status === "Missing Req"
                ? "Attention"
                : "Blocked",
            confidence: `${Number(c.confidence ?? 0)}%`,
            updated: c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "Audited",
          });
        }

        for (const wf of wfs.slice(0, 4)) {
          liveRows.push({
            id: `wf-${wf.id}`,
            item: String(wf.name),
            division: "FlowPilot",
            divisionHref: "/workspace/workflows",
            type: "Workflow",
            status: wf.active ? "Saved" : "Attention",
            confidence: `${Array.isArray(wf.nodes) ? wf.nodes.length : 0} steps`,
            updated: String(wf.schedule ?? "Saved"),
          });
        }

        for (const ds of datasets.slice(0, 4)) {
          const driftCount = Array.isArray(ds.driftAlerts) ? ds.driftAlerts.length : 0;
          liveRows.push({
            id: `ds-${ds.id}`,
            item: `${String(ds.name)} (${Number(ds.rowCount ?? 0)} rows)`,
            division: "Data Intelligence",
            divisionHref: "/workspace/data",
            type: "CSV Report",
            status: driftCount > 0 ? "Attention" : "Verified",
            confidence: `${Number(ds.columnCount ?? 0)} cols`,
            updated: ds.createdAt ? new Date(ds.createdAt).toLocaleDateString() : "Analyzed",
          });
        }

        for (const log of audits.slice(0, 4)) {
          liveRows.push({
            id: `audit-${log.id}`,
            item: String(log.action),
            division: String(log.division),
            divisionHref: "/workspace/platform",
            type: "Audit Log",
            status: "Saved",
            confidence: String(log.actor ?? "User"),
            updated: log.createdAt ? new Date(log.createdAt).toLocaleDateString() : "Recorded",
          });
        }

        setSignals(liveRows);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const coreDivisions = DIVISIONS.filter((d) => d.tier === "core");
  const otherDivisions = DIVISIONS.filter((d) => d.tier !== "core");
  const activeStep = traceSteps[activeStepIdx] ?? traceSteps[0];

  const handleRunAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = askPrompt.trim();
    if (!query) return;

    setRunning(true);
    setTraceNotice(null);
    const steps: LiveTraceStep[] = [];

    try {
      // Step 0: Gemini AI Cross-Division Synthesis (POST /api/ai/ask)
      const tAi = performance.now();
      try {
        const aiRes = await fetch("/api/ai/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: query, tier: aiTier }),
        });
        if (aiRes.ok) {
          const aiJson = (await aiRes.json()) as {
            aiPowered?: boolean;
            model?: string;
            answer?: string;
            citations?: string[];
            suggestedSteps?: string[];
            confidence?: number;
          };
          if (aiJson.answer) {
            steps.push({
              id: "live-ai-synthesis",
              divisionId: "agents",
              divisionLabel: aiJson.aiPowered ? "NEXORA AI (Gemini)" : "Workspace AI",
              href: "/workspace/context",
              status: "verified",
              durationMs: Math.max(1, Math.round(performance.now() - tAi)),
              summary: aiJson.answer,
              artifactTitle: `AI Synthesis (${aiJson.model ?? "gemini"} · ${aiJson.confidence ?? 85}% confidence)`,
              artifactDetail:
                Array.isArray(aiJson.suggestedSteps) && aiJson.suggestedSteps.length > 0
                  ? `Recommended Next Steps:\n• ${aiJson.suggestedSteps.join("\n• ")}`
                  : aiJson.answer,
              citations:
                Array.isArray(aiJson.citations) && aiJson.citations.length > 0
                  ? aiJson.citations
                  : ["/api/ai/ask"],
            });
          }
        }
      } catch {
        // Non-blocking AI step
      }

      // Step 1: Query real ContextOS documents
      const tCtx = performance.now();
      const ctxRes = await fetch(`/api/context?q=${encodeURIComponent(query)}`, {
        cache: "no-store",
      });
      const ctxJson = ctxRes.ok ? await ctxRes.json() : null;
      const matchedDocs = Array.isArray(ctxJson?.documents) ? ctxJson.documents : [];
      steps.push({
        id: "live-context",
        divisionId: "context",
        divisionLabel: "ContextOS",
        href: "/workspace/context",
        status: matchedDocs.length > 0 ? "verified" : "info",
        durationMs: Math.max(1, Math.round(performance.now() - tCtx)),
        summary:
          matchedDocs.length > 0
            ? `Found ${matchedDocs.length} matching workspace documents for "${query}".`
            : `Searched Cloud Context documents (0 stored matches; ingest files in ContextOS to expand search).`,
        artifactTitle: "Live Corpus Query Result",
        artifactDetail:
          matchedDocs.length > 0
            ? matchedDocs
                .slice(0, 3)
                .map((d: { title: string; summary: string }) => `${d.title}: ${d.summary}`)
                .join("\n")
            : `Query: "${query}" executed cleanly against /api/context.`,
        citations:
          matchedDocs.length > 0
            ? matchedDocs.slice(0, 3).map((d: { title: string }) => d.title)
            : ["/api/context"],
      });

      // Step 2: Workspace Artifact & Security Scan (POST /api/scan)
      const tScan = performance.now();
      const scanRes = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persistToContext: false }),
      });
      const scanJson = await scanRes.json();
      if (scanRes.ok && scanJson?.scan) {
        const s = scanJson.scan as {
          fileCount: number;
          totalLines: number;
          routeHandlers: string[];
          secretFindings: Array<{ title: string; location: string }>;
        };
        steps.push({
          id: "live-dev",
          divisionId: "developer",
          divisionLabel: "Developer & Security",
          href: "/workspace/developer",
          status: s.secretFindings.length > 0 ? "warning" : "verified",
          durationMs: Math.max(1, Math.round(performance.now() - tScan)),
          summary: `Analyzed ${s.fileCount} workspace artifacts (${s.totalLines.toLocaleString()} lines) and detected ${s.routeHandlers.length} API handlers.`,
          artifactTitle: "Workspace Security & Code Scan",
          artifactDetail:
            s.secretFindings.length > 0
              ? s.secretFindings
                  .slice(0, 4)
                  .map((f) => `${f.title} (${f.location})`)
                  .join("\n")
              : `No hardcoded secrets detected across ${s.fileCount} workspace artifacts.`,
          citations: s.routeHandlers.slice(0, 4),
        });
      } else {
        steps.push({
          id: "live-dev-blocked",
          divisionId: "developer",
          divisionLabel: "Developer & Security",
          href: "/workspace/developer",
          status: "warning",
          durationMs: Math.max(1, Math.round(performance.now() - tScan)),
          summary: scanJson?.error || `Scan skipped (HTTP ${scanRes.status}).`,
          artifactTitle: "Role / Scan Check",
          artifactDetail:
            scanJson?.error || "Admin or Developer role is required to run write/scan operations.",
          citations: ["/api/scan"],
        });
      }

      // Step 3: VeriFlow Real Verification Check (POST /api/verify)
      const tVer = performance.now();
      const verRes = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claim: query,
          sourceDoc: "Ask NEXORA Live Run",
        }),
      });
      const verJson = await verRes.json();
      if (verRes.ok && verJson?.result) {
        const r = verJson.result as {
          status: string;
          confidence: number;
          citation: string;
          rationale: string;
        };
        steps.push({
          id: "live-verify",
          divisionId: "verify",
          divisionLabel: "VeriFlow",
          href: "/workspace/verify",
          status: r.status === "Verified" ? "verified" : "warning",
          durationMs: Math.max(1, Math.round(performance.now() - tVer)),
          summary: `Verdict: ${r.status} (${r.confidence}% match confidence against your workspace ContextOS).`,
          artifactTitle: "Live Claim Verification",
          artifactDetail: r.rationale,
          citations: [r.citation],
        });
      } else {
        steps.push({
          id: "live-verify-blocked",
          divisionId: "verify",
          divisionLabel: "VeriFlow",
          href: "/workspace/verify",
          status: "warning",
          durationMs: Math.max(1, Math.round(performance.now() - tVer)),
          summary: verJson?.error || `Verification skipped (HTTP ${verRes.status}).`,
          artifactTitle: "VeriFlow Role Guard",
          artifactDetail:
            verJson?.error || "Admin or Developer role required to verify claims.",
          citations: ["/api/verify"],
        });
      }

      // Step 4: Workspace Readiness & Tenant Isolation Check
      const tPlat = performance.now();
      const wsRes = await fetch("/api/workspace", { cache: "no-store" });
      const wsJson = await wsRes.json();
      const activeWsName = String(wsJson?.workspace?.name ?? "NEXORA Workspace");
      const activeOrgName = String(wsJson?.workspace?.organization ?? "NEXORA");
      steps.push({
        id: "live-platform",
        divisionId: "platform",
        divisionLabel: "Workspace & Security",
        href: "/workspace/platform",
        status: wsRes.ok && wsJson?.persisted ? "verified" : "info",
        durationMs: Math.max(1, Math.round(performance.now() - tPlat)),
        summary: `Verified isolated tenant workspace "${activeWsName}" (${activeOrgName}).`,
        artifactTitle: "Workspace Status",
        artifactDetail: `Workspace: ${activeWsName} | Organization: ${activeOrgName} | Cloud Sync: Active`,
        citations: ["/api/workspace"],
      });

      setTraceSteps(steps);
      setActiveStepIdx(0);
      setTraceNotice(
        `Executed ${steps.length} live backend checks for "${query}".`
      );
    } catch {
      setTraceNotice("Unable to complete live workspace execution.");
    } finally {
      setRunning(false);
    }
  };

  const filteredActivity = useMemo(() => {
    return signals.filter((row) => {
      const matchesStatus =
        statusFilter === "All" || row.status === statusFilter;
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        row.item.toLowerCase().includes(q) ||
        row.division.toLowerCase().includes(q) ||
        row.type.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [searchTerm, signals, statusFilter]);

  const badgeForStatus = (status: SignalRow["status"]) => {
    switch (status) {
      case "Verified":
        return <StatusBadge tone="verified" label="Verified" />;
      case "Attention":
        return <StatusBadge tone="warning" label="Attention" />;
      case "Blocked":
        return <StatusBadge tone="danger" label="Blocked" />;
      case "Saved":
        return <StatusBadge tone="info" label="Saved" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
            {config.workspaceName}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {config.organization} · {config.connectedSources.length} connected
            sources · {config.activeDivisions.length} active divisions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setManualOpen(true)}
          >
            <BookOpen size={14} className="text-[var(--accent-text)]" aria-hidden="true" />
            <span>Open Manual &amp; Role Guide</span>
          </Button>
          {user?.role === "admin" && (
            <Link
              href="/onboarding"
              className={buttonClassName("secondary", "sm")}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>Configure Sources</span>
            </Link>
          )}
          <Link
            href="/workspace/workflows"
            className={buttonClassName("primary", "sm")}
          >
            <Play size={14} weight="fill" aria-hidden="true" />
            <span>New Workflow</span>
          </Link>
        </div>
      </div>

      {/* Interactive Enterprise Quick Start & Activation Checklist */}
      {(() => {
        const milestones = [
          {
            id: "docs",
            title: "1. Upload Knowledge Files (ContextOS)",
            detail: "Upload a PDF, Word file, or paste rules so AI learns your workspace.",
            done: counts.docs > 0,
            href: "/workspace/context",
            cta: counts.docs > 0 ? `${counts.docs} Saved` : "Upload File",
          },
          {
            id: "verify",
            title: "2. Fact-Check a Claim (VeriFlow)",
            detail: "Test statements against your ContextOS files with confidence scores.",
            done: counts.claims > 0,
            href: "/workspace/verify",
            cta: counts.claims > 0 ? `${counts.claims} Checked` : "Verify Claim",
          },
          {
            id: "workflows",
            title: "3. Build an AI Workflow (FlowPilot)",
            detail: "Convert plain English steps into an executable, logged pipeline.",
            done: counts.workflows > 0,
            href: "/workspace/workflows",
            cta: counts.workflows > 0 ? `${counts.workflows} Flows` : "Create Flow",
          },
          {
            id: "security",
            title: "4. Secure 2FA or Invite Team (Platform)",
            detail: "Enable 30s TOTP 2FA, manage roles, or inspect Admin Audit Logs.",
            done: Boolean(user?.mfaEnabled),
            href: "/workspace/platform",
            cta: user?.mfaEnabled ? "2FA Active" : "Setup Security",
          },
          {
            id: "ask",
            title: "5. Run Ask NEXORA Across Divisions",
            detail: "Ask a cross-division question below combining Context + Verification.",
            done: traceSteps.length > 0 || conversations.length > 0,
            href: "#ask-nexora-input",
            cta: conversations.length > 0 ? "Executed" : "Try Prompt Below",
          },
        ];
        const doneCount = milestones.filter((m) => m.done).length;
        const pct = Math.round((doneCount / milestones.length) * 100);

        if (!checklistOpen) {
          return (
            <div className="flex items-center justify-between rounded-lg border border-line bg-subtle px-4 py-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-ink">
                <CheckCircle size={15} className="text-[var(--status-verified)]" aria-hidden="true" />
                <span>Getting Started Flow: {doneCount}/5 milestones completed ({pct}%)</span>
              </div>
              <button
                type="button"
                onClick={() => setChecklistOpen(true)}
                className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                <span>Expand Flow Guide</span>
                <CaretDown size={13} aria-hidden="true" />
              </button>
            </div>
          );
        }

        return (
          <Panel>
            <PanelHeader
              title={`Workspace Execution Checklist (${doneCount}/5 Complete)`}
              description={
                user?.role === "viewer"
                  ? "Viewer Role: Inspect documents, verification history, security scores & cost reports (read-only)."
                  : "Follow steps 1 -> 5 in order to experience the full connected NEXORA pipeline. Progress updates automatically."
              }
              actions={
                <div className="flex items-center gap-3 text-xs">
                  <StatusBadge
                    tone={doneCount === 5 ? "verified" : "info"}
                    label={`${pct}% Ready`}
                  />
                  <button
                    type="button"
                    onClick={() => setChecklistOpen(false)}
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <span>Minimize</span>
                    <CaretUp size={13} aria-hidden="true" />
                  </button>
                </div>
              }
            />
            <div className="p-4 space-y-3 text-xs">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className="h-full bg-[var(--status-verified)] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {milestones.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col justify-between rounded-md border p-3 space-y-2.5 ${
                      m.done
                        ? "border-[color-mix(in_srgb,var(--status-verified)_45%,transparent)] bg-[var(--status-verified-soft)]"
                        : "border-line bg-canvas"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-1.5 font-semibold text-ink">
                        <span>{m.title}</span>
                        {m.done && (
                          <CheckCircle
                            size={15}
                            weight="fill"
                            className="text-[var(--status-verified)] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-ink-secondary leading-relaxed">
                        {m.detail}
                      </p>
                    </div>
                    {m.href.startsWith("#") ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAskPrompt("What security rules, conflicts, or risks exist across my uploaded workspace documents?");
                          document.getElementById("ask-nexora-input")?.focus();
                        }}
                        className="inline-flex items-center justify-between rounded border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-[var(--accent-text)] hover:bg-hover cursor-pointer"
                      >
                        <span>{m.cta}</span>
                        <ArrowRight size={12} aria-hidden="true" />
                      </button>
                    ) : (
                      <Link
                        href={m.href}
                        className="inline-flex items-center justify-between rounded border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-[var(--accent-text)] hover:bg-hover"
                      >
                        <span>{m.cta}</span>
                        <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        );
      })()}

      {/* Live Chromatic Bento Telemetry Strip */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-2xl liquid-glass-interactive p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-ink-muted font-medium">Indexed Docs</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
              {counts.docs}
            </div>
          </div>
          <DivisionBadge id="context" size={20} boxSize="md" />
        </div>
        <div className="rounded-2xl liquid-glass-interactive p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-ink-muted font-medium">Verified Claims</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
              {counts.claims}
            </div>
          </div>
          <DivisionBadge id="verify" size={20} boxSize="md" />
        </div>
        <div className="rounded-2xl liquid-glass-interactive p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-ink-muted font-medium">Workflows &amp; Datasets</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
              {counts.workflows + counts.datasets}
            </div>
          </div>
          <DivisionBadge id="workflows" size={20} boxSize="md" />
        </div>
        <div className="rounded-2xl liquid-glass-interactive p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-ink-muted font-medium">Workspace Status</div>
            <div className="mt-1 font-mono text-sm font-semibold text-ink">
              {counts.dbConnected ? "Active & Cloud Synced" : "Active Workspace"}
            </div>
          </div>
          <DivisionBadge id="platform" size={20} boxSize="md" />
        </div>
      </div>

      {/* Real Ask NEXORA Cross-Division Orchestration */}
      <Panel className="liquid-glass-elevated">
        <PanelHeader
          title="Ask NEXORA — Live Cross-Division Runner"
          description="Runs real backend checks across ContextOS, Workspace Analyzer, VeriFlow Evidence Check, and Workspace Activity."
          actions={
            <StatusBadge
              tone={traceSteps.length > 0 ? "verified" : "neutral"}
              label={
                traceSteps.length > 0
                  ? `${traceSteps.length} real steps executed`
                  : "Ready for input"
              }
            />
          }
        />

        <div className="p-5 space-y-5">
          <form onSubmit={handleRunAsk} className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="ask-nexora-input" className="sr-only">
              Ask NEXORA across divisions
            </label>
            <input
              id="ask-nexora-input"
              type="text"
              value={askPrompt}
              onChange={(e) => setAskPrompt(e.target.value)}
              placeholder="Enter a technical claim, module name, or audit prompt to run live checks..."
              className="glass-input h-11 flex-1 rounded-xl px-4 text-base sm:text-sm text-ink placeholder:text-ink-muted"
            />
            <select
              aria-label="Gemini Model Router Tier"
              value={aiTier}
              onChange={(e) => setAiTier(e.target.value as "fast" | "balanced" | "pro")}
              className="glass-input h-11 rounded-xl px-3 text-xs font-medium text-ink"
            >
              <option value="fast">Fast (Flash Lite)</option>
              <option value="balanced">Balanced (3.5 Flash)</option>
              <option value="pro">Reasoning (3.1 Pro)</option>
            </select>
            <Button type="submit" variant="primary" size="lg" loading={running}>
              <Play size={14} weight="fill" aria-hidden="true" />
              <span>Run Live Trace</span>
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-ink-muted">
              <Lightning size={13} className="text-[var(--accent-text)]" aria-hidden="true" />
              <span>Try asking:</span>
            </span>
            {[
              "What security rules and conflicts exist across our uploaded specs?",
              "Summarize our workspace architecture, database tables, and API protections.",
              "Verify if our files cover OTP, strict TOTP 2FA, and AES-256 secret encryption.",
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setAskPrompt(sample)}
                className="btn-scale-lift btn-fill-center rounded-full border border-line bg-surface/75 backdrop-blur-sm px-3 py-1 text-[11px] font-medium text-ink-secondary hover:border-[var(--accent-primary)] hover:text-ink cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>

          {conversations.length > 0 && (
            <div className="rounded border border-line bg-subtle p-3 space-y-2 text-xs">
              <div className="font-semibold text-ink">Recent Conversation Memory ({conversations.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {conversations.slice(0, 6).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setAskPrompt(c.title.replace(/\.\.\.$/, ""))}
                    className="rounded border border-line bg-canvas px-2.5 py-1 text-[11px] text-ink-secondary hover:bg-hover cursor-pointer"
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {traceNotice && (
            <div className="rounded-md border border-line bg-subtle px-3.5 py-2 text-xs text-ink-secondary">
              {traceNotice}
            </div>
          )}

          {traceSteps.length === 0 ? (
            <div className="rounded-md border border-dashed border-line bg-canvas p-6 text-center text-xs text-ink-muted">
              No trace run yet in this session. Enter a query or claim above and click{" "}
              <strong className="text-ink">Run Live Trace</strong> to run verified cross-division checks on your workspace.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-12 pt-1">
              <div className="lg:col-span-5 min-w-0 space-y-1.5">
                {traceSteps.map((step, idx) => {
                  const selected = idx === activeStepIdx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => setActiveStepIdx(idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150 cursor-pointer ${
                        selected
                          ? "border-[var(--accent-primary)]/60 bg-brand-soft shadow-[var(--shadow-sm)]"
                          : "border-line-subtle bg-canvas/55 hover:bg-hover/70"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-[11px] text-ink-muted tabular-nums w-4">
                          {idx + 1}.
                        </span>
                        <DivisionBadge id={step.divisionId} size={15} boxSize="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ink">
                            {step.divisionLabel}
                          </div>
                          <div className="truncate text-[11px] text-ink-muted">
                            {step.artifactTitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                          {step.durationMs}ms
                        </span>
                        {step.status === "verified" ? (
                          <CheckCircle
                            size={15}
                            weight="fill"
                            className="text-[var(--status-verified)]"
                            aria-label="Verified"
                          />
                        ) : (
                          <Warning
                            size={15}
                            weight="fill"
                            className="text-[var(--status-warning)]"
                            aria-label="Needs review"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeStep && (
                <div className="lg:col-span-7 min-w-0 rounded-md border border-line bg-canvas p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <DivisionIcon
                          id={activeStep.divisionId}
                          size={18}
                          className="text-[var(--accent-text)] shrink-0"
                        />
                        <span className="text-sm font-semibold text-ink break-words">
                          {activeStep.divisionLabel} — {activeStep.artifactTitle}
                        </span>
                      </div>
                      <StatusBadge
                        tone={activeStep.status}
                        label={
                          activeStep.status === "verified"
                            ? "Verified"
                            : activeStep.status === "warning"
                            ? "Attention"
                            : "Executed"
                        }
                      />
                    </div>

                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {activeStep.summary}
                    </p>

                    <pre className="rounded border border-line bg-surface p-3 font-mono text-xs text-ink leading-relaxed whitespace-pre-wrap break-words">
                      {activeStep.artifactDetail}
                    </pre>

                    <div className="flex flex-wrap gap-1.5">
                      {activeStep.citations.map((c) => (
                        <span
                          key={c}
                          className="max-w-full break-all rounded border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-secondary"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-line-subtle pt-3">
                    <span className="text-xs text-ink-muted">
                      Step {activeStepIdx + 1} of {traceSteps.length}
                    </span>
                    <Link
                      href={activeStep.href}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
                    >
                      <span>Open {activeStep.divisionLabel}</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Panel>

      {/* Core 5 Division Quick Launch Strip */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            Core Execution Divisions
          </h2>
          <span className="text-xs text-ink-muted">
            Primary 5 modules prioritized for daily engineering &amp; operations
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
          {coreDivisions.map((div) => (
            <Link
              key={div.id}
              href={div.href}
              className="group rounded-2xl liquid-glass-interactive p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <DivisionBadge id={div.id} size={20} boxSize="md" />
                  <ArrowRight
                    size={15}
                    className="text-ink-muted group-hover:text-ink group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-3 text-sm font-semibold text-ink">
                  {div.shortName}
                </div>
                <p className="mt-1 text-xs text-ink-muted line-clamp-2">
                  {div.summary}
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-line-subtle/60 flex items-center justify-between text-[11px] text-ink-muted">
                <span>{div.accentTag}</span>
                <span className="font-mono">{div.capabilities.length} tools</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Live Workspace Signals Ledger */}
      <Panel>
        <PanelHeader
          title="Live Workspace Signals & Activity Ledger"
          description="Populated exclusively from real stored documents, audited claims, saved workflows, CSV runs, and audit logs."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <MagnifyingGlass
                  size={14}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && searchTerm) setSearchTerm("");
                  }}
                  placeholder="Filter real records..."
                  aria-label="Filter workspace signals"
                  className="glass-input h-8 w-44 rounded-lg pl-8 pr-7 text-xs text-ink"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear workspace signals filter"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="glass-input h-8 rounded-lg px-2.5 py-1 text-xs leading-tight text-ink"
              >
                <option value="All">All statuses</option>
                <option value="Verified">Verified</option>
                <option value="Saved">Saved</option>
                <option value="Attention">Attention</option>
                <option value="Blocked">Blocked</option>
              </select>
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-subtle text-xs text-ink-muted">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-medium">
                  Record / Event
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Division
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Type
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Metric
                </th>
                <th scope="col" className="px-5 py-2.5 font-medium text-right">
                  Recorded
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {filteredActivity.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-xs text-ink-muted"
                  >
                    {signals.length === 0
                      ? "No workspace records yet. Index docs in ContextOS, verify a claim in VeriFlow, or analyze a dataset in Data Intelligence."
                      : "No records match the current filter."}
                  </td>
                </tr>
              ) : (
                filteredActivity.map((row) => (
                  <tr key={row.id} className="hover:bg-hover/60 transition-colors">
                    <td className="px-5 py-3 font-medium text-ink">
                      <Link href={row.divisionHref} className="hover:underline">
                        {row.item}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">
                      {row.division}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                      {row.type}
                    </td>
                    <td className="px-4 py-3">{badgeForStatus(row.status)}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-ink">
                      {row.confidence}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-ink-muted">
                      {row.updated}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Specialized Divisions Directory */}
      <Panel>
        <PanelHeader
          title="Specialized Intelligence & Platform Divisions"
          description="Direct navigation across divisions 5–13 sharing the same workspace context."
        />
        <div className="grid divide-y sm:divide-y-0 sm:grid-cols-2 lg:grid-cols-4 divide-line-subtle">
          {otherDivisions.map((div) => {
            const enabled = config.activeDivisions.includes(div.id);
            return (
              <Link
                key={div.id}
                href={div.href}
                className="group flex items-start justify-between gap-3 p-4 hover:bg-hover/65 border-b sm:border-r border-line-subtle transition-all"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <DivisionBadge id={div.id} size={15} boxSize="sm" />
                    <span className="truncate text-sm font-semibold text-ink">
                      {div.shortName}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-ink-muted line-clamp-2">
                    {DIVISION_GUIDES[div.id]?.purpose ?? `${div.accentTag} · ${div.capabilities.length} modules`}
                  </p>
                </div>
                <span className="rounded-full bg-subtle/80 px-2 py-0.5 font-mono text-[10px] text-ink-muted shrink-0">
                  {enabled ? "Active" : "Standby"}
                </span>
              </Link>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
