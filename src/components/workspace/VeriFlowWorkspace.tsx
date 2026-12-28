"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ShieldCheck } from "@phosphor-icons/react";
import { DivisionBadge } from "@/components/ui/DivisionIcon";
import { VerificationClaim } from "@/lib/nexora-data";
import {
  Button,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/Primitives";
import { DivisionGuideBanner } from "./DivisionGuideBanner";

export function VeriFlowWorkspace() {
  const [claims, setClaims] = useState<VerificationClaim[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedId, setSelectedId] = useState<string>("");
  const [draftText, setDraftText] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [dbModeNotice, setDbModeNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/verify", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { persisted?: boolean; claims?: VerificationClaim[] } | null) => {
        if (data?.persisted && Array.isArray(data.claims) && data.claims.length > 0) {
          setClaims(data.claims);
          setSelectedId(data.claims[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    if (statusFilter === "All") return claims;
    return claims.filter((c) => c.status === statusFilter);
  }, [claims, statusFilter]);

  const selected =
    claims.find((c) => c.id === selectedId) ?? filtered[0] ?? claims[0] ?? null;

  const handleAuditDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftText.trim();
    if (!text) return;
    setVerifying(true);
    setDbModeNotice(null);

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claim: text,
          sourceDoc: "Live Workspace Verification",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        persisted?: boolean;
        result?: VerificationClaim;
      };
      if (!res.ok) {
        setDbModeNotice(data.error || `Permission denied (${res.status}).`);
        return;
      }
      if (data.result) {
        const result = data.result;
        setClaims((prev) => [result, ...prev]);
        setSelectedId(result.id);
        setStatusFilter("All");
        setDbModeNotice(
          data.persisted
            ? "Verified against your workspace ContextOS corpus and saved."
            : "Verified against your workspace corpus."
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  const toneForStatus = (status: VerificationClaim["status"]) => {
    switch (status) {
      case "Verified":
        return "verified" as const;
      case "Contradiction":
        return "danger" as const;
      case "Hallucination Risk":
        return "danger" as const;
      case "Missing Req":
        return "warning" as const;
    }
  };

  const verifiedCount = claims.filter((c) => c.status === "Verified").length;
  const riskCount = claims.filter(
    (c) => c.status === "Hallucination Risk" || c.status === "Contradiction"
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <DivisionBadge id="verify" size={22} boxSize="lg" className="mt-0.5" />
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              VeriFlow — Verification &amp; Quality Intelligence
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Evidence verification, hallucination risk scoring, citation checking,
              and requirement-to-code validation against real repository files.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="verified" label={`${verifiedCount} Verified`} />
          <StatusBadge tone="danger" label={`${riskCount} Contradiction / Risk`} />
        </div>
      </div>

      <DivisionGuideBanner
        divisionId="verify"
        onSelectExample={(ex) => setDraftText(ex.value)}
        actionHint="Click Verify Claim below"
      />

      <div className="flex items-start gap-3 rounded-2xl liquid-glass px-4 py-3.5 text-xs text-ink-secondary">
        <ShieldCheck
          size={18}
          className="text-[var(--status-verified)] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p>
          Automated verification checks statements against real files in your workspace and stored ContextOS documents. It flags missing evidence or low keyword overlap honestly.
        </p>
      </div>

      <Panel padded className="liquid-glass-elevated">
        <form onSubmit={handleAuditDraft} className="space-y-3">
          <label
            htmlFor="veriflow-draft"
            className="block text-xs font-semibold text-ink"
          >
            Check Claim or Statement Against Real Workspace Files
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="veriflow-draft"
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="e.g. Verification checks schema tables users and authSessions in src/db/schema.ts"
              className="glass-input h-11 flex-1 rounded-xl px-3.5 text-base sm:text-sm text-ink placeholder:text-ink-muted"
            />
            <Button type="submit" variant="primary" size="md" loading={verifying}>
              Verify Claim
            </Button>
          </div>
          {dbModeNotice && (
            <p className="text-xs text-ink-muted">{dbModeNotice}</p>
          )}
        </form>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-7 min-w-0">
          <PanelHeader
            title="Audited Claims Ledger"
            description="Select any verified claim to inspect matching file citations and rationale."
            actions={
              <select
                aria-label="Filter verification claims"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-md border border-line bg-canvas px-2.5 py-1 text-xs leading-tight text-ink focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="All">All ({claims.length})</option>
                <option value="Verified">Verified</option>
                <option value="Hallucination Risk">Hallucination Risk</option>
                <option value="Contradiction">Contradiction</option>
                <option value="Missing Req">Missing Req</option>
              </select>
            }
          />
          <div className="divide-y divide-line-subtle">
            {filtered.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-ink-muted">
                No claims audited yet. Enter a statement above and click{" "}
                <strong className="text-ink">Verify Claim</strong> to check it against live workspace files.
              </div>
            ) : (
              filtered.map((item) => {
                const active = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full px-5 py-3.5 text-left transition-colors cursor-pointer ${
                      active ? "bg-brand-soft" : "hover:bg-hover"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        tone={toneForStatus(item.status)}
                        label={item.status}
                      />
                      <span className="font-mono text-xs tabular-nums text-ink-muted">
                        Confidence {item.confidence}% · {item.sourceDoc}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-ink">
                      {item.claim}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-5 min-w-0">
          <PanelHeader
            title="Evidence Inspector"
            description={selected ? selected.sourceDoc : "No claim selected"}
            actions={
              selected ? (
                <StatusBadge
                  tone={toneForStatus(selected.status)}
                  label={`${selected.confidence}% confidence`}
                />
              ) : undefined
            }
          />
          {!selected ? (
            <div className="p-6 text-center text-xs text-ink-muted">
              Submit a claim to view real file citations and confidence analysis.
            </div>
          ) : (
            <div className="p-5 space-y-5">
              <div>
                <div className="text-xs font-semibold text-ink-muted mb-1">
                  Evaluated Claim
                </div>
                <p className="text-sm font-medium text-ink leading-relaxed">
                  {selected.claim}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-ink">Confidence Score</span>
                  <span className="font-mono tabular-nums text-ink">
                    {selected.confidence}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-subtle overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-200"
                    style={{
                      width: `${selected.confidence}%`,
                      backgroundColor:
                        selected.confidence >= 80
                          ? "var(--status-verified)"
                          : selected.confidence >= 50
                          ? "var(--status-warning)"
                          : "var(--status-danger)",
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-ink mb-1.5">
                  Source Citation
                </div>
                <div className="rounded border border-line bg-subtle px-3 py-2 font-mono text-xs text-ink break-all">
                  {selected.citation}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-ink mb-1.5">
                  Verification Rationale
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {selected.rationale}
                </p>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
