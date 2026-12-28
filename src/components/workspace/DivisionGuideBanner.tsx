"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CaretDown,
  CaretUp,
  Info,
  Lightning,
} from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { DIVISION_GUIDES, DivisionExample } from "@/lib/division-guides";
import { StatusBadge } from "@/components/ui/Primitives";
import { useWorkspace } from "./WorkspaceProvider";

interface DivisionGuideBannerProps {
  divisionId: string;
  onSelectExample?: (example: DivisionExample) => void;
  actionHint?: string;
}

export function DivisionGuideBanner({
  divisionId,
  onSelectExample,
  actionHint,
}: DivisionGuideBannerProps) {
  const guide = DIVISION_GUIDES[divisionId];
  const { user } = useAuth();
  const { setManualOpen } = useWorkspace();
  const [expanded, setExpanded] = useState(true);
  const [pickedLabel, setPickedLabel] = useState<string | null>(null);

  if (!guide) return null;

  const isViewer = user?.role === "viewer";

  if (!expanded) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl liquid-glass px-4 py-2 text-xs">
        <div className="flex items-center gap-2 text-ink-secondary min-w-0">
          <Info size={15} className="text-[var(--accent-text)] shrink-0" aria-hidden="true" />
          <span className="truncate font-medium text-ink">{guide.headline}</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            <BookOpen size={13} aria-hidden="true" />
            <span>Full Manual</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1 font-medium text-ink hover:underline cursor-pointer"
          >
            <span>Show Guide</span>
            <CaretDown size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Interactive module user guide"
      className="rounded-2xl liquid-glass overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-subtle/45 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen size={15} className="text-[var(--accent-text)] shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-ink truncate">
            Quick Start Guide — {guide.headline}
          </span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 text-xs">
          {isViewer && (
            <StatusBadge tone="warning" label="Viewer: Read-Only Mode" />
          )}
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            Open Full Manual
          </button>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
          >
            <span>Minimize</span>
            <CaretUp size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3.5 text-xs">
        <p className="text-ink-secondary leading-relaxed">{guide.purpose}</p>

        <div className="grid gap-2.5 md:grid-cols-3">
          {guide.steps.map((s, idx) => (
            <div
              key={s.title}
              className="rounded-xl border border-line-subtle bg-canvas/65 backdrop-blur-sm px-3.5 py-2.5 space-y-1"
            >
              <div className="flex items-center gap-2 font-semibold text-ink">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[image:var(--accent-gradient)] font-mono text-[11px] font-bold text-white">
                  {idx + 1}
                </span>
                <span>{s.title}</span>
              </div>
              <p className="text-[11px] text-ink-secondary leading-relaxed">{s.detail}</p>
            </div>
          ))}
        </div>

        {onSelectExample && guide.examples.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1 font-medium text-ink">
              <Lightning size={13} className="text-[var(--accent-text)]" aria-hidden="true" />
              <span>1-Click Starter Inputs:</span>
            </span>
            {guide.examples.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => {
                  onSelectExample(ex);
                  setPickedLabel(ex.label);
                }}
                className="btn-scale-lift btn-fill-center rounded-lg border border-line bg-surface/80 px-2.5 py-1 text-[11px] font-medium text-ink hover:border-[var(--accent-primary)] active:scale-[0.97] transition-all cursor-pointer"
              >
                Try: {ex.label}
              </button>
            ))}
            {pickedLabel && (
              <span className="text-[11px] font-medium text-[var(--status-verified)]">
                Loaded &ldquo;{pickedLabel}&rdquo;{actionHint ? ` — ${actionHint}` : " below."}
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-[11px]">
          <span className="text-ink-muted">
            {isViewer
              ? "As a Viewer you can inspect records and run offline dev tools; Admin or Developer role is needed to save changes."
              : "All inputs save directly to your isolated workspace database."}
          </span>
          <Link
            href={guide.nextStep.href}
            className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline"
          >
            <span>Next Flow: {guide.nextStep.label}</span>
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
