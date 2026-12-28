"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle,
  MagnifyingGlass,
  ShieldCheck,
  X,
} from "@phosphor-icons/react";
import { DIVISIONS } from "@/lib/divisions";
import {
  DIVISION_GUIDES,
  MASTER_FLOW_STEPS,
  ROLE_PERMISSION_GUIDE,
} from "@/lib/division-guides";
import { useAuth } from "@/components/auth/AuthContext";
import { DivisionBadge } from "@/components/ui/DivisionIcon";
import { StatusBadge, TabStrip } from "@/components/ui/Primitives";
import { useWorkspace } from "./WorkspaceProvider";

export function PlatformManualDrawer() {
  const { manualOpen, setManualOpen } = useWorkspace();
  const { user } = useAuth();
  const [tab, setTab] = useState<"flow" | "roles" | "directory">("flow");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!manualOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setManualOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [manualOpen, setManualOpen]);

  const filteredDivisions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return DIVISIONS;
    return DIVISIONS.filter((d) => {
      const g = DIVISION_GUIDES[d.id];
      const hay = `${d.name} ${d.shortName} ${d.summary} ${g?.purpose ?? ""} ${d.capabilities.join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [search]);

  if (!manualOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="NEXORA User Manual & Execution Flow"
      onClick={() => setManualOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-2xl flex-col bg-[var(--glass-elevated)] backdrop-blur-2xl border-l border-line shadow-[var(--shadow-lg)]"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4 bg-subtle/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen size={19} className="text-[var(--accent-text)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink truncate">
                NEXORA Interactive Manual &amp; Flow Guide
              </h2>
              <p className="text-xs text-ink-muted truncate">
                Exact end-to-end steps, permissions, and what every division does
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setManualOpen(false)}
            aria-label="Close user manual"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl liquid-glass text-ink-secondary hover:text-ink cursor-pointer"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-line-subtle px-5 py-3">
          <TabStrip
            ariaLabel="Manual sections"
            value={tab}
            onChange={setTab}
            items={[
              { id: "flow", label: "Start-to-Finish Flow (1 -> 5)" },
              { id: "roles", label: "Roles & Access Matrix" },
              { id: "directory", label: "All 13 Tools Guide", count: DIVISIONS.length },
            ]}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {tab === "flow" && (
            <div className="space-y-4">
              <div className="rounded-md border border-line bg-subtle p-3.5 text-ink-secondary leading-relaxed">
                <strong className="text-ink">Recommended Enterprise Sequence:</strong>{" "}
                Upload your company knowledge once in <strong>ContextOS</strong>, then verify claims, automate workflows, inspect code/data/security, and govern your workspace in order. Your current role is{" "}
                <span className="font-mono font-semibold text-ink">
                  {(user?.role ?? "member").toUpperCase()}
                </span>
                .
              </div>

              <div className="space-y-3">
                {MASTER_FLOW_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-lg border border-line bg-canvas p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent-primary)] font-mono text-xs font-bold text-white">
                          {item.step}
                        </span>
                        <span className="text-sm font-semibold text-ink">
                          {item.title}
                        </span>
                      </div>
                      <Link
                        href={item.href}
                        onClick={() => setManualOpen(false)}
                        className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2.5 py-1 font-medium text-[var(--accent-text)] hover:bg-hover transition-colors"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    </div>
                    <p className="text-ink-secondary leading-relaxed pl-8">
                      {item.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "roles" && (
            <div className="space-y-3.5">
              <div className="flex items-center gap-2 rounded-md border border-line bg-subtle p-3 text-ink-secondary">
                <ShieldCheck size={16} className="text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                <span>
                  Every workspace enforces server-side RBAC on every request. Your active role in this workspace:{" "}
                  <strong className="font-mono text-ink">
                    {(user?.role ?? "member").toUpperCase()}
                  </strong>
                </span>
              </div>

              {ROLE_PERMISSION_GUIDE.map((entry) => {
                const isCurrent = user?.role === entry.role;
                return (
                  <div
                    key={entry.role}
                    className={`rounded-lg border p-4 space-y-2.5 ${
                      isCurrent
                        ? "border-[var(--accent-primary)] bg-brand-soft"
                        : "border-line bg-canvas"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">{entry.title}</span>
                      <div className="flex items-center gap-1.5">
                        {isCurrent && <StatusBadge tone="verified" label="Your Active Role" />}
                        <StatusBadge tone={entry.badgeTone} label={entry.role.toUpperCase()} />
                      </div>
                    </div>
                    <p className="text-ink-secondary">{entry.summary}</p>
                    <ul className="space-y-1 pt-1">
                      {entry.permissions.map((p) => (
                        <li key={p} className="flex items-start gap-2 text-ink-secondary">
                          <CheckCircle size={13} className="text-[var(--status-verified)] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "directory" && (
            <div className="space-y-3.5">
              <div className="relative">
                <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter 13 divisions by task (e.g. PDF, CSV, SQL, SAML, slides)..."
                  className="h-9 w-full rounded-md border border-line bg-canvas pl-8 pr-3 text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                {filteredDivisions.map((d) => {
                  const g = DIVISION_GUIDES[d.id];
                  return (
                    <div
                      key={d.id}
                      className="rounded-xl liquid-glass p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DivisionBadge id={d.id} size={15} boxSize="sm" />
                          <span className="font-semibold text-sm text-ink truncate">
                            {d.shortName} — {d.name}
                          </span>
                        </div>
                        <Link
                          href={d.href}
                          onClick={() => setManualOpen(false)}
                          className="btn-fill-center inline-flex items-center gap-1 rounded-lg border border-line bg-surface/80 px-2.5 py-1 font-medium text-[var(--accent-text)] hover:text-ink"
                        >
                          <span>Launch</span>
                          <ArrowRight size={12} aria-hidden="true" />
                        </Link>
                      </div>
                      <p className="text-ink-secondary leading-relaxed">
                        {g?.purpose ?? d.summary}
                      </p>
                      {g?.steps && (
                        <div className="text-[11px] font-mono text-ink-muted">
                          Flow: 1. {g.steps[0].title} -&gt; 2. {g.steps[1].title} -&gt; 3. {g.steps[2].title}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
