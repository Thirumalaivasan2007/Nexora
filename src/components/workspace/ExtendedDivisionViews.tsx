"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Database,
  FolderOpen,
  Play,
  Plus,
  Trash,
  UploadSimple,
} from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { DIVISIONS, getDivisionById } from "@/lib/divisions";
import { DivisionIcon } from "@/components/ui/DivisionIcon";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/Primitives";
import { SecurityAccessPanel } from "./SecurityAccessPanel";
import { useWorkspace } from "./WorkspaceProvider";

interface CsvCol {
  name: string;
  inferredType: string;
  nullRate: number;
  duplicateCount: number;
  quality: string;
}

interface HealthInfo {
  configured: boolean;
  connected: boolean;
  provider: string;
  supabaseStorageConfigured: boolean;
  aiConfigured: boolean;
  message: string;
}

interface AuditItem {
  id: number;
  division: string;
  action: string;
  actor: string;
  createdAt: string;
}

interface GradeItem {
  id: string;
  subject: string;
  credits: number;
  points: number;
}

interface BusinessSignalItem {
  id: string;
  signal: string;
  impact: string;
  action: string;
}

interface ResearchNoteItem {
  id: string;
  title: string;
  finding: string;
  gap: string;
}

export function ExtendedDivisionView({ divisionId }: { divisionId: string }) {
  const division = getDivisionById(divisionId) ?? DIVISIONS[0];
  const { config } = useWorkspace();
  const { user } = useAuth();

  // Digital Twin real impact lookup state
  const [twinSymbol, setTwinSymbol] = useState("");
  const [twinSearching, setTwinSearching] = useState(false);
  const [twinMatches, setTwinMatches] = useState<
    Array<{ path: string; lines: number; matched: boolean }>
  >([]);
  const [twinNotice, setTwinNotice] = useState<string | null>(null);

  // Security live scan state (starts clean — zero dummy findings)
  const [resolvedFindings, setResolvedFindings] = useState<string[]>([]);
  const [secFindings, setSecFindings] = useState<
    Array<{ id: string; severity: string; title: string; location: string }>
  >([]);
  const [secScanning, setSecScanning] = useState(false);
  const [secNotice, setSecNotice] = useState<string | null>(null);

  // Learning CGPA state (starts empty — real user subjects)
  const [grades, setGrades] = useState<GradeItem[]>([]);
  const [subName, setSubName] = useState("");
  const [subCredits, setSubCredits] = useState(4);
  const [subPoints, setSubPoints] = useState(9);

  // Business tracker state (starts empty — real signals or CSV reports)
  const [bizItems, setBizItems] = useState<BusinessSignalItem[]>([]);
  const [bizSignal, setBizSignal] = useState("");
  const [bizImpact, setBizImpact] = useState("");
  const [bizAction, setBizAction] = useState("");

  // Research tracker state (starts empty — real papers/notes)
  const [researchItems, setResearchItems] = useState<ResearchNoteItem[]>([]);
  const [paperTitle, setPaperTitle] = useState("");
  const [paperFinding, setPaperFinding] = useState("");
  const [paperGap, setPaperGap] = useState("");

  // Real Data CSV analyzer state (starts clean empty)
  const [csvName, setCsvName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvBaseline, setCsvBaseline] = useState("");
  const [csvCols, setCsvCols] = useState<CsvCol[]>([]);
  const [csvRowCount, setCsvRowCount] = useState(0);
  const [csvDriftAlerts, setCsvDriftAlerts] = useState<string[]>([]);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [csvAnalyzing, setCsvAnalyzing] = useState(false);

  // Real Operations probe state
  const [probeUrl, setProbeUrl] = useState("/api/health");
  const [probeLoading, setProbeLoading] = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);

  // Real Platform health + audit logs
  const [healthInfo, setHealthInfo] = useState<HealthInfo | null>(null);
  const [auditItems, setAuditItems] = useState<AuditItem[]>([]);

  useEffect(() => {
    if (divisionId === "platform" || divisionId === "operations") {
      fetch("/api/workspace", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { health?: HealthInfo; auditLogs?: AuditItem[] } | null) => {
          if (data?.health) setHealthInfo(data.health);
          if (Array.isArray(data?.auditLogs)) setAuditItems(data.auditLogs);
        })
        .catch(() => {});
    }
    if (divisionId === "data") {
      fetch("/api/data/csv", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              persisted?: boolean;
              datasets?: Array<{
                name: string;
                rowCount: number;
                columnsReport: CsvCol[];
                driftAlerts: string[];
              }>;
            } | null
          ) => {
            if (data?.persisted && Array.isArray(data.datasets) && data.datasets[0]) {
              const latest = data.datasets[0];
              setCsvName(latest.name);
              setCsvRowCount(latest.rowCount);
              setCsvCols(latest.columnsReport);
              setCsvDriftAlerts(latest.driftAlerts);
            }
          }
        )
        .catch(() => {});
    }
  }, [divisionId]);

  const cgpa = useMemo(() => {
    const totalCredits = grades.reduce((s, g) => s + g.credits, 0);
    const weighted = grades.reduce((s, g) => s + g.credits * g.points, 0);
    return totalCredits ? (weighted / totalCredits).toFixed(2) : "0.00";
  }, [grades]);

  const runDigitalTwinCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = twinSymbol.trim();
    if (!target) return;
    setTwinSearching(true);
    setTwinNotice(null);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ directory: "src", persistToContext: false }),
      });
      const data = (await res.json()) as {
        error?: string;
        scan?: {
          fileCount: number;
          files: Array<{
            path: string;
            lines: number;
            contentPreview: string;
            imports: string[];
          }>;
        };
      };
      if (!res.ok) {
        setTwinNotice(data.error || `Permission denied (${res.status}).`);
        return;
      }
      if (data.scan) {
        const needle = target.toLowerCase();
        const hits = data.scan.files
          .filter(
            (f) =>
              f.path.toLowerCase().includes(needle) ||
              f.contentPreview.toLowerCase().includes(needle) ||
              f.imports.some((imp) => imp.toLowerCase().includes(needle))
          )
          .map((f) => ({ path: f.path, lines: f.lines, matched: true }));
        setTwinMatches(hits);
        setTwinNotice(
          hits.length > 0
            ? `Found ${hits.length} real files in src/ referencing "${target}" across ${data.scan.fileCount} scanned files.`
            : `Scanned ${data.scan.fileCount} files in src/ — 0 files matched "${target}".`
        );
      }
    } finally {
      setTwinSearching(false);
    }
  };

  const toggleSecurityFinding = (id: string) => {
    setResolvedFindings((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const runLiveSecurityScan = async () => {
    setSecScanning(true);
    setSecNotice(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ directory: "src", persistToContext: false }),
      });
      const data = (await res.json()) as {
        error?: string;
        scan?: {
          fileCount: number;
          secretFindings: Array<{
            severity: string;
            title: string;
            location: string;
          }>;
        };
      };
      if (!res.ok) {
        setSecNotice(data.error || `Permission denied (${res.status}).`);
        return;
      }
      if (data.scan) {
        if (data.scan.secretFindings.length === 0) {
          setSecFindings([]);
          setSecNotice(
            `Scanned ${data.scan.fileCount} source files in src/ — 0 exposed secrets or private keys detected.`
          );
        } else {
          setSecFindings(
            data.scan.secretFindings.map((f, i) => ({
              id: `live-sec-${i}`,
              ...f,
            }))
          );
          setSecNotice(
            `Scanned ${data.scan.fileCount} files in src/ and found ${data.scan.secretFindings.length} pattern matches.`
          );
        }
      }
    } finally {
      setSecScanning(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvName(file.name);
    setCsvText(text.slice(0, 200_000));
    e.target.value = "";
  };

  const runCsvAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) {
      setCsvNotice("Upload a .csv file or paste CSV rows first.");
      return;
    }
    setCsvAnalyzing(true);
    setCsvNotice(null);
    try {
      const baselineHeaders = csvBaseline
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/data/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: csvName.trim() || "dataset.csv",
          csvText,
          baselineHeaders,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        persisted?: boolean;
        analysis?: {
          rowCount: number;
          columns: CsvCol[];
          driftAlerts: string[];
        };
      };
      if (!res.ok) {
        setCsvNotice(data.error || `Permission denied (${res.status}).`);
        return;
      }
      if (data.analysis) {
        setCsvCols(data.analysis.columns);
        setCsvRowCount(data.analysis.rowCount);
        setCsvDriftAlerts(data.analysis.driftAlerts);
        setCsvNotice(
          data.persisted
            ? `Analyzed ${data.analysis.rowCount} rows and saved dataset report to Cloud PostgreSQL.`
            : `Analyzed ${data.analysis.rowCount} rows deterministically.`
        );
      }
    } finally {
      setCsvAnalyzing(false);
    }
  };

  const runEndpointProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbeLoading(true);
    setPingResult(null);
    try {
      const res = await fetch("/api/operations/probe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: probeUrl }),
      });
      const data = (await res.json()) as {
        target?: string;
        ok?: boolean;
        status?: number;
        latencyMs?: number;
        detail?: string;
        error?: string;
      };
      if (data.error) {
        setPingResult(`Probe rejected: ${data.error}`);
      } else {
        setPingResult(
          `${data.target} -> Status ${data.status} (${data.latencyMs}ms) · ${data.detail}`
        );
      }
    } finally {
      setProbeLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-md border border-line bg-surface text-[var(--accent-text)]">
            <DivisionIcon id={division.id} size={22} />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              {division.name}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary max-w-2xl">
              {division.summary}
            </p>
          </div>
        </div>
        <StatusBadge tone="info" label={division.accentTag} />
      </div>

      {/* Digital Twin — Live Dependency Impact Lookup */}
      {divisionId === "twin" && (
        <Panel>
          <PanelHeader
            title="Live Codebase Symbol &amp; Impact Tracer"
            description="Search a table name, API route, or symbol across real files in src/ before modifying it."
          />
          <div className="p-5 space-y-4 text-xs">
            <form onSubmit={runDigitalTwinCheck} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={twinSymbol}
                onChange={(e) => setTwinSymbol(e.target.value)}
                placeholder="Enter symbol, table, or route (e.g. authSessions, /api/verify, schema)..."
                aria-label="Symbol or route to trace"
                className="h-9 flex-1 rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
              />
              <Button type="submit" variant="primary" size="md" loading={twinSearching}>
                <FolderOpen size={14} aria-hidden="true" />
                <span>Trace Real Impact</span>
              </Button>
            </form>
            {twinNotice && <div className="text-ink-muted">{twinNotice}</div>}
            {twinMatches.length > 0 && (
              <div className="divide-y divide-line-subtle rounded-md border border-line">
                {twinMatches.map((m) => (
                  <div
                    key={m.path}
                    className="flex items-center justify-between px-4 py-2.5 font-mono"
                  >
                    <span className="text-ink">{m.path}</span>
                    <span className="text-ink-muted">{m.lines} lines</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* Security with Real Workspace Secret Scanner */}
      {divisionId === "security" && (
        <Panel>
          <PanelHeader
            title="Secret Scanning, Permission Audit &amp; Access Controls"
            description="Scan real workspace files in src/ for exposed tokens, inline DB passwords, or private keys."
            actions={
              <Button
                size="sm"
                variant="primary"
                loading={secScanning}
                onClick={runLiveSecurityScan}
              >
                <FolderOpen size={14} aria-hidden="true" />
                <span>Scan Real src/ Files</span>
              </Button>
            }
          />
          {secNotice && (
            <div className="border-b border-line-subtle bg-subtle px-5 py-2.5 text-xs text-ink-secondary">
              {secNotice}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-canvas px-5 py-2.5 text-xs">
            <span className="text-ink-secondary">
              Manage 2FA Authenticator, Email OTP, SAML 2.0 SSO, and Role permissions.
            </span>
            <Link
              href="/workspace/platform#access-control"
              className="font-medium text-[var(--accent-text)] hover:underline"
            >
              Open Security &amp; Access Controls
            </Link>
          </div>
          <div className="divide-y divide-line-subtle">
            {secFindings.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-ink-muted">
                {secNotice
                  ? "No exposed credentials or private keys found in scanned files."
                  : "Click Scan Real src/ Files above to run a real credential scan across your source tree."}
              </div>
            ) : (
              secFindings.map((finding) => {
                const resolved = resolvedFindings.includes(finding.id);
                return (
                  <div
                    key={finding.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          tone={
                            resolved
                              ? "verified"
                              : finding.severity === "High"
                              ? "danger"
                              : "warning"
                          }
                          label={resolved ? "Mitigated" : finding.severity}
                        />
                        <span className="text-sm font-medium text-ink">
                          {finding.title}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-ink-muted">
                        {finding.location}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toggleSecurityFinding(finding.id)}
                    >
                      {resolved ? "Reopen" : "Mark Mitigated"}
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </Panel>
      )}

      {/* Learning — Real Subject & CGPA Calculator */}
      {divisionId === "learning" && (
        <Panel>
          <PanelHeader
            title="CGPA Calculator &amp; Coursework Tracker"
            description="Add your real subjects, credit hours, and grade points to compute weighted CGPA."
            actions={
              <StatusBadge tone="verified" label={`Computed CGPA: ${cgpa}`} />
            }
          />
          <div className="p-5 space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!subName.trim()) return;
                setGrades((prev) => [
                  ...prev,
                  {
                    id: `sub-${Date.now()}`,
                    subject: subName.trim(),
                    credits: subCredits,
                    points: subPoints,
                  },
                ]);
                setSubName("");
              }}
              className="grid gap-2.5 sm:grid-cols-12 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block font-medium text-ink mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Enter course name..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-ink mb-1">Credits</label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={subCredits}
                  onChange={(e) => setSubCredits(Number(e.target.value) || 1)}
                  className="h-9 w-full rounded-md border border-line bg-canvas px-2.5 font-mono text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-ink mb-1">Grade Pts</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={subPoints}
                  onChange={(e) => setSubPoints(Number(e.target.value) || 0)}
                  className="h-9 w-full rounded-md border border-line bg-canvas px-2.5 font-mono text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" variant="primary" size="md" className="w-full">
                  <Plus size={14} aria-hidden="true" />
                  <span>Add Subject</span>
                </Button>
              </div>
            </form>

            {grades.length === 0 ? (
              <div className="rounded border border-dashed border-line p-6 text-center text-ink-muted">
                No subjects entered yet. Add your real courses above to calculate CGPA.
              </div>
            ) : (
              <div className="space-y-2">
                {grades.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-canvas px-4 py-2.5"
                  >
                    <span className="font-medium text-ink">{g.subject}</span>
                    <div className="flex items-center gap-4 font-mono">
                      <span className="text-ink-muted">{g.credits} credits</span>
                      <span className="text-ink">{g.points} pts</span>
                      <Button
                        size="sm"
                        variant="danger"
                        aria-label={`Remove ${g.subject}`}
                        onClick={() =>
                          setGrades((prev) => prev.filter((item) => item.id !== g.id))
                        }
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

      {/* Business — Real Operations & Cost Tracker */}
      {divisionId === "business" && (
        <Panel>
          <PanelHeader
            title="Operational Bottleneck &amp; Cost Signal Tracker"
            description="Log verified process bottlenecks, cost leaks, and action items (or inspect billing CSVs in Data Intelligence)."
          />
          <div className="p-5 space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!bizSignal.trim() || !bizImpact.trim()) return;
                setBizItems((prev) => [
                  {
                    id: `biz-${Date.now()}`,
                    signal: bizSignal.trim(),
                    impact: bizImpact.trim(),
                    action: bizAction.trim() || "Review required",
                  },
                  ...prev,
                ]);
                setBizSignal("");
                setBizImpact("");
                setBizAction("");
              }}
              className="grid gap-2.5 sm:grid-cols-12 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block font-medium text-ink mb-1">Process Signal</label>
                <input
                  type="text"
                  required
                  value={bizSignal}
                  onChange={(e) => setBizSignal(e.target.value)}
                  placeholder="Enter measured bottleneck..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium text-ink mb-1">Measured Impact</label>
                <input
                  type="text"
                  required
                  value={bizImpact}
                  onChange={(e) => setBizImpact(e.target.value)}
                  placeholder="e.g. $500/mo or 3 hrs/wk"
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium text-ink mb-1">Recommended Fix</label>
                <input
                  type="text"
                  value={bizAction}
                  onChange={(e) => setBizAction(e.target.value)}
                  placeholder="Automate step..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" variant="primary" size="md" className="w-full">
                  <Plus size={14} aria-hidden="true" />
                  <span>Log Item</span>
                </Button>
              </div>
            </form>

            {bizItems.length === 0 ? (
              <div className="rounded border border-dashed border-line p-6 text-center text-ink-muted">
                No business bottleneck records logged yet. Add real items above or analyze CSV exports in Data Intelligence.
              </div>
            ) : (
              <div className="divide-y divide-line-subtle rounded-md border border-line">
                {bizItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <div>
                      <div className="font-semibold text-ink">{item.signal}</div>
                      <div className="text-ink-secondary">{item.action}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone="warning" label={item.impact} />
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          setBizItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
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

      {/* Data Intelligence with Real CSV Analyzer */}
      {divisionId === "data" && (
        <div className="space-y-5">
          <Panel padded>
            <form onSubmit={runCsvAnalysis} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Upload or Paste Real CSV Data
                </h2>
                <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-hover cursor-pointer">
                  <UploadSimple size={14} aria-hidden="true" />
                  <span>Upload .csv File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="csv-name" className="block text-xs text-ink-muted mb-1">
                    Dataset Name
                  </label>
                  <input
                    id="csv-name"
                    type="text"
                    value={csvName}
                    onChange={(e) => setCsvName(e.target.value)}
                    placeholder="e.g. billing-export.csv"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="csv-base" className="block text-xs text-ink-muted mb-1">
                    Expected Baseline Headers (optional, comma-separated)
                  </label>
                  <input
                    id="csv-base"
                    type="text"
                    value={csvBaseline}
                    onChange={(e) => setCsvBaseline(e.target.value)}
                    placeholder="id,amount,status"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink"
                  />
                </div>
              </div>

              <textarea
                rows={4}
                aria-label="CSV content"
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Paste CSV rows here (with header line first), or upload a .csv file above..."
                className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                {csvNotice ? (
                  <span className="text-xs text-ink-muted">{csvNotice}</span>
                ) : (
                  <span className="text-xs text-ink-muted">
                    Computes real null %, duplicates, inferred types, and schema drift.
                  </span>
                )}
                <Button type="submit" variant="primary" size="sm" loading={csvAnalyzing}>
                  Analyze CSV
                </Button>
              </div>
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title={csvName ? `CSV Quality Report · ${csvName}` : "CSV Quality Report"}
              description={`${csvRowCount} parsed rows · ${csvCols.length} columns`}
            />
            {csvDriftAlerts.length > 0 && (
              <div className="border-b border-line-subtle bg-[var(--status-warning-soft)] px-5 py-2.5 text-xs text-ink">
                Schema Drift: {csvDriftAlerts.join(" · ")}
              </div>
            )}
            {csvCols.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No CSV dataset analyzed yet. Upload or paste real CSV content above to inspect column types, null rate, and duplicates.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line bg-subtle text-ink-muted">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Column</th>
                      <th className="px-4 py-2.5 font-medium">Inferred Type</th>
                      <th className="px-4 py-2.5 font-medium">Null Rate</th>
                      <th className="px-4 py-2.5 font-medium">Duplicates</th>
                      <th className="px-5 py-2.5 font-medium">Quality</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {csvCols.map((col) => (
                      <tr key={col.name}>
                        <td className="px-5 py-3 font-mono text-ink">{col.name}</td>
                        <td className="px-4 py-3 font-mono text-ink-muted">
                          {col.inferredType}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          {col.nullRate}%
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          {col.duplicateCount}
                        </td>
                        <td className="px-5 py-3">
                          <StatusBadge
                            tone={
                              col.quality === "Clean"
                                ? "verified"
                                : col.quality === "Schema Drift"
                                ? "danger"
                                : "warning"
                            }
                            label={col.quality}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Research — Real Literature & Gap Matrix */}
      {divisionId === "research" && (
        <Panel>
          <PanelHeader
            title="Literature Comparison &amp; Research Gap Matrix"
            description="Record real papers, synthesis findings, and open research gaps."
          />
          <div className="p-5 space-y-4 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!paperTitle.trim() || !paperFinding.trim()) return;
                setResearchItems((prev) => [
                  {
                    id: `res-${Date.now()}`,
                    title: paperTitle.trim(),
                    finding: paperFinding.trim(),
                    gap: paperGap.trim() || "None logged",
                  },
                  ...prev,
                ]);
                setPaperTitle("");
                setPaperFinding("");
                setPaperGap("");
              }}
              className="grid gap-2.5 sm:grid-cols-12 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block font-medium text-ink mb-1">Paper / Source Title</label>
                <input
                  type="text"
                  required
                  value={paperTitle}
                  onChange={(e) => setPaperTitle(e.target.value)}
                  placeholder="Enter paper citation..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium text-ink mb-1">Key Finding</label>
                <input
                  type="text"
                  required
                  value={paperFinding}
                  onChange={(e) => setPaperFinding(e.target.value)}
                  placeholder="Main empirical result..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium text-ink mb-1">Identified Gap</label>
                <input
                  type="text"
                  value={paperGap}
                  onChange={(e) => setPaperGap(e.target.value)}
                  placeholder="Open limitation..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" variant="primary" size="md" className="w-full">
                  <Plus size={14} aria-hidden="true" />
                  <span>Add Note</span>
                </Button>
              </div>
            </form>

            {researchItems.length === 0 ? (
              <div className="rounded border border-dashed border-line p-6 text-center text-ink-muted">
                No literature notes added yet. Add papers and gaps above.
              </div>
            ) : (
              <div className="divide-y divide-line-subtle rounded-md border border-line">
                {researchItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-2 px-4 py-3"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-ink">{item.title}</div>
                      <p className="text-ink-secondary">
                        <strong className="text-ink">Key Finding:</strong> {item.finding}
                      </p>
                      <p className="text-[var(--status-warning)]">
                        <strong>Identified Gap:</strong> {item.gap}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        setResearchItems((prev) => prev.filter((x) => x.id !== item.id))
                      }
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

      {/* Operations with Real HTTP & Cloud DB Probe */}
      {divisionId === "operations" && (
        <Panel>
          <PanelHeader
            title="Live Endpoint, Cloud DB &amp; Connector Health Probe"
            description="Measures actual HTTP latency or verifies Neon / Supabase PostgreSQL connectivity."
          />
          <div className="p-5 space-y-4">
            <form onSubmit={runEndpointProbe} className="flex flex-col sm:flex-row gap-2.5">
              <label htmlFor="probe-url" className="sr-only">
                Endpoint URL or /api/health
              </label>
              <input
                id="probe-url"
                type="text"
                value={probeUrl}
                onChange={(e) => setProbeUrl(e.target.value)}
                placeholder="/api/health or https://..."
                className="h-9 flex-1 rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <Button size="md" variant="primary" type="submit" loading={probeLoading}>
                <Play size={13} weight="fill" aria-hidden="true" />
                <span>Run Real Probe</span>
              </Button>
            </form>

            {pingResult && (
              <div className="rounded-md border border-line bg-subtle px-4 py-3 font-mono text-xs text-ink">
                {pingResult}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3 text-xs">
              <div className="rounded-md border border-line bg-subtle p-4">
                <div className="text-ink-muted">PostgreSQL Connection</div>
                <div className="mt-1 font-mono text-sm font-semibold text-ink">
                  {healthInfo
                    ? healthInfo.connected
                      ? `Connected (${healthInfo.provider})`
                      : "Unconfigured"
                    : "Checking..."}
                </div>
              </div>
              <div className="rounded-md border border-line bg-subtle p-4">
                <div className="text-ink-muted">Supabase Storage</div>
                <div className="mt-1 font-mono text-sm font-semibold text-ink">
                  {healthInfo?.supabaseStorageConfigured ? "Configured" : "Optional"}
                </div>
              </div>
              <div className="rounded-md border border-line bg-subtle p-4">
                <div className="text-ink-muted">AI Model Key</div>
                <div className="mt-1 font-mono text-sm font-semibold text-ink">
                  {healthInfo?.aiConfigured ? "Configured" : "Deterministic Mode"}
                </div>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {/* Platform — Enterprise Auth/RBAC/SAML + Cloud PostgreSQL Status & Audit Trail */}
      {divisionId === "platform" && (
        <div className="space-y-5">
          <div id="access-control" className="min-w-0">
            <SecurityAccessPanel />
          </div>

          <Panel>
            <PanelHeader
              title="Enterprise Cloud PostgreSQL Status (Neon &amp; Supabase)"
              description="Works with Neon Serverless Postgres, Supabase Postgres, or both simultaneously."
              actions={
                <StatusBadge
                  tone={healthInfo?.connected ? "verified" : "warning"}
                  label={
                    healthInfo?.connected
                      ? `Connected (${healthInfo.provider.toUpperCase()})`
                      : "Pending .env.local"
                  }
                />
              }
            />
            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-start gap-2.5 rounded-md border border-line bg-subtle p-3.5 text-ink-secondary">
                <Database size={18} className="text-[var(--accent-text)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-ink">
                    {healthInfo?.message ?? "Checking /api/health..."}
                  </div>
                  <p className="mt-1">
                    Add your free-tier <strong>Neon</strong> or <strong>Supabase</strong>{" "}
                    <code className="font-mono">DATABASE_URL</code> into{" "}
                    <code className="font-mono">.env.local</code> (template in{" "}
                    <code className="font-mono">.env.example</code>) and run{" "}
                    <code className="font-mono">npm run db:push</code> to initialize all Cloud PostgreSQL tables.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-md border border-line bg-canvas p-4 space-y-2">
                  <div className="font-semibold text-ink text-sm">
                    Active Workspace
                  </div>
                  <div className="text-ink-secondary">
                    {config.workspaceName} ({config.organization})
                  </div>
                  <div className="font-mono text-ink-muted">
                    Operator: {user?.name ?? config.userName} ·{" "}
                    {user?.role ?? config.role}
                  </div>
                </div>
                <div className="rounded-md border border-line bg-canvas p-4 space-y-2">
                  <div className="font-semibold text-ink text-sm">
                    Connected Sources ({config.connectedSources.length})
                  </div>
                  {config.connectedSources.length === 0 ? (
                    <div className="text-ink-muted">
                      No sources attached yet. Configure sources in{" "}
                      <Link href="/onboarding" className="text-[var(--accent-text)] underline">
                        Workspace Setup
                      </Link>
                      .
                    </div>
                  ) : (
                    <ul className="space-y-1 font-mono text-[11px] text-ink-secondary">
                      {config.connectedSources.map((src) => (
                        <li key={src}>{src}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Enterprise Audit Trail (PostgreSQL)"
              description="Recent persisted actions across workspaces, scans, verifications, and workflows."
            />
            <div className="divide-y divide-line-subtle">
              {auditItems.length === 0 ? (
                <div className="px-5 py-6 text-xs text-ink-muted">
                  No cloud PostgreSQL audit logs recorded yet. Connect DATABASE_URL and run{" "}
                  <code className="font-mono">npm run db:push</code> to start recording.
                </div>
              ) : (
                auditItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-ink">{item.division}:</span>{" "}
                      <span className="text-ink-secondary">{item.action}</span>
                    </div>
                    <span className="font-mono text-ink-muted">
                      {item.actor} · {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      )}

      {/* Full Capability Matrix */}
      <Panel>
        <PanelHeader
          title="Division Capabilities"
          description={division.exampleUse}
        />
        <div className="p-5 flex flex-wrap gap-2">
          {division.capabilities.map((cap) => (
            <span
              key={cap}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-subtle px-3 py-1.5 text-xs text-ink"
            >
              {cap}
            </span>
          ))}
        </div>
      </Panel>
    </div>
  );
}
