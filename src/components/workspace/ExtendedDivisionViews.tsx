"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { DownloadSimple, Sparkle, UploadSimple } from "@phosphor-icons/react";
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
import { LearningWorkspace } from "./LearningWorkspace";
import { DivisionGuideBanner } from "./DivisionGuideBanner";
import { AccountPrivacyCard } from "./AccountPrivacyCard";
import { PlatformExtensions, SecurityVaultView } from "./SecurityVaultView";
import { CostOpsWorkspace } from "./CostOpsWorkspace";
import {
  BusinessWorkspace,
  DigitalTwinWorkspace,
  ResearchCreationWorkspace,
} from "./BusinessResearchTwinViews";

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

export function ExtendedDivisionView({ divisionId }: { divisionId: string }) {
  const division = getDivisionById(divisionId) ?? DIVISIONS[0];
  const { config } = useWorkspace();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  // Data CSV state
  const [csvName, setCsvName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvBaseline, setCsvBaseline] = useState("");
  const [csvCols, setCsvCols] = useState<CsvCol[]>([]);
  const [csvRowCount, setCsvRowCount] = useState(0);
  const [csvDriftAlerts, setCsvDriftAlerts] = useState<string[]>([]);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [csvAnalyzing, setCsvAnalyzing] = useState(false);

  const [cleanedCsv, setCleanedCsv] = useState<string | null>(null);
  const [cleanedStats, setCleanedStats] = useState<string | null>(null);
  const [dataQuestion, setDataQuestion] = useState("");
  const [dataQueryLoading, setDataQueryLoading] = useState(false);
  const [dataAiResult, setDataAiResult] = useState<{
    answer: string;
    highlights: string[];
    prediction: string;
  } | null>(null);

  // Platform audit logs
  const [auditItems, setAuditItems] = useState<AuditItem[]>([]);

  useEffect(() => {
    if (divisionId === "platform" && isAdmin) {
      fetch("/api/workspace", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { health?: HealthInfo; auditLogs?: AuditItem[] } | null) => {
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
  }, [divisionId, isAdmin]);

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
            ? `Analyzed ${data.analysis.rowCount} rows and saved dataset report to your workspace.`
            : `Analyzed ${data.analysis.rowCount} rows deterministically.`
        );
      }
    } finally {
      setCsvAnalyzing(false);
    }
  };

  const runCsvClean = async () => {
    if (!csvText.trim()) {
      setCsvNotice("Paste or upload CSV data first before cleaning.");
      return;
    }
    const res = await fetch("/api/data/csv/clean", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText }),
    });
    const d = (await res.json()) as {
      cleanedCsv?: string;
      originalRows?: number;
      cleanedRows?: number;
      removedDuplicates?: number;
      error?: string;
    };
    if (res.ok && d.cleanedCsv) {
      setCleanedCsv(d.cleanedCsv);
      setCleanedStats(
        `Cleaned ${d.originalRows} -> ${d.cleanedRows} rows (removed ${d.removedDuplicates} duplicate rows, trimmed whitespace & null markers).`
      );
    } else {
      setCsvNotice(d.error ?? "Unable to clean CSV.");
    }
  };

  const runDataNlQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dataQuestion.trim()) return;
    setDataQueryLoading(true);
    try {
      const res = await fetch("/api/data/csv/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: dataQuestion.trim(), csvText }),
      });
      const d = (await res.json()) as { result?: typeof dataAiResult };
      if (res.ok && d.result) setDataAiResult(d.result);
    } finally {
      setDataQueryLoading(false);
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

      {divisionId === "data" && (
        <DivisionGuideBanner
          divisionId="data"
          onSelectExample={(ex) => {
            setCsvName(ex.extra ?? "sample-saas-orders.csv");
            setCsvText(ex.value);
            setCsvNotice("Sample CSV loaded. Click 'Clean & Deduplicate' or 'Analyze CSV' below.");
          }}
          actionHint="Click Clean & Deduplicate or Analyze CSV below"
        />
      )}
      {(divisionId === "security" ||
        divisionId === "operations" ||
        divisionId === "platform") && (
        <DivisionGuideBanner divisionId={divisionId} />
      )}

      {divisionId === "twin" && <DigitalTwinWorkspace />}
      {divisionId === "security" && <SecurityVaultView />}
      {divisionId === "learning" && <LearningWorkspace />}
      {divisionId === "business" && <BusinessWorkspace />}
      {divisionId === "research" && <ResearchCreationWorkspace />}
      {divisionId === "operations" && <CostOpsWorkspace />}

      {/* Data Intelligence — CSV Quality, Deduplicator, Visual Chart & Natural Language Query */}
      {divisionId === "data" && (
        <div className="space-y-5">
          <Panel padded>
            <form onSubmit={runCsvAnalysis} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Upload, Analyze &amp; Clean Real CSV Datasets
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
                <span className="text-xs text-ink-muted">
                  {csvNotice ?? "Computes null %, duplicates, inferred types, schema drift, and cleans duplicates."}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={runCsvClean}>
                    Clean &amp; Deduplicate
                  </Button>
                  <Button type="submit" variant="primary" size="sm" loading={csvAnalyzing}>
                    Analyze CSV
                  </Button>
                </div>
              </div>
            </form>
          </Panel>

          {cleanedCsv && (
            <Panel padded className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">{cleanedStats}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const blob = new Blob([cleanedCsv], { type: "text/csv" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `cleaned-${csvName || "dataset.csv"}`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <DownloadSimple size={14} aria-hidden="true" />
                  <span>Download Cleaned CSV</span>
                </Button>
              </div>
              <pre className="max-h-40 overflow-auto rounded border border-line bg-canvas p-3 font-mono text-[11px] text-ink">
                {cleanedCsv}
              </pre>
            </Panel>
          )}

          <Panel>
            <PanelHeader
              title="Natural Language Data Query &amp; Predictive Insights"
              description="Ask analytical questions across your uploaded CSV or workspace datasets."
            />
            <div className="p-5 space-y-3 text-xs">
              <form onSubmit={runDataNlQuery} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={dataQuestion}
                  onChange={(e) => setDataQuestion(e.target.value)}
                  placeholder="e.g. Highlight anomalies, null spikes, or projected growth trend in this CSV..."
                  className="h-9 flex-1 rounded border border-line bg-canvas px-3 text-ink"
                />
                <Button type="submit" variant="primary" size="md" loading={dataQueryLoading}>
                  <Sparkle size={14} aria-hidden="true" />
                  <span>Ask Data AI</span>
                </Button>
              </form>
              {dataAiResult && (
                <div className="rounded border border-line bg-subtle p-4 space-y-2">
                  <p className="text-sm text-ink">{dataAiResult.answer}</p>
                  {dataAiResult.highlights?.length > 0 && (
                    <ul className="list-disc pl-5 text-ink-secondary">
                      {dataAiResult.highlights.map((h, i) => <li key={i}>{h}</li>)}
                    </ul>
                  )}
                  <div className="font-mono text-[11px] text-[var(--accent-text)]">
                    Trend Prediction: {dataAiResult.prediction}
                  </div>
                </div>
              )}
            </div>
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
              <div className="space-y-4">
                {/* Visual Null Rate Bars */}
                <div className="px-5 pt-4 space-y-2 text-xs">
                  <div className="font-semibold text-ink">Visual Column Completeness</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {csvCols.map((col) => {
                      const fillPct = Math.max(0, Math.min(100, 100 - col.nullRate));
                      return (
                        <div key={col.name} className="space-y-1">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="text-ink">{col.name}</span>
                            <span className="text-ink-muted">{fillPct.toFixed(1)}% valid</span>
                          </div>
                          <div className="h-2 w-full rounded bg-subtle overflow-hidden">
                            <div
                              className="h-full bg-[var(--accent-primary)]"
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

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
                          <td className="px-4 py-3 font-mono text-ink-muted">{col.inferredType}</td>
                          <td className="px-4 py-3 font-mono tabular-nums">{col.nullRate}%</td>
                          <td className="px-4 py-3 font-mono tabular-nums">{col.duplicateCount}</td>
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
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Platform — Enterprise Auth/RBAC/SAML + Projects, Profile, API Keys, Backup & Audit */}
      {divisionId === "platform" && (
        <div className="space-y-5">
          <div id="access-control" className="min-w-0">
            <SecurityAccessPanel />
          </div>

          <AccountPrivacyCard />

          <PlatformExtensions />

          <Panel>
            <PanelHeader
              title="Workspace Profile &amp; Connected Sources"
              description="Active organization workspace details and attached knowledge sources."
              actions={<StatusBadge tone="verified" label="Isolated Workspace" />}
            />
            <div className="p-5 grid gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-md border border-line bg-canvas p-4 space-y-2">
                <div className="font-semibold text-ink text-sm">Active Workspace</div>
                <div className="text-ink-secondary">
                  {config.workspaceName} ({config.organization})
                </div>
                <div className="font-mono text-ink-muted">
                  Operator: {user?.name ?? config.userName} · {user?.role ?? config.role}
                </div>
              </div>
              <div className="rounded-md border border-line bg-canvas p-4 space-y-2">
                <div className="font-semibold text-ink text-sm">
                  Connected Sources ({config.connectedSources.length})
                </div>
                {config.connectedSources.length === 0 ? (
                  <div className="text-ink-muted">
                    {isAdmin ? (
                      <>
                        No sources attached yet. Configure sources in{" "}
                        <Link href="/onboarding" className="text-[var(--accent-text)] underline">
                          Workspace Setup
                        </Link>
                        .
                      </>
                    ) : (
                      "No sources attached yet. Workspace configuration is managed by Admins."
                    )}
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
          </Panel>

          {isAdmin && (
            <Panel>
              <PanelHeader
                title="Workspace Activity &amp; Audit Log"
                description="Admin-only security, authentication, verification, and operational audit trail."
              />
              <div className="divide-y divide-line-subtle">
                {auditItems.length === 0 ? (
                  <div className="px-5 py-6 text-xs text-ink-muted">
                    No workspace audit events recorded yet.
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
          )}
        </div>
      )}

      {/* Full Capability Matrix */}
      <Panel>
        <PanelHeader title="Division Capabilities" description={division.exampleUse} />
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
