"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowClockwise,
  CheckCircle,
  CloudArrowUp,
  FileText,
  FolderOpen,
  MagnifyingGlass,
  Plus,
  UploadSimple,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { ContextDocument } from "@/lib/nexora-data";
import { DivisionBadge } from "@/components/ui/DivisionIcon";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
  TabStrip,
} from "@/components/ui/Primitives";
import { DivisionGuideBanner } from "./DivisionGuideBanner";

type ContextTab = "graph" | "corpus" | "ask" | "compare";

interface GraphNode {
  id: string;
  label: string;
  category: string;
  summary: string;
  excerpt: string;
  x: number;
  y: number;
}

export function ContextWorkspace() {
  const [tab, setTab] = useState<ContextTab>("corpus");
  const [documents, setDocuments] = useState<ContextDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>("");
  const [docSearch, setDocSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<string>("All");
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState<ContextDocument["kind"]>("Spec");
  const [newContent, setNewContent] = useState("");
  const [ingesting, setIngesting] = useState(false);
  const [scanningRepo, setScanningRepo] = useState(false);
  const [contextNotice, setContextNotice] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [pendingRetryFile, setPendingRetryFile] = useState<File | null>(null);
  const [uploadStage, setUploadStage] = useState<{
    status: "idle" | "uploading" | "complete" | "error";
    fileName: string;
    progress: number;
    message: string;
  }>({ status: "idle", fileName: "", progress: 0, message: "" });
  const [corpusQuestion, setCorpusQuestion] = useState("");
  const [askingAi, setAskingAi] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<{
    answer: string;
    citations: string[];
    model: string;
    aiPowered: boolean;
  } | null>(null);

  const [docAId, setDocAId] = useState("");
  const [docBId, setDocBId] = useState("");
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareResult, setCompareResult] = useState<{
    summary: string;
    similarities: string[];
    differences: string[];
    contradictions: string[];
  } | null>(null);

  useEffect(() => {
    fetch("/api/context", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            persisted?: boolean;
            documents?: Array<{
              id: string;
              title: string;
              kind: ContextDocument["kind"];
              division: string;
              tokenEstimate: number;
              status: ContextDocument["status"];
              summary: string;
              content: string;
              linkedNodes: string[];
              createdAt?: string;
            }>;
          } | null
        ) => {
          if (data?.persisted && Array.isArray(data.documents)) {
            const dbDocs: ContextDocument[] = data.documents.map((d) => ({
              id: d.id,
              title: d.title,
              kind: d.kind,
              division: d.division,
              tokens: d.tokenEstimate,
              updatedAt: d.createdAt
                ? new Date(d.createdAt).toLocaleDateString()
                : "Synced",
              status: d.status,
              summary: d.summary,
              excerpt: d.content.slice(0, 260),
              linkedNodes: d.linkedNodes,
            }));
            setDocuments(dbDocs);
            if (dbDocs[0]) setSelectedDocId(dbDocs[0].id);
          }
        }
      )
      .catch(() => {});
  }, []);

  const graphNodes: GraphNode[] = useMemo(() => {
    const slice = documents.slice(0, 8);
    const cols = 4;
    return slice.map((doc, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        id: doc.id,
        label: doc.title.split("/").pop() ?? doc.title,
        category: doc.kind,
        summary: doc.summary,
        excerpt: doc.excerpt,
        x: 110 + col * 175,
        y: 85 + row * 145,
      };
    });
  }, [documents]);

  const selectedNode =
    graphNodes.find((n) => n.id === selectedDocId) ?? graphNodes[0] ?? null;

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents.filter((doc) => {
      const kindMatch = kindFilter === "All" || doc.kind === kindFilter;
      const textMatch =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.division.toLowerCase().includes(q);
      return kindMatch && textMatch;
    });
  }, [docSearch, documents, kindFilter]);

  const queryMatches = useMemo(() => {
    const q = corpusQuestion.trim().toLowerCase();
    if (!q || documents.length === 0) return [];
    const terms = q.split(/\s+/).filter((t) => t.length > 1);
    return documents
      .map((doc) => {
        const hay = `${doc.title} ${doc.summary} ${doc.excerpt} ${doc.division}`.toLowerCase();
        const score = terms.reduce(
          (acc, term) => acc + (hay.includes(term) ? 1 : 0),
          0
        );
        return { doc, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((item) => item.doc);
  }, [corpusQuestion, documents]);

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const content =
      newContent.trim() ||
      `Indexed ${newKind} artifact: ${title}.`;

    setIngesting(true);
    setContextNotice(null);

    try {
      const res = await fetch("/api/context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          kind: newKind === "PDF" ? "Spec" : newKind,
          division: "Uploaded Context",
          content,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        persisted?: boolean;
        document?: {
          id: string;
          tokenEstimate: number;
          status: ContextDocument["status"];
          summary: string;
        };
      };
      if (res.status === 401 || res.status === 403) {
        setContextNotice(
          data.error || "Permission denied: Admin or Developer role required."
        );
        return;
      }

      const entry: ContextDocument = {
        id: data.document?.id ?? `doc-${Date.now()}`,
        title,
        kind: newKind,
        division: "Uploaded Context",
        tokens:
          data.document?.tokenEstimate ?? Math.max(1, Math.round(content.length / 4)),
        updatedAt: data.persisted ? "Synced" : "Session only",
        status: data.document?.status ?? "Indexed",
        summary: data.document?.summary ?? content.slice(0, 140),
        excerpt: content.slice(0, 260),
        linkedNodes: [],
      };
      setDocuments((prev) => [entry, ...prev]);
      setSelectedDocId(entry.id);
      setNewTitle("");
      setNewContent("");
      setContextNotice(
        data.persisted
          ? `Saved "${title}" to your workspace ContextOS.`
          : `Indexed "${title}" in current session.`
      );
    } finally {
      setIngesting(false);
    }
  };

  const processUploadedFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".pdf") || lower.endsWith(".docx")) {
      setIngesting(true);
      setContextNotice(null);
      setPendingRetryFile(null);
      setUploadStage({
        status: "uploading",
        fileName: file.name,
        progress: 28,
        message: "Preparing document bytes for extraction...",
      });
      const timer1 = window.setTimeout(() => {
        setUploadStage((prev) =>
          prev.status === "uploading"
            ? { ...prev, progress: 68, message: "Extracting text & indexing into ContextOS..." }
            : prev
        );
      }, 320);

      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/context/upload-binary", { method: "POST", body: fd });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          document?: {
            id: string;
            title: string;
            kind: ContextDocument["kind"];
            division: string;
            tokenEstimate: number;
            status: ContextDocument["status"];
            summary: string;
            content: string;
            linkedNodes: string[];
          };
        };
        window.clearTimeout(timer1);
        if (!res.ok || !data.document) {
          const errMsg = data.error ?? "Failed to parse uploaded document.";
          setContextNotice(errMsg);
          setPendingRetryFile(file);
          setUploadStage({
            status: "error",
            fileName: file.name,
            progress: 100,
            message: errMsg,
          });
        } else {
          const d = data.document;
          const entry: ContextDocument = {
            id: d.id,
            title: d.title,
            kind: d.kind,
            division: d.division,
            tokens: d.tokenEstimate,
            updatedAt: "Synced",
            status: d.status,
            summary: d.summary,
            excerpt: d.content.slice(0, 260),
            linkedNodes: d.linkedNodes,
          };
          setDocuments((prev) => [entry, ...prev]);
          setSelectedDocId(entry.id);
          setUploadStage({
            status: "complete",
            fileName: d.title,
            progress: 100,
            message: `Indexed cleanly (${d.tokenEstimate.toLocaleString()} tokens).`,
          });
          setContextNotice(`Parsed & indexed "${d.title}" into ContextOS.`);
        }
      } catch {
        window.clearTimeout(timer1);
        setPendingRetryFile(file);
        setUploadStage({
          status: "error",
          fileName: file.name,
          progress: 100,
          message: "Connection interrupted while uploading. Click Retry.",
        });
      } finally {
        setIngesting(false);
      }
      return;
    }

    const text = await file.text();
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const inferredKind: ContextDocument["kind"] =
      ext === "md" || ext === "txt"
        ? "Spec"
        : ext === "pdf"
        ? "PDF"
        : "Code";
    setNewTitle(file.name);
    setNewKind(inferredKind);
    setNewContent(text.slice(0, 50_000));
    setUploadStage({
      status: "complete",
      fileName: file.name,
      progress: 100,
      message: "Loaded into editor below — click Save to Knowledge Base.",
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
    e.target.value = "";
  };

  const handleScanLocalProject = async () => {
    setScanningRepo(true);
    setContextNotice(null);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persistToContext: false }),
      });
      const data = (await res.json()) as {
        error?: string;
        persisted?: boolean;
        scan?: {
          fileCount: number;
          totalLines: number;
          files: Array<{
            path: string;
            bytes: number;
            summary: string;
            contentPreview: string;
          }>;
        };
      };
      if (!res.ok) {
        setContextNotice(
          data.error || "Permission denied: Admin or Developer role required."
        );
        return;
      }
      if (data.scan) {
        const scannedDocs: ContextDocument[] = data.scan.files.slice(0, 10).map((f) => ({
          id: `scan-${f.path}`,
          title: f.path,
          kind: "Code",
          division: "Workspace Scan",
          tokens: Math.max(1, Math.round(f.bytes / 4)),
          updatedAt: data.persisted ? "Synced" : "Scanned",
          status: "Indexed",
          summary: f.summary,
          excerpt: f.contentPreview,
          linkedNodes: [],
        }));
        setDocuments((prev) => {
          const seen = new Set(prev.map((p) => p.title));
          const merged = [
            ...scannedDocs.filter((d) => !seen.has(d.title)),
            ...prev,
          ];
          return merged;
        });
        if (scannedDocs[0]) setSelectedDocId(scannedDocs[0].id);
        setContextNotice(
          `Analyzed ${data.scan.fileCount} workspace artifacts (${data.scan.totalLines.toLocaleString()} lines).`
        );
      }
    } finally {
      setScanningRepo(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <DivisionBadge id="context" size={22} boxSize="lg" className="mt-0.5" />
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              ContextOS — Context &amp; Knowledge Intelligence
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Upload specs, analyze your workspace knowledge artifacts, inspect document graph nodes, and query persistent memory.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-ink-muted tabular-nums">
          <Button
            size="sm"
            variant="primary"
            loading={scanningRepo}
            onClick={handleScanLocalProject}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span>Analyze Workspace Artifacts</span>
          </Button>
          <span>{documents.length} workspace artifacts</span>
        </div>
      </div>

      <DivisionGuideBanner
        divisionId="context"
        onSelectExample={(ex) => {
          setTab("corpus");
          setNewTitle(ex.extra ?? ex.label);
          setNewKind("Spec");
          setNewContent(ex.value);
        }}
        actionHint="Click Save to Knowledge Base below"
      />

      <TabStrip
        ariaLabel="ContextOS views"
        value={tab}
        onChange={setTab}
        items={[
          { id: "corpus", label: "Saved Files & Upload (PDF/DOCX/Code)", count: documents.length },
          { id: "graph", label: "Document Relationship Graph", count: graphNodes.length },
          { id: "ask", label: "Cross-Document Ask AI" },
          { id: "compare", label: "Compare Docs" },
        ]}
      />

      {tab === "graph" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Panel className="lg:col-span-7 min-w-0 overflow-hidden">
            <PanelHeader
              title="Live Indexed Artifact Map"
              description="Built dynamically from real uploaded files and scanned repository sources."
            />
            {graphNodes.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted space-y-3">
                <p>No files or documents indexed yet.</p>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={scanningRepo}
                  onClick={handleScanLocalProject}
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <span>Analyze Workspace Artifacts</span>
                </Button>
              </div>
            ) : (
              <div className="p-4">
                <div className="rounded-md border border-line bg-canvas p-3 overflow-x-auto">
                  <svg
                    viewBox="0 0 740 310"
                    className="w-full min-w-[580px] h-auto"
                    role="img"
                    aria-label="Live indexed artifacts graph"
                  >
                    {graphNodes.map((node, i) => {
                      const next = graphNodes[i + 1];
                      if (!next) return null;
                      return (
                        <line
                          key={`edge-${node.id}-${next.id}`}
                          x1={node.x}
                          y1={node.y}
                          x2={next.x}
                          y2={next.y}
                          stroke="var(--border-strong)"
                          strokeWidth={1.25}
                          strokeDasharray="4 3"
                        />
                      );
                    })}

                    {graphNodes.map((node) => {
                      const active = node.id === selectedNode?.id;
                      return (
                        <g
                          key={node.id}
                          transform={`translate(${node.x}, ${node.y})`}
                          onClick={() => setSelectedDocId(node.id)}
                          className="cursor-pointer"
                          role="button"
                          tabIndex={0}
                          aria-label={`Select ${node.label}`}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedDocId(node.id);
                            }
                          }}
                        >
                          <rect
                            x={-75}
                            y={-28}
                            width={150}
                            height={56}
                            rx={8}
                            fill="var(--bg-surface)"
                            stroke={
                              active
                                ? "var(--accent-primary)"
                                : "var(--border-strong)"
                            }
                            strokeWidth={active ? 2.2 : 1.2}
                          />
                          <circle
                            cx={-58}
                            cy={-8}
                            r={4}
                            fill="var(--status-verified)"
                          />
                          <text
                            x={-48}
                            y={-4}
                            fontSize="11"
                            fontWeight="600"
                            fill="var(--text-primary)"
                          >
                            {node.label.slice(0, 16)}
                          </text>
                          <text
                            x={-58}
                            y={14}
                            fontSize="10"
                            fill="var(--text-muted)"
                            fontFamily="var(--font-mono)"
                          >
                            {node.category}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            )}
          </Panel>

          <Panel className="lg:col-span-5 min-w-0">
            <PanelHeader
              title={selectedNode ? selectedNode.label : "Artifact Inspector"}
              description={selectedNode ? selectedNode.category : "No artifact selected"}
            />
            {!selectedNode ? (
              <div className="p-6 text-xs text-ink-muted text-center">
                Select an indexed node or upload/scan files to inspect details.
              </div>
            ) : (
              <div className="p-5 space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-ink mb-1">Summary</h3>
                  <p className="text-xs text-ink-secondary">{selectedNode.summary}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-ink mb-1">Excerpt</h3>
                  <pre className="rounded border border-line bg-subtle p-3 font-mono text-[11px] text-ink overflow-x-auto whitespace-pre-wrap break-all">
                    {selectedNode.excerpt}
                  </pre>
                </div>
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "corpus" && (
        <div className="space-y-4">
          <Panel padded>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) {
                  void processUploadedFile(dropped);
                }
              }}
              className={`mb-4 rounded-2xl border border-dashed px-4 py-4 backdrop-blur-md transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[var(--ease-out)] ${
                dragActive
                  ? "border-[var(--accent-primary)] bg-brand-soft scale-[1.005] shadow-[var(--shadow-md)]"
                  : uploadStage.status === "complete"
                  ? "border-[var(--status-verified)]/55 bg-[var(--status-verified-soft)]"
                  : uploadStage.status === "error"
                  ? "border-[var(--status-danger)]/55 bg-[var(--status-danger-soft)]"
                  : "border-line-strong bg-canvas/55 hover:border-[var(--accent-primary)]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`relative overflow-hidden flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border transition-all duration-200 ${
                      uploadStage.status === "complete"
                        ? "border-[var(--status-verified)] bg-surface/90 text-[var(--status-verified)] shadow-[0_0_24px_rgba(16,185,129,0.28)]"
                        : uploadStage.status === "error"
                        ? "border-[var(--status-danger)] bg-surface/90 text-[var(--status-danger)]"
                        : uploadStage.status === "uploading"
                        ? "ring-dashed-orbit border-[var(--accent-primary)] bg-surface/90 backdrop-blur-md text-[var(--accent-text)] shadow-[0_0_22px_rgba(37,99,235,0.26)]"
                        : "liquid-glass text-[var(--accent-text)]"
                    }`}
                  >
                    {uploadStage.status !== "idle" && (
                      <span
                        aria-hidden="true"
                        style={{ transform: `scaleY(${uploadStage.progress / 100})` }}
                        className={`pointer-events-none absolute inset-0 origin-bottom transition-transform duration-300 ease-[var(--ease-out)] ${
                          uploadStage.status === "complete"
                            ? "bg-[var(--status-verified)]/30"
                            : uploadStage.status === "error"
                            ? "bg-[var(--status-danger)]/28"
                            : "bg-gradient-to-t from-blue-500/45 to-cyan-400/25"
                        }`}
                      />
                    )}
                    <span className={`relative z-10 ${uploadStage.status === "uploading" ? "file-pill-travel" : ""}`}>
                      {uploadStage.status === "complete" ? (
                        <CheckCircle size={22} weight="fill" aria-hidden="true" />
                      ) : uploadStage.status === "error" ? (
                        <WarningCircle size={22} weight="fill" aria-hidden="true" />
                      ) : (
                        <CloudArrowUp
                          size={22}
                          weight="duotone"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">
                      {uploadStage.status === "idle"
                        ? "Drag & drop PDF, DOCX, CSV, or code files here"
                        : uploadStage.fileName}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {uploadStage.status === "idle"
                        ? "Files upload securely and extract readable structure into ContextOS."
                        : uploadStage.message}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {uploadStage.status === "error" && pendingRetryFile && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void processUploadedFile(pendingRetryFile)}
                    >
                      <ArrowClockwise size={13} aria-hidden="true" />
                      <span>Retry Upload</span>
                    </Button>
                  )}
                  <label className="btn-fill-center inline-flex h-8 items-center gap-1.5 rounded-lg liquid-glass px-3 text-xs font-medium text-ink cursor-pointer">
                    <UploadSimple size={14} aria-hidden="true" />
                    <span>Browse File</span>
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt,.md,.json,.ts,.tsx,.js,.py,.java,.sql,.csv,.yaml,.yml"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
              {uploadStage.status !== "idle" && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-canvas/80">
                  <div
                    className={`h-full origin-left rounded-full transition-transform duration-300 ease-[var(--ease-out)] ${
                      uploadStage.status === "complete"
                        ? "bg-[var(--status-verified)]"
                        : uploadStage.status === "error"
                        ? "bg-[var(--status-danger)]"
                        : "bg-[var(--accent-primary)]"
                    }`}
                    style={{ transform: `scaleX(${uploadStage.progress / 100})` }}
                  />
                </div>
              )}
            </div>

            <form onSubmit={handleAddDocument} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="new-doc-title"
                    className="block text-xs font-medium text-ink mb-1"
                  >
                    Index New File, Spec, or Code Artifact
                  </label>
                  <input
                    id="new-doc-title"
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Enter document name or upload a file"
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-doc-kind"
                    className="block text-xs font-medium text-ink mb-1"
                  >
                    Artifact Type
                  </label>
                  <select
                    id="new-doc-kind"
                    value={newKind}
                    onChange={(e) =>
                      setNewKind(e.target.value as ContextDocument["kind"])
                    }
                    className="h-9 rounded-md border border-line bg-canvas px-3 py-1 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    <option value="Spec">Spec / Markdown</option>
                    <option value="Code">Code</option>
                    <option value="PDF">PDF</option>
                    <option value="Screenshot">Screenshot</option>
                  </select>
                </div>
                <label className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-hover cursor-pointer">
                  <UploadSimple size={14} aria-hidden="true" />
                  <span>Choose File</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.json,.ts,.tsx,.js,.py,.java,.sql,.csv,.yaml,.yml"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
                <Button type="submit" variant="primary" size="md" loading={ingesting}>
                  <Plus size={14} aria-hidden="true" />
                  <span>Save to Knowledge Base</span>
                </Button>
              </div>

              <div>
                <label
                  htmlFor="new-doc-content"
                  className="block text-xs font-medium text-ink mb-1"
                >
                  Document Content
                </label>
                <textarea
                  id="new-doc-content"
                  rows={3}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Paste architecture notes, SQL schema, API spec, or upload a local file..."
                  className="w-full rounded-md border border-line bg-canvas p-2.5 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              {contextNotice && (
                <p className="text-xs text-ink-muted">{contextNotice}</p>
              )}
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title="Saved Knowledge &amp; Files"
              description="Your uploaded PDFs, Word specs, and scanned workspace documents."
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
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && docSearch) setDocSearch("");
                      }}
                      placeholder="Search files..."
                      aria-label="Search indexed corpus"
                      className="h-8 w-44 rounded-md border border-line bg-canvas pl-8 pr-7 text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    {docSearch && (
                      <button
                        type="button"
                        onClick={() => setDocSearch("")}
                        aria-label="Clear corpus search"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="Filter by artifact kind"
                    value={kindFilter}
                    onChange={(e) => setKindFilter(e.target.value)}
                    className="h-8 rounded-md border border-line bg-canvas px-2.5 text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    <option value="All">All types</option>
                    <option value="PDF">PDF</option>
                    <option value="Code">Code</option>
                    <option value="Spec">Spec</option>
                    <option value="Screenshot">Screenshot</option>
                  </select>
                </div>
              }
            />

            <div className="divide-y divide-line-subtle">
              {filteredDocs.length === 0 ? (
                <div className="px-5 py-10 text-center text-xs text-ink-muted">
                  No artifacts indexed yet. Upload or paste a document above, or click{" "}
                  <strong className="text-ink">Analyze Workspace Artifacts</strong> to inspect artifacts.
                </div>
              ) : (
                filteredDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-2 px-5 py-4 hover:bg-hover/40 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText
                          size={17}
                          className="text-[var(--accent-text)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-ink truncate">
                          {doc.title}
                        </span>
                        <span className="rounded bg-subtle px-2 py-0.5 font-mono text-[11px] text-ink-secondary shrink-0">
                          {doc.kind}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-ink-muted tabular-nums">
                          {doc.tokens.toLocaleString()} tokens · {doc.updatedAt}
                        </span>
                        <StatusBadge tone="verified" label={doc.status} />
                      </div>
                    </div>
                    <p className="text-xs text-ink-secondary">{doc.summary}</p>
                    <div className="rounded border border-line bg-subtle px-3 py-2 font-mono text-xs text-ink-secondary break-all">
                      {doc.excerpt}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      )}

      {tab === "ask" && (
        <Panel>
          <PanelHeader
            title="Cross-Document Search &amp; Retrieval"
            description="Searches across your real uploaded files and scanned repository documents."
          />
          <div className="p-5 space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const q = corpusQuestion.trim();
                if (q.length < 2) return;
                setAskingAi(true);
                try {
                  const res = await fetch("/api/ai/ask", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ prompt: q }),
                  });
                  if (res.ok) {
                    const data = (await res.json()) as {
                      answer?: string;
                      citations?: string[];
                      model?: string;
                      aiPowered?: boolean;
                    };
                    if (data.answer) {
                      setAiAnswer({
                        answer: data.answer,
                        citations: Array.isArray(data.citations) ? data.citations : [],
                        model: data.model ?? "gemini",
                        aiPowered: Boolean(data.aiPowered),
                      });
                    }
                  }
                } finally {
                  setAskingAi(false);
                }
              }}
              className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end"
            >
              <div className="flex-1">
                <label
                  htmlFor="corpus-query"
                  className="block text-xs font-medium text-ink mb-1.5"
                >
                  Ask Project Memory (AI Synthesis + Chunk Search)
                </label>
                <input
                  id="corpus-query"
                  type="text"
                  value={corpusQuestion}
                  onChange={(e) => setCorpusQuestion(e.target.value)}
                  className="h-10 w-full rounded-md border border-line bg-canvas px-3.5 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  placeholder="Ask a question across your workspace docs (e.g. summarize our auth requirements)..."
                />
              </div>
              <Button type="submit" variant="primary" size="md" loading={askingAi}>
                <span>Ask AI</span>
              </Button>
            </form>

            {aiAnswer && (
              <div className="rounded-md border border-[var(--accent-primary)]/40 bg-brand-soft p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {aiAnswer.aiPowered ? "Gemini Workspace Answer" : "Workspace Synthesis"}
                  </span>
                  <StatusBadge tone="verified" label={aiAnswer.model} />
                </div>
                <p className="text-sm text-ink leading-relaxed whitespace-pre-line">
                  {aiAnswer.answer}
                </p>
                {aiAnswer.citations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {aiAnswer.citations.map((cit) => (
                      <span
                        key={cit}
                        className="rounded border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-secondary"
                      >
                        {cit}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {documents.length === 0 ? (
              <div className="rounded border border-dashed border-line p-6 text-center text-xs text-ink-muted">
                No indexed artifacts available yet. Upload or paste a document first.
              </div>
            ) : !corpusQuestion.trim() ? (
              <div className="rounded border border-line bg-subtle p-4 text-xs text-ink-muted">
                Enter search keywords above to rank matching chunks across {documents.length} real indexed files.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-ink-muted">
                  Matching Evidence Chunks ({queryMatches.length})
                </div>
                {queryMatches.length === 0 ? (
                  <div className="text-xs text-ink-muted">
                    No documents matched &ldquo;{corpusQuestion}&rdquo;.
                  </div>
                ) : (
                  queryMatches.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-md border border-line bg-canvas p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">
                          {doc.title}
                        </span>
                        <StatusBadge
                          tone="verified"
                          label={`${doc.kind} · ${doc.status}`}
                        />
                      </div>
                      <p className="text-xs text-ink-secondary">{doc.summary}</p>
                      <div className="rounded border border-line bg-subtle px-3 py-2 font-mono text-xs text-ink break-all">
                        {doc.excerpt}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </Panel>
      )}

      {tab === "compare" && (
        <Panel>
          <PanelHeader
            title="Compare Two Workspace Documents"
            description="Identify differences, similarities, and specification contradictions via Gemini AI."
          />
          <div className="p-5 space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-12 items-end">
              <div className="sm:col-span-5">
                <label className="block font-medium text-ink mb-1">Document A</label>
                <select
                  value={docAId}
                  onChange={(e) => setDocAId(e.target.value)}
                  className="h-9 w-full rounded border border-line bg-canvas px-2.5 text-ink"
                >
                  <option value="">Select first document...</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-5">
                <label className="block font-medium text-ink mb-1">Document B</label>
                <select
                  value={docBId}
                  onChange={(e) => setDocBId(e.target.value)}
                  className="h-9 w-full rounded border border-line bg-canvas px-2.5 text-ink"
                >
                  <option value="">Select second document...</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  loading={comparing}
                  disabled={!docAId || !docBId}
                  onClick={async () => {
                    setComparing(true);
                    setCompareError(null);
                    try {
                      const res = await fetch("/api/context/compare", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ docAId, docBId }),
                      });
                      const d = (await res.json().catch(() => ({}))) as { comparison?: typeof compareResult; error?: string };
                      if (res.ok && d.comparison) {
                        setCompareResult(d.comparison);
                      } else {
                        setCompareError(d.error ?? "Document comparison failed.");
                      }
                    } catch {
                      setCompareError("Comparison request failed.");
                    } finally {
                      setComparing(false);
                    }
                  }}
                  className="w-full"
                >
                  Compare
                </Button>
              </div>
            </div>

            {compareError && (
              <div role="alert" className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-[var(--status-danger)]">
                {compareError}
              </div>
            )}

            {compareResult && (
              <div className="rounded border border-line bg-subtle p-4 space-y-3">
                <p className="text-sm text-ink">{compareResult.summary}</p>
                {compareResult.similarities?.length > 0 && (
                  <div>
                    <div className="font-semibold text-[var(--status-verified)] mb-1">Similarities:</div>
                    <ul className="list-disc pl-5 space-y-0.5 text-ink-secondary">
                      {compareResult.similarities.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
                {compareResult.differences?.length > 0 && (
                  <div>
                    <div className="font-semibold text-[var(--accent-text)] mb-1">Differences:</div>
                    <ul className="list-disc pl-5 space-y-0.5 text-ink-secondary">
                      {compareResult.differences.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
                {compareResult.contradictions?.length > 0 && (
                  <div>
                    <div className="font-semibold text-[var(--status-danger)] mb-1">Contradictions:</div>
                    <ul className="list-disc pl-5 space-y-0.5 text-ink-secondary">
                      {compareResult.contradictions.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
