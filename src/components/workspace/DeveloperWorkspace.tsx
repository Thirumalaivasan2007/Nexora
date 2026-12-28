"use client";

import React, { useMemo, useState } from "react";
import { FolderOpen } from "@phosphor-icons/react";
import { DivisionBadge } from "@/components/ui/DivisionIcon";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
  TabStrip,
} from "@/components/ui/Primitives";
import { DivisionGuideBanner } from "./DivisionGuideBanner";

type DevTab = "ai" | "scanner" | "routes" | "api_sandbox" | "sql" | "tools";

interface LiveRepoScan {
  scannedDir: string;
  fileCount: number;
  totalLines: number;
  routeHandlers: string[];
  files: Array<{
    path: string;
    bytes: number;
    lines: number;
    imports: string[];
    summary: string;
  }>;
  secretFindings: Array<{
    severity: string;
    ruleId: string;
    title: string;
    location: string;
  }>;
}

function decodeJwtSegment(segment: string): string {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const normalized = padded + "=".repeat(padLen);
  const json = atob(normalized);
  return JSON.stringify(JSON.parse(json), null, 2);
}

export function DeveloperWorkspace() {
  const [tab, setTab] = useState<DevTab>("scanner");
  const [scanDir, setScanDir] = useState("");
  const [scanCode, setScanCode] = useState("");
  const [scanPersist, setScanPersist] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LiveRepoScan | null>(null);
  const [scanAiSummary, setScanAiSummary] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // AI Dev Studio state
  const [devAiTask, setDevAiTask] = useState("generate");
  const [devLang, setDevLang] = useState("TypeScript");
  const [devTargetLang, setDevTargetLang] = useState("Java 21");
  const [devAiInput, setDevAiInput] = useState("");
  const [devAiLoading, setDevAiLoading] = useState(false);
  const [devAiError, setDevAiError] = useState<string | null>(null);
  const [devAiOutput, setDevAiOutput] = useState<{
    summary?: string;
    code?: string;
    notes?: string[];
    diagram?: string;
  } | null>(null);

  // API Tester + Web Worker JS Sandbox state
  const [apiMethod, setApiMethod] = useState("GET");
  const [apiUrl, setApiUrl] = useState("https://httpbin.org/get");
  const [apiBody, setApiBody] = useState("");
  const [apiTesting, setApiTesting] = useState(false);
  const [apiResult, setApiResult] = useState<{ status?: number; latencyMs?: number; body?: string; error?: string } | null>(null);

  const [jsSandboxCode, setJsSandboxCode] = useState("const items = [10, 20, 30];\nconsole.log('Sum:', items.reduce((a, b) => a + b, 0));");
  const [jsLogs, setJsLogs] = useState<string[]>([]);
  const [jsRunning, setJsRunning] = useState(false);

  const runLiveScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    setScanError(null);
    setScanAiSummary(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: scanDir.trim() || "workspace-snippet.ts",
          code: scanCode,
          persistToContext: scanPersist,
        }),
      });
      const data = (await res.json()) as {
        scan?: LiveRepoScan;
        aiSummary?: string | null;
        error?: string;
      };
      if (!res.ok || !data.scan) {
        setScanError(data.error || "Unable to analyze workspace artifacts.");
      } else {
        setScanResult(data.scan);
        setScanAiSummary(data.aiSummary ?? null);
      }
    } catch {
      setScanError("Request to /api/scan failed.");
    } finally {
      setScanning(false);
    }
  };

  // Real SQL Lint Inspector state
  const [sqlInput, setSqlInput] = useState("");

  // Live utility state (clean empty inputs — zero hardcoded samples)
  const [jwtInput, setJwtInput] = useState("");
  const [jsonInput, setJsonInput] = useState("");
  const [regexPattern, setRegexPattern] = useState("");
  const [regexFlags, setRegexFlags] = useState("i");
  const [regexSample, setRegexSample] = useState("");
  const [base64Plain, setBase64Plain] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sqlDiagnostics = useMemo(() => {
    const raw = sqlInput.trim();
    if (!raw) return [];
    const upper = raw.toUpperCase();
    const notes: Array<{ severity: "warning" | "info" | "verified"; message: string }> = [];
    if (/SELECT\s+\*/i.test(raw)) {
      notes.push({
        severity: "warning",
        message: "SELECT * detected — specify explicit columns to enable covering index scans.",
      });
    }
    if ((upper.includes("UPDATE ") || upper.includes("DELETE ")) && !upper.includes("WHERE ")) {
      notes.push({
        severity: "warning",
        message: "UPDATE or DELETE missing WHERE clause — risks full-table mutation.",
      });
    }
    if (upper.includes("LIKE '%")) {
      notes.push({
        severity: "warning",
        message: "Leading wildcard LIKE '%...' prevents standard B-tree index usage.",
      });
    }
    if (upper.includes("ORDER BY ") && !upper.includes("LIMIT ")) {
      notes.push({
        severity: "info",
        message: "ORDER BY without LIMIT may sort full result sets in memory or disk.",
      });
    }
    if (upper.includes("CREATE INDEX ") && !upper.includes("CONCURRENTLY")) {
      notes.push({
        severity: "warning",
        message: "Consider CREATE INDEX CONCURRENTLY on PostgreSQL to avoid blocking writes.",
      });
    }
    if (notes.length === 0) {
      notes.push({
        severity: "verified",
        message: "No common SQL anti-patterns flagged in static check.",
      });
    }
    return notes;
  }, [sqlInput]);

  const jwtParsed = useMemo(() => {
    const raw = jwtInput.trim();
    if (!raw) return { empty: true as const };
    const parts = raw.split(".");
    if (parts.length < 2) {
      return { error: "Enter a valid 3-part JWT (header.payload.signature)." };
    }
    try {
      const header = decodeJwtSegment(parts[0]);
      const payload = decodeJwtSegment(parts[1]);
      return { header, payload, signature: parts[2] ?? "" };
    } catch {
      return { error: "Unable to Base64Url-decode JWT JSON segments." };
    }
  }, [jwtInput]);

  const jsonResult = useMemo(() => {
    const raw = jsonInput.trim();
    if (!raw) return { empty: true as const, valid: false };
    try {
      const parsed = JSON.parse(raw);
      return {
        valid: true,
        formatted: JSON.stringify(parsed, null, 2),
      };
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : "Invalid JSON",
      };
    }
  }, [jsonInput]);

  const regexMatches = useMemo(() => {
    if (!regexPattern) return { empty: true as const, valid: true, lines: [] };
    try {
      const re = new RegExp(regexPattern, regexFlags);
      return {
        valid: true,
        lines: regexSample
          ? regexSample.split("\n").map((line) => ({
              line,
              matched: re.test(line),
            }))
          : [],
      };
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : "Invalid regex",
        lines: [],
      };
    }
  }, [regexFlags, regexPattern, regexSample]);

  const base64Encoded = useMemo(() => {
    if (!base64Plain) return "";
    try {
      const bytes = new TextEncoder().encode(base64Plain);
      let bin = "";
      bytes.forEach((b) => {
        bin += String.fromCharCode(b);
      });
      return btoa(bin);
    } catch {
      return "";
    }
  }, [base64Plain]);

  const copyText = (id: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <DivisionBadge id="developer" size={22} boxSize="lg" className="mt-0.5" />
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              Developer Intelligence
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Real codebase analyzer, API route handler discovery, SQL anti-pattern linting, and local developer utilities.
            </p>
          </div>
        </div>
        <StatusBadge
          tone={scanResult ? "verified" : "neutral"}
          label={
            scanResult
              ? `${scanResult.fileCount} files scanned · ${scanResult.routeHandlers.length} routes`
              : "Live Workspace Tools"
          }
        />
      </div>

      <DivisionGuideBanner
        divisionId="developer"
        onSelectExample={(ex) => {
          if (ex.label.toLowerCase().includes("sql")) {
            setTab("sql");
            setSqlInput(ex.value);
          } else {
            setTab("ai");
            setDevAiTask("tests");
            setDevAiInput(ex.value);
          }
        }}
        actionHint="Click Run Developer AI or inspect linter output"
      />

      <TabStrip
        ariaLabel="Developer Intelligence views"
        value={tab}
        onChange={setTab}
        items={[
          { id: "ai", label: "AI Code Studio (Gen / Debug / PR / SQL / Tests)" },
          { id: "scanner", label: "Artifact Scanner" },
          {
            id: "routes",
            label: "Routes & Findings",
            count: scanResult
              ? scanResult.routeHandlers.length + scanResult.secretFindings.length
              : undefined,
          },
          { id: "api_sandbox", label: "API Tester & JS Sandbox" },
          { id: "sql", label: "SQL Linter" },
          { id: "tools", label: "JWT / JSON / Regex / Base64" },
        ]}
      />

      {tab === "ai" && (
        <div className="space-y-5">
          <Panel padded>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!devAiInput.trim()) return;
                setDevAiLoading(true);
                setDevAiError(null);
                try {
                  const res = await fetch("/api/dev/ai", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      task: devAiTask,
                      language: devLang,
                      targetLanguage: devTargetLang,
                      input: devAiInput,
                    }),
                  });
                  const d = (await res.json().catch(() => ({}))) as { result?: typeof devAiOutput; error?: string };
                  if (res.ok && d.result) {
                    setDevAiOutput(d.result);
                  } else {
                    setDevAiError(d.error ?? "Developer AI request failed or requires Admin/Developer role.");
                  }
                } catch {
                  setDevAiError("Unable to reach Developer AI service.");
                } finally {
                  setDevAiLoading(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="block font-medium text-ink mb-1">Developer AI Tool</label>
                  <select
                    value={devAiTask}
                    onChange={(e) => setDevAiTask(e.target.value)}
                    className="h-9 w-full rounded border border-line bg-canvas px-2.5 text-ink"
                  >
                    <option value="generate">AI Code Generator</option>
                    <option value="explain">Code Explainer</option>
                    <option value="debug">Code Debugger</option>
                    <option value="refactor">Code Refactoring</option>
                    <option value="convert">Language Converter</option>
                    <option value="pr_review">Pull Request Reviewer</option>
                    <option value="tests">Unit Test Generator</option>
                    <option value="sql">SQL Assistant & Optimizer</option>
                    <option value="schema">Database Schema Designer</option>
                    <option value="openapi">OpenAPI 3.1 Builder</option>
                    <option value="docs">Documentation Generator</option>
                    <option value="git">Git Command Assistant</option>
                    <option value="architecture">Architecture & Mermaid Designer</option>
                    <option value="deploy">Deployment Assistant</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-ink mb-1">Source Language</label>
                  <input
                    type="text"
                    value={devLang}
                    onChange={(e) => setDevLang(e.target.value)}
                    className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
                  />
                </div>
                <div>
                  <label className="block font-medium text-ink mb-1">Target Language (Convert)</label>
                  <input
                    type="text"
                    value={devTargetLang}
                    onChange={(e) => setDevTargetLang(e.target.value)}
                    className="h-9 w-full rounded border border-line bg-canvas px-3 text-ink"
                  />
                </div>
              </div>
              <textarea
                rows={5}
                required
                value={devAiInput}
                onChange={(e) => setDevAiInput(e.target.value)}
                placeholder="Describe what to generate, paste code to review/refactor/test/debug, or paste schema requirements..."
                className="w-full rounded border border-line bg-canvas p-3 font-mono text-ink"
              />
              <Button type="submit" variant="primary" size="md" loading={devAiLoading}>
                <span>Run Developer AI</span>
              </Button>
            </form>
            {devAiError && (
              <div role="alert" className="mt-3 rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-xs text-[var(--status-danger)]">
                {devAiError}
              </div>
            )}
          </Panel>

          {devAiOutput && (
            <Panel>
              <PanelHeader
                title="Developer AI Output"
                actions={
                  (devAiOutput.code || devAiOutput.diagram) ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        const txt = [devAiOutput.code, devAiOutput.diagram].filter(Boolean).join("\n\n");
                        await navigator.clipboard.writeText(txt).catch(() => {});
                        setCopiedId("dev-ai-out");
                        setTimeout(() => setCopiedId(null), 1600);
                      }}
                    >
                      {copiedId === "dev-ai-out" ? "Copied" : "Copy Output"}
                    </Button>
                  ) : undefined
                }
              />
              <div className="p-5 space-y-4 text-xs">
                {devAiOutput.summary && <p className="text-sm text-ink">{devAiOutput.summary}</p>}
                {devAiOutput.code && (
                  <pre className="max-h-80 overflow-auto rounded border border-line bg-canvas p-3 font-mono text-ink">
                    {devAiOutput.code}
                  </pre>
                )}
                {devAiOutput.diagram && (
                  <pre className="max-h-60 overflow-auto rounded border border-line bg-subtle p-3 font-mono text-ink">
                    {devAiOutput.diagram}
                  </pre>
                )}
                {Array.isArray(devAiOutput.notes) && devAiOutput.notes.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-ink-secondary">
                    {devAiOutput.notes.map((n, i) => <li key={i}>{n}</li>)}
                  </ul>
                )}
              </div>
            </Panel>
          )}
        </div>
      )}

      {tab === "api_sandbox" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="API Request Tester" description="Send real public HTTPS requests cleanly." />
            <div className="p-4 space-y-3 text-xs">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setApiTesting(true);
                  try {
                    const res = await fetch("/api/dev/api-test", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ method: apiMethod, url: apiUrl, body: apiBody }),
                    });
                    const d = (await res.json()) as typeof apiResult;
                    setApiResult(d);
                  } finally {
                    setApiTesting(false);
                  }
                }}
                className="space-y-2.5"
              >
                <div className="flex gap-2">
                  <select
                    value={apiMethod}
                    onChange={(e) => setApiMethod(e.target.value)}
                    className="h-9 rounded border border-line bg-canvas px-2 font-mono text-ink"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                  <input
                    type="url"
                    required
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    className="h-9 flex-1 rounded border border-line bg-canvas px-3 font-mono text-ink"
                  />
                </div>
                {apiMethod !== "GET" && (
                  <textarea
                    rows={3}
                    value={apiBody}
                    onChange={(e) => setApiBody(e.target.value)}
                    placeholder='{"key": "value"}'
                    className="w-full rounded border border-line bg-canvas p-2.5 font-mono text-ink"
                  />
                )}
                <Button type="submit" size="sm" variant="primary" loading={apiTesting}>Send Request</Button>
              </form>
              {apiResult && (
                <div className="space-y-2">
                  <StatusBadge
                    tone={apiResult.status && apiResult.status < 400 ? "verified" : "danger"}
                    label={apiResult.error ? "Blocked" : `HTTP ${apiResult.status} · ${apiResult.latencyMs}ms`}
                  />
                  <pre className="max-h-56 overflow-auto rounded border border-line bg-canvas p-3 font-mono text-[11px] text-ink">
                    {apiResult.error ?? apiResult.body}
                  </pre>
                </div>
              )}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Isolated JavaScript Execution Sandbox" description="Runs inside a browser Web Worker (zero DOM/cookie access, 2s timeout)." />
            <div className="p-4 space-y-3 text-xs">
              <textarea
                rows={6}
                value={jsSandboxCode}
                onChange={(e) => setJsSandboxCode(e.target.value)}
                className="w-full rounded border border-line bg-canvas p-3 font-mono text-ink"
              />
              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={jsRunning}
                onClick={() => {
                  setJsRunning(true);
                  setJsLogs([]);
                  const workerSrc = `
                    const out = [];
                    const console = { log: (...a) => out.push(a.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ')) };
                    try {
                      const fn = new Function('console', ${JSON.stringify(jsSandboxCode)});
                      const r = fn(console);
                      if (r !== undefined) out.push('=> ' + String(r));
                      postMessage({ ok: true, logs: out });
                    } catch (err) {
                      postMessage({ ok: false, logs: [...out, 'Error: ' + err.message] });
                    }
                  `;
                  const blob = new Blob([workerSrc], { type: "application/javascript" });
                  const url = URL.createObjectURL(blob);
                  const worker = new Worker(url);
                  const timer = window.setTimeout(() => {
                    worker.terminate();
                    URL.revokeObjectURL(url);
                    setJsLogs(["Execution timed out after 2000ms."]);
                    setJsRunning(false);
                  }, 2000);
                  worker.onmessage = (ev) => {
                    window.clearTimeout(timer);
                    worker.terminate();
                    URL.revokeObjectURL(url);
                    setJsLogs(Array.isArray(ev.data?.logs) ? ev.data.logs : []);
                    setJsRunning(false);
                  };
                }}
              >
                Run in Sandbox
              </Button>
              {jsLogs.length > 0 && (
                <pre className="rounded border border-line bg-canvas p-3 font-mono text-[11px] text-ink">
                  {jsLogs.join("\n")}
                </pre>
              )}
            </div>
          </Panel>
        </div>
      )}

      {tab === "scanner" && (
        <div className="space-y-5">
          <Panel padded>
            <form onSubmit={runLiveScan} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="scan-dir-input"
                    className="block text-xs font-semibold text-ink mb-1"
                  >
                    Artifact Filename (leave code empty below to scan all ContextOS docs in your workspace)
                  </label>
                  <input
                    id="scan-dir-input"
                    type="text"
                    value={scanDir}
                    onChange={(e) => setScanDir(e.target.value)}
                    placeholder="e.g. auth-service.ts"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <Button type="submit" variant="primary" size="md" loading={scanning}>
                  <FolderOpen size={15} aria-hidden="true" />
                  <span>Analyze Workspace</span>
                </Button>
              </div>
              <div>
                <label
                  htmlFor="scan-code-input"
                  className="block text-xs font-medium text-ink-secondary mb-1"
                >
                  Optional Code / Config Snippet to Analyze
                </label>
                <textarea
                  id="scan-code-input"
                  rows={4}
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  placeholder="Paste TypeScript, Java, Python, or config snippet here — or leave empty to scan your existing workspace ContextOS documents."
                  className="w-full rounded-md border border-line bg-canvas p-3 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              {scanCode.trim().length > 0 && (
                <label className="inline-flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scanPersist}
                    onChange={(e) => setScanPersist(e.target.checked)}
                    className="rounded border-line"
                  />
                  <span>Also save analyzed snippet to Workspace ContextOS</span>
                </label>
              )}
            </form>
            {scanError && (
              <p className="mt-2 text-xs text-[var(--status-danger)]">{scanError}</p>
            )}
          </Panel>

          {!scanResult ? (
            <Panel padded className="text-center text-xs text-ink-muted py-10">
              Click <strong className="text-ink">Analyze Workspace</strong> to scan your workspace ContextOS code and technical documents for imports, API endpoints, and secret patterns.
            </Panel>
          ) : (
            <Panel>
              <PanelHeader
                title={`Scanned ${scanResult.scannedDir}`}
                description={`${scanResult.fileCount} files · ${scanResult.totalLines.toLocaleString()} lines · ${scanResult.routeHandlers.length} API Route Handlers`}
                actions={
                  <StatusBadge
                    tone={scanResult.secretFindings.length > 0 ? "danger" : "verified"}
                    label={`${scanResult.secretFindings.length} secret findings`}
                  />
                }
              />
              {scanAiSummary && (
                <div className="border-b border-line bg-brand-soft px-4 py-3 text-xs text-ink">
                  <span className="font-semibold text-[var(--accent-text)]">Gemini Review: </span>
                  {scanAiSummary}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line bg-subtle text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">File Path</th>
                      <th className="px-4 py-2.5 font-medium">Lines</th>
                      <th className="px-4 py-2.5 font-medium">Bytes</th>
                      <th className="px-4 py-2.5 font-medium">Top Imports</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {scanResult.files.slice(0, 30).map((f) => (
                      <tr key={f.path}>
                        <td className="px-4 py-2.5 font-mono font-medium text-ink">
                          {f.path}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-ink-secondary">
                          {f.lines}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-ink-secondary">
                          {f.bytes.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-ink-muted">
                          {f.imports.slice(0, 3).join(", ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>
      )}

      {tab === "routes" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              title="Discovered API Route Handlers"
              description="Extracted directly from real project files via Live Repo Scanner."
            />
            <div className="p-5">
              {!scanResult ? (
                <div className="text-xs text-ink-muted">
                  Run <strong className="text-ink">Analyze Workspace</strong> in Live Repo Scanner to inspect API endpoints across your artifacts.
                </div>
              ) : scanResult.routeHandlers.length === 0 ? (
                <div className="text-xs text-ink-muted">
                  No API route handlers found in {scanResult.scannedDir}.
                </div>
              ) : (
                <ul className="space-y-1.5 font-mono text-xs text-ink">
                  {scanResult.routeHandlers.map((route) => (
                    <li
                      key={route}
                      className="rounded border border-line bg-subtle px-3 py-1.5 break-all"
                    >
                      {route}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Detected Credential / Key Patterns"
              description="Pattern-matched findings from actual scanned source files."
            />
            <div className="p-5">
              {!scanResult ? (
                <div className="text-xs text-ink-muted">
                  Run a real scan first to inspect security findings.
                </div>
              ) : scanResult.secretFindings.length === 0 ? (
                <div className="rounded border border-line bg-subtle p-3 text-xs text-[var(--status-verified)]">
                  0 exposed secret patterns found across {scanResult.fileCount} scanned files.
                </div>
              ) : (
                <div className="space-y-2">
                  {scanResult.secretFindings.map((f, i) => (
                    <div
                      key={`${f.ruleId}-${i}`}
                      className="rounded border border-line bg-canvas p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{f.title}</span>
                        <StatusBadge tone="danger" label={f.severity} />
                      </div>
                      <div className="font-mono text-ink-muted">{f.location}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>
        </div>
      )}

      {tab === "sql" && (
        <Panel padded className="space-y-4">
          <PanelHeader
            title="Real SQL Query Anti-Pattern Analyzer"
            description="Paste any SQL query to check indexing, lock safety, and scan risks deterministically."
          />
          <textarea
            rows={6}
            aria-label="SQL query input"
            value={sqlInput}
            onChange={(e) => setSqlInput(e.target.value)}
            placeholder="Paste SQL query here (e.g. SELECT id, email FROM users WHERE role = 'admin' LIMIT 50;)..."
            className="w-full rounded-md border border-line bg-canvas p-3 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {sqlDiagnostics.length > 0 && (
            <div className="space-y-2">
              {sqlDiagnostics.map((d, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded border border-line bg-subtle px-3 py-2 text-xs text-ink"
                >
                  <StatusBadge
                    tone={d.severity}
                    label={d.severity === "verified" ? "OK" : d.severity.toUpperCase()}
                  />
                  <span>{d.message}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {tab === "tools" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              title="JWT Decoder"
              description="Inspect header and payload claims locally."
            />
            <div className="p-4 space-y-3">
              <label htmlFor="jwt-input" className="sr-only">
                Encoded JWT string
              </label>
              <textarea
                id="jwt-input"
                rows={3}
                value={jwtInput}
                onChange={(e) => setJwtInput(e.target.value)}
                placeholder="Paste a JWT token (header.payload.signature) to decode..."
                className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {"empty" in jwtParsed ? (
                <p className="text-xs text-ink-muted">Waiting for JWT input.</p>
              ) : "error" in jwtParsed ? (
                <div className="rounded border border-[color-mix(in_srgb,var(--status-danger)_30%,transparent)] bg-[var(--status-danger-soft)] p-2.5 text-xs text-[var(--status-danger)]">
                  {jwtParsed.error}
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <pre className="rounded border border-line bg-subtle p-2.5 font-mono text-[11px] text-ink overflow-x-auto">
                    {jwtParsed.header}
                  </pre>
                  <pre className="rounded border border-line bg-subtle p-2.5 font-mono text-[11px] text-ink overflow-x-auto">
                    {jwtParsed.payload}
                  </pre>
                </div>
              )}
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="JSON Formatter & Validator"
              actions={
                <div className="flex items-center gap-2">
                  {"empty" in jsonResult ? null : (
                    <StatusBadge
                      tone={jsonResult.valid ? "verified" : "danger"}
                      label={jsonResult.valid ? "Valid JSON" : "Syntax Error"}
                    />
                  )}
                  {jsonResult.valid && "formatted" in jsonResult && jsonResult.formatted && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setJsonInput(jsonResult.formatted!)}
                    >
                      Prettify
                    </Button>
                  )}
                </div>
              }
            />
            <div className="p-4 space-y-3">
              <label htmlFor="json-input" className="sr-only">
                JSON payload
              </label>
              <textarea
                id="json-input"
                rows={6}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                placeholder='Paste JSON here (e.g. {"key": "value"})...'
                className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {"error" in jsonResult && (
                <p className="text-xs text-[var(--status-danger)] font-mono">
                  {jsonResult.error}
                </p>
              )}
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Regex Tester"
              description="Test validation expressions line by line."
            />
            <div className="p-4 space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Regular expression pattern"
                  value={regexPattern}
                  onChange={(e) => setRegexPattern(e.target.value)}
                  placeholder="Enter regex pattern..."
                  className="h-9 flex-1 rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  aria-label="Regex flags"
                  value={regexFlags}
                  onChange={(e) => setRegexFlags(e.target.value)}
                  className="h-9 w-16 rounded-md border border-line bg-canvas px-2.5 font-mono text-xs text-ink text-center focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <textarea
                rows={3}
                aria-label="Test strings"
                value={regexSample}
                onChange={(e) => setRegexSample(e.target.value)}
                placeholder="Paste lines to test against pattern..."
                className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {!regexMatches.valid ? (
                <p className="text-xs text-[var(--status-danger)] font-mono">
                  {regexMatches.error}
                </p>
              ) : (
                regexMatches.lines.length > 0 && (
                  <div className="space-y-1">
                    {regexMatches.lines.map((entry, idx) => (
                      <div
                        key={`${entry.line}-${idx}`}
                        className="flex items-center justify-between rounded border border-line bg-subtle px-2.5 py-1.5 font-mono text-xs"
                      >
                        <span className="truncate">{entry.line || "(empty)"}</span>
                        <StatusBadge
                          tone={entry.matched ? "verified" : "neutral"}
                          label={entry.matched ? "Match" : "No match"}
                        />
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Base64 Encoder"
              description="UTF-8 safe Base64 conversion."
              actions={
                base64Encoded ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => copyText("b64", base64Encoded)}
                  >
                    <span>{copiedId === "b64" ? "Copied" : "Copy Base64"}</span>
                  </Button>
                ) : undefined
              }
            />
            <div className="p-4 space-y-3">
              <div>
                <label
                  htmlFor="b64-plain"
                  className="block text-xs font-medium text-ink mb-1"
                >
                  Plain Text Input
                </label>
                <textarea
                  id="b64-plain"
                  rows={3}
                  value={base64Plain}
                  onChange={(e) => setBase64Plain(e.target.value)}
                  placeholder="Enter text to encode..."
                  className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <div>
                <div className="text-xs font-medium text-ink mb-1">
                  Encoded Output
                </div>
                <div className="rounded-md border border-line bg-subtle p-2.5 font-mono text-xs text-ink break-all min-h-[2.25rem]">
                  {base64Encoded || "—"}
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
