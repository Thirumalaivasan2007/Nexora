"use client";

import React, { useEffect, useState } from "react";
import { DownloadSimple, FolderOpen, Image as ImageIcon, Plus, Sparkle, Trash } from "@phosphor-icons/react";
import { Button, Panel, PanelHeader, StatusBadge, TabStrip } from "@/components/ui/Primitives";
import { DivisionGuideBanner } from "./DivisionGuideBanner";

export function DigitalTwinWorkspace() {
  const [symbol, setSymbol] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<Array<{ path: string; lines: number }>>([]);
  const [traceNotice, setTraceNotice] = useState<string | null>(null);

  const [scenario, setScenario] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [simResult, setSimResult] = useState<{
    riskLevel: string;
    impactedComponents: string[];
    estimatedLatencyImpact: string;
    resourceDelta: string;
    mitigationPlan: string[];
  } | null>(null);

  const runTracer = async (e: React.FormEvent) => {
    e.preventDefault();
    const needle = symbol.trim().toLowerCase();
    if (!needle) return;
    setSearching(true);
    setTraceNotice(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persistToContext: false }),
      });
      const data = (await res.json()) as {
        error?: string;
        scan?: { fileCount: number; files: Array<{ path: string; lines: number; contentPreview: string; imports: string[] }> };
      };
      if (!res.ok || !data.scan) {
        setTraceNotice(data.error ?? "Permission denied.");
        return;
      }
      const hits = data.scan.files
        .filter(
          (f) =>
            f.path.toLowerCase().includes(needle) ||
            f.contentPreview.toLowerCase().includes(needle) ||
            f.imports.some((imp) => imp.toLowerCase().includes(needle))
        )
        .map((f) => ({ path: f.path, lines: f.lines }));
      setMatches(hits);
      setTraceNotice(
        `Matched ${hits.length} workspace artifact(s) across ${data.scan.fileCount} indexed artifact(s).`
      );
    } finally {
      setSearching(false);
    }
  };

  const runWhatIfSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenario.trim()) return;
    setSimLoading(true);
    setSimError(null);
    try {
      const res = await fetch("/api/verticals/twin/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: scenario.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { simulation?: typeof simResult; error?: string };
      if (res.ok && data.simulation) {
        setSimResult(data.simulation);
      } else {
        setSimError(data.error ?? "Unable to run simulation.");
      }
    } catch {
      setSimError("Simulation request failed.");
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <DivisionGuideBanner
        divisionId="twin"
        onSelectExample={(ex) => setScenario(ex.value)}
        actionHint="Click Run Simulation below"
      />
      <Panel>
        <PanelHeader
          title="What-If Architecture &amp; Process Simulator"
          description="Simulate database migrations, traffic spikes, or workflow changes against your workspace ContextOS artifacts."
        />
        <div className="p-5 space-y-4 text-xs">
          <form onSubmit={runWhatIfSimulation} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              placeholder="e.g. Split auth_sessions into Redis + Postgres read replicas under 5x traffic..."
              className="h-9 flex-1 rounded border border-line bg-canvas px-3 text-ink"
            />
            <Button type="submit" variant="primary" size="md" loading={simLoading}>
              <Sparkle size={14} aria-hidden="true" />
              <span>Run Simulation</span>
            </Button>
          </form>

          {simError && (
            <div role="alert" className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-[var(--status-danger)]">
              {simError}
            </div>
          )}

          {simResult && (
            <div className="rounded border border-line bg-subtle p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-sm text-ink">Simulation Assessment</span>
                <StatusBadge
                  tone={simResult.riskLevel === "Low" ? "verified" : simResult.riskLevel === "High" ? "danger" : "warning"}
                  label={`Risk: ${simResult.riskLevel}`}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="text-ink-muted">Latency Impact: </span>
                  <span className="font-mono text-ink">{simResult.estimatedLatencyImpact}</span>
                </div>
                <div>
                  <span className="text-ink-muted">Resource Delta: </span>
                  <span className="font-mono text-ink">{simResult.resourceDelta}</span>
                </div>
              </div>
              {simResult.impactedComponents?.length > 0 && (
                <div>
                  <div className="font-semibold text-ink mb-1">Impacted Components:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {simResult.impactedComponents.map((c, i) => (
                      <span key={i} className="rounded border border-line bg-canvas px-2 py-0.5 font-mono">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {simResult.mitigationPlan?.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-ink-secondary">
                  {simResult.mitigationPlan.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Workspace Dependency &amp; Symbol Tracer"
          description="Search a symbol, endpoint, or table across your workspace artifacts."
        />
        <div className="p-5 space-y-3 text-xs">
          <form onSubmit={runTracer} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="Enter symbol, table, or API path..."
              className="h-9 flex-1 rounded border border-line bg-canvas px-3 font-mono text-ink"
            />
            <Button type="submit" variant="secondary" size="md" loading={searching}>
              <FolderOpen size={14} aria-hidden="true" />
              <span>Trace Impact</span>
            </Button>
          </form>
          {traceNotice && <div className="text-ink-muted">{traceNotice}</div>}
          {matches.length > 0 && (
            <div className="divide-y divide-line-subtle rounded border border-line">
              {matches.map((m) => (
                <div key={m.path} className="flex items-center justify-between px-4 py-2 font-mono">
                  <span className="text-ink">{m.path}</span>
                  <span className="text-ink-muted">{m.lines} lines</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}

export function BusinessWorkspace() {
  const [items, setItems] = useState<Array<{ id: string; kind: string; title: string; impact: string; actionItem: string; status: string }>>([]);
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState("");
  const [actionItem, setActionItem] = useState("");

  const [bizPrompt, setBizPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [bizError, setBizError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<{ summary: string; kpis: Array<{ metric: string; recommendation: string }>; risks: string[] } | null>(null);

  useEffect(() => {
    fetch("/api/verticals/business", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: typeof items } | null) => { if (d?.items) setItems(d.items); })
      .catch(() => {});
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBizError(null);
    const res = await fetch("/api/verticals/business", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", title, impact, actionItem }),
    });
    const d = (await res.json().catch(() => ({}))) as { item?: (typeof items)[0]; error?: string };
    if (res.ok && d.item) {
      setItems((p) => [d.item!, ...p]);
      setTitle("");
      setImpact("");
      setActionItem("");
    } else {
      setBizError(d.error ?? "Unable to save business signal.");
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bizPrompt.trim()) return;
    setAiLoading(true);
    setBizError(null);
    try {
      const res = await fetch("/api/verticals/business", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ai_analyze", prompt: bizPrompt }),
      });
      const d = (await res.json().catch(() => ({}))) as { result?: typeof aiReport; error?: string };
      if (res.ok && d.result) {
        setAiReport(d.result);
      } else {
        setBizError(d.error ?? "Unable to run business analysis.");
      }
    } catch {
      setBizError("Business analysis request failed.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <DivisionGuideBanner
        divisionId="business"
        onSelectExample={(ex) => setBizPrompt(ex.value)}
        actionHint="Click Analyze below"
      />
      <Panel>
        <PanelHeader
          title="AI Business Decision &amp; Analytics Advisor"
          description="Analyze KPIs, revenue bottlenecks, competitor strategy, and forecasts with Gemini."
        />
        <div className="p-5 space-y-4 text-xs">
          <form onSubmit={handleAnalyze} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={bizPrompt}
              onChange={(e) => setBizPrompt(e.target.value)}
              placeholder="e.g. Identify enterprise SaaS churn drivers and 90-day ARR expansion plan..."
              className="h-9 flex-1 rounded border border-line bg-canvas px-3 text-ink"
            />
            <Button type="submit" variant="primary" size="md" loading={aiLoading}>
              <Sparkle size={14} aria-hidden="true" />
              <span>Analyze</span>
            </Button>
          </form>
          {bizError && (
            <div role="alert" className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-[var(--status-danger)]">
              {bizError}
            </div>
          )}
          {aiReport && (
            <div className="rounded border border-line bg-subtle p-4 space-y-3">
              <p className="text-sm text-ink leading-relaxed">{aiReport.summary}</p>
              {aiReport.kpis?.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {aiReport.kpis.map((k, i) => (
                    <div key={i} className="rounded border border-line bg-canvas p-2.5">
                      <div className="font-semibold text-ink">{k.metric}</div>
                      <div className="text-ink-secondary mt-0.5">{k.recommendation}</div>
                    </div>
                  ))}
                </div>
              )}
              {aiReport.risks?.length > 0 && (
                <ul className="list-disc pl-5 text-ink-secondary space-y-0.5">
                  {aiReport.risks.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Operational Bottlenecks &amp; KPI Tracker" description="Persisted workspace signals." />
        <div className="p-5 space-y-4 text-xs">
          <form onSubmit={handleAdd} className="grid gap-2 sm:grid-cols-12 items-end">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Measured bottleneck / KPI..."
              className="sm:col-span-4 h-9 rounded border border-line bg-canvas px-3 text-ink"
            />
            <input
              type="text"
              required
              value={impact}
              onChange={(e) => setImpact(e.target.value)}
              placeholder="Impact ($/mo or hrs/wk)"
              className="sm:col-span-3 h-9 rounded border border-line bg-canvas px-3 text-ink"
            />
            <input
              type="text"
              value={actionItem}
              onChange={(e) => setActionItem(e.target.value)}
              placeholder="Recommended fix..."
              className="sm:col-span-3 h-9 rounded border border-line bg-canvas px-3 text-ink"
            />
            <Button type="submit" size="md" variant="primary" className="sm:col-span-2">
              <Plus size={14} aria-hidden="true" />
              <span>Save</span>
            </Button>
          </form>
          {items.length === 0 ? (
            <div className="text-ink-muted">No business signals logged yet.</div>
          ) : (
            <div className="divide-y divide-line-subtle rounded border border-line">
              {items.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <div className="font-semibold text-ink">{item.title}</div>
                    <div className="text-ink-secondary">{item.actionItem}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone="warning" label={item.impact} />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        setBizError(null);
                        const r = await fetch(`/api/verticals/business?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
                        if (r.ok) {
                          setItems((p) => p.filter((x) => x.id !== item.id));
                        } else {
                          const d = (await r.json().catch(() => ({}))) as { error?: string };
                          setBizError(d.error ?? "Unable to remove item.");
                        }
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
    </div>
  );
}

export function ResearchCreationWorkspace() {
  const [tab, setTab] = useState<"studio" | "image" | "notes">("studio");
  const [mode, setMode] = useState<"review" | "draft" | "slides" | "diagram" | "content">("slides");
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<Record<string, unknown> | null>(null);

  const [imgPrompt, setImgPrompt] = useState("");
  const [imgLoading, setImgLoading] = useState(false);
  const [generatedImg, setGeneratedImg] = useState<{ dataUrl: string; model: string } | null>(null);
  const [imgError, setImgError] = useState<string | null>(null);

  const [notes, setNotes] = useState<Array<{ id: string; title: string; finding: string; gap: string }>>([]);
  const [paperTitle, setPaperTitle] = useState("");
  const [paperFinding, setPaperFinding] = useState("");
  const [paperGap, setPaperGap] = useState("");

  useEffect(() => {
    fetch("/api/verticals/research", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: typeof notes } | null) => { if (d?.items) setNotes(d.items); })
      .catch(() => {});
  }, []);

  const handleGenerateResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setStudioError(null);
    try {
      const res = await fetch("/api/verticals/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ai_create", mode, topic }),
      });
      const d = (await res.json().catch(() => ({}))) as { result?: Record<string, unknown>; error?: string };
      if (res.ok && d.result) {
        setAiResult(d.result);
      } else {
        setStudioError(d.error ?? "Unable to generate research asset.");
      }
    } catch {
      setStudioError("Research generation request failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imgPrompt.trim()) return;
    setImgLoading(true);
    setImgError(null);
    try {
      const res = await fetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: imgPrompt }),
      });
      const d = (await res.json()) as { dataUrl?: string; model?: string; error?: string };
      if (res.ok && d.dataUrl) {
        setGeneratedImg({ dataUrl: d.dataUrl, model: d.model ?? "gemini-image" });
      } else {
        setImgError(d.error ?? "Image generation unavailable right now.");
      }
    } finally {
      setImgLoading(false);
    }
  };

  const slides = Array.isArray(aiResult?.slides)
    ? (aiResult.slides as Array<{ slideNumber: number; heading: string; bullets: string[]; speakerNote?: string }>)
    : [];

  return (
    <div className="space-y-5">
      <DivisionGuideBanner
        divisionId="research"
        onSelectExample={(ex) => {
          setTab("studio");
          setMode(ex.label.includes("Mermaid") ? "diagram" : "slides");
          setTopic(ex.value);
        }}
        actionHint="Click Create below"
      />
      <TabStrip
        ariaLabel="Research and creation modes"
        value={tab}
        onChange={setTab}
        items={[
          { id: "studio", label: "Research Synthesis, Slides, Paper & Diagrams" },
          { id: "image", label: "AI Image Studio" },
          { id: "notes", label: "Literature Gap Matrix", count: notes.length },
        ]}
      />

      {tab === "studio" && (
        <div className="space-y-5">
          <Panel padded>
            <form onSubmit={handleGenerateResearch} className="grid gap-2.5 sm:grid-cols-12 items-end text-xs">
              <div className="sm:col-span-3">
                <label className="block font-medium text-ink mb-1">Output Format</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as typeof mode)}
                  className="h-9 w-full rounded border border-line bg-canvas px-2.5 text-ink"
                >
                  <option value="slides">Presentation Slides (5-deck)</option>
                  <option value="review">Literature Review Matrix</option>
                  <option value="draft">Research Paper Draft + Citations</option>
                  <option value="diagram">Mermaid System Diagram</option>
                  <option value="content">Article / Content Writer</option>
                </select>
              </div>
              <div className="sm:col-span-7">
                <label className="block font-medium text-ink mb-1">Topic / Research Scope</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Multi-tenant SaaS RBAC & zero-trust verification architecture..."
                  className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <Button type="submit" variant="primary" size="md" loading={loading} className="sm:col-span-2">
                <Sparkle size={14} aria-hidden="true" />
                <span>Create</span>
              </Button>
            </form>
            {studioError && (
              <div role="alert" className="mt-3 rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-[var(--status-danger)]">
                {studioError}
              </div>
            )}
          </Panel>

          {aiResult && (
            <Panel>
              <PanelHeader title={String(aiResult.title ?? "Generated Research Asset")} />
              <div className="p-5 space-y-4 text-xs">
                {slides.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {slides.map((s) => (
                      <div key={s.slideNumber} className="rounded border border-line bg-canvas p-4 space-y-2">
                        <div className="font-mono text-[10px] text-ink-muted">SLIDE {s.slideNumber}</div>
                        <div className="font-semibold text-sm text-ink">{s.heading}</div>
                        <ul className="list-disc pl-4 space-y-1 text-ink-secondary">
                          {s.bullets?.map((b, i) => <li key={i}>{b}</li>)}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
                {typeof aiResult.mermaid === "string" && (
                  <pre className="rounded border border-line bg-canvas p-4 font-mono text-ink overflow-x-auto">
                    {aiResult.mermaid}
                  </pre>
                )}
                {(typeof aiResult.body === "string" || typeof aiResult.content === "string" || typeof aiResult.consensus === "string") && (
                  <div className="space-y-2 text-sm text-ink leading-relaxed whitespace-pre-line">
                    {typeof aiResult.abstract === "string" && (
                      <p className="rounded border border-line bg-subtle p-3 text-xs">
                        <strong>Abstract: </strong>{aiResult.abstract}
                      </p>
                    )}
                    <p>{String(aiResult.body ?? aiResult.content ?? aiResult.consensus ?? "")}</p>
                  </div>
                )}
                {Array.isArray(aiResult.citations) && (
                  <div className="border-t border-line-subtle pt-3">
                    <div className="font-semibold text-ink mb-1">Citations:</div>
                    <ul className="list-disc pl-5 font-mono text-[11px] text-ink-secondary">
                      {(aiResult.citations as string[]).map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            </Panel>
          )}
        </div>
      )}

      {tab === "image" && (
        <Panel padded className="space-y-4">
          <form onSubmit={handleGenerateImage} className="flex flex-col sm:flex-row gap-2 text-xs">
            <input
              type="text"
              required
              value={imgPrompt}
              onChange={(e) => setImgPrompt(e.target.value)}
              placeholder="Describe a clean architectural diagram, product hero graphic, or concept illustration..."
              className="h-9 flex-1 rounded border border-line bg-canvas px-3 text-ink"
            />
            <Button type="submit" variant="primary" size="md" loading={imgLoading}>
              <ImageIcon size={14} aria-hidden="true" />
              <span>Generate Image</span>
            </Button>
          </form>
          {imgError && <p className="text-xs text-[var(--status-danger)]">{imgError}</p>}
          {generatedImg && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <StatusBadge tone="verified" label={generatedImg.model} />
                <a
                  href={generatedImg.dataUrl}
                  download="nexora-generated-asset.png"
                  className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-text)] hover:underline"
                >
                  <DownloadSimple size={14} aria-hidden="true" />
                  <span>Download Image</span>
                </a>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={generatedImg.dataUrl}
                alt="Generated workspace asset"
                className="max-h-96 rounded-md border border-line object-contain bg-canvas"
              />
            </div>
          )}
        </Panel>
      )}

      {tab === "notes" && (
        <Panel>
          <PanelHeader title="Persisted Literature &amp; Research Gap Matrix" description="Saved in your workspace database." />
          <div className="p-5 space-y-4 text-xs">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setStudioError(null);
                const res = await fetch("/api/verticals/research", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "add", title: paperTitle, finding: paperFinding, gap: paperGap }),
                });
                const d = (await res.json().catch(() => ({}))) as { item?: (typeof notes)[0]; error?: string };
                if (res.ok && d.item) {
                  setNotes((p) => [d.item!, ...p]);
                  setPaperTitle("");
                  setPaperFinding("");
                  setPaperGap("");
                } else {
                  setStudioError(d.error ?? "Unable to save literature note.");
                }
              }}
              className="grid gap-2 sm:grid-cols-12 items-end"
            >
              <input
                type="text"
                required
                value={paperTitle}
                onChange={(e) => setPaperTitle(e.target.value)}
                placeholder="Paper / Source Title..."
                className="sm:col-span-4 h-9 rounded border border-line bg-canvas px-3 text-ink"
              />
              <input
                type="text"
                required
                value={paperFinding}
                onChange={(e) => setPaperFinding(e.target.value)}
                placeholder="Key finding..."
                className="sm:col-span-3 h-9 rounded border border-line bg-canvas px-3 text-ink"
              />
              <input
                type="text"
                value={paperGap}
                onChange={(e) => setPaperGap(e.target.value)}
                placeholder="Identified gap..."
                className="sm:col-span-3 h-9 rounded border border-line bg-canvas px-3 text-ink"
              />
              <Button type="submit" size="md" variant="primary" className="sm:col-span-2">
                <Plus size={14} aria-hidden="true" />
                <span>Add</span>
              </Button>
            </form>
            {studioError && (
              <div role="alert" className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-[var(--status-danger)]">
                {studioError}
              </div>
            )}
            {notes.length === 0 ? (
              <div className="text-ink-muted">No literature notes saved yet.</div>
            ) : (
              <div className="divide-y divide-line-subtle rounded border border-line">
                {notes.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-2 px-4 py-3">
                    <div>
                      <div className="font-semibold text-ink">{n.title}</div>
                      <div className="text-ink-secondary">{n.finding}</div>
                      <div className="text-[var(--status-warning)]">Gap: {n.gap}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        setStudioError(null);
                        const r = await fetch(`/api/verticals/research?id=${encodeURIComponent(n.id)}`, { method: "DELETE" });
                        if (r.ok) {
                          setNotes((p) => p.filter((x) => x.id !== n.id));
                        } else {
                          const d = (await r.json().catch(() => ({}))) as { error?: string };
                          setStudioError(d.error ?? "Unable to delete note.");
                        }
                      }}
                    >
                      <Trash size={13} aria-hidden="true" />
                    </Button>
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
