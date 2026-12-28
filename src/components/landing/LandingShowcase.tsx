"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle,
  GitBranch,
  Play,
  SlidersHorizontal,
  Warning,
} from "@phosphor-icons/react";
import { DIVISIONS } from "@/lib/divisions";
import { ASK_SCENARIOS } from "@/lib/nexora-data";
import { useAuth } from "@/components/auth/AuthContext";
import { DivisionIcon } from "@/components/ui/DivisionIcon";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { FallingLeavesToggle } from "@/components/ui/FallingLeavesToggle";
import {
  buttonClassName,
  StatusBadge,
  ThemeToggle,
} from "@/components/ui/Primitives";

export function LandingShowcase() {
  const { user } = useAuth();
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [divisionFilter, setDivisionFilter] = useState<"all" | "core" | "extended">(
    "all"
  );
  const [selectedDivisionId, setSelectedDivisionId] = useState("context");

  const activeScenario = ASK_SCENARIOS[scenarioIndex];
  const activeStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0];

  const visibleDivisions = DIVISIONS.filter((div) => {
    if (divisionFilter === "core") return div.tier === "core";
    if (divisionFilter === "extended") return div.tier !== "core";
    return true;
  });

  const selectedDivision =
    DIVISIONS.find((d) => d.id === selectedDivisionId) ?? DIVISIONS[0];

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      {/* Clean single-row header */}
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-8">
          <Link href="/" aria-label="NEXORA Home" className="shrink-0">
            <NexoraLogo size={26} />
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm text-ink-secondary">
            <a href="#execution-chain" className="hover:text-ink transition-colors">
              Execution Chain
            </a>
            <a href="#divisions" className="hover:text-ink transition-colors">
              13 Divisions
            </a>
            <Link href="/onboarding" className="hover:text-ink transition-colors">
              Workspace Setup
            </Link>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <FallingLeavesToggle />
            <ThemeToggle compact />
            <Link
              href={user ? "/workspace/platform" : "/login"}
              className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-2.5 sm:px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap"
            >
              {user ? `${user.name.split(" ")[0]} (${user.role})` : "Sign In"}
            </Link>
            <Link
              href="/workspace"
              className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--accent-primary)] px-2.5 sm:px-4 text-xs sm:text-sm font-medium text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap"
            >
              <span>
                <span className="hidden sm:inline">Open </span>Workspace
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Viewport — Thesis + Live Interconnected Execution Workbench */}
        <section
          id="execution-chain"
          className="architectural-grid border-b border-line py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-10 lg:px-8">
            <div className="lg:col-span-5 min-w-0 space-y-6">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-[-0.025em] leading-[1.1] text-ink text-balance">
                Universal intelligence and execution platform
              </h1>

              <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-xl">
                Connect project documents, repository architecture, verification checks,
                multi-agent orchestration, and automated pipelines in one shared
                workspace across 13 product divisions.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/workspace"
                  className="btn-border-spin btn-ripple inline-flex h-11 items-center gap-2 rounded-md bg-[var(--accent-primary)] px-5 text-sm font-medium text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.97] transition-[transform,background-color] duration-150 ease-[var(--ease-out)] select-none touch-manipulation shadow-[var(--shadow-sm)]"
                >
                  <span>Open Workspace</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  href="/onboarding"
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-surface px-5 text-sm font-medium text-ink hover:bg-hover transition-colors"
                >
                  <SlidersHorizontal size={16} aria-hidden="true" />
                  <span>Configure Workspace</span>
                </Link>
              </div>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4 border-t border-line pt-5 text-xs">
                <div>
                  <dt className="text-ink-muted">Architecture</dt>
                  <dd className="mt-1 font-semibold text-sm text-ink tabular-nums">
                    13 Divisions
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Core Engine</dt>
                  <dd className="mt-1 font-semibold text-sm text-ink tabular-nums">
                    5 Live Modules
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Command Access</dt>
                  <dd className="mt-1 font-mono text-sm text-ink">
                    Ctrl+K Global
                  </dd>
                </div>
              </dl>
            </div>

            {/* Interactive Product Proof Frame */}
            <div className="lg:col-span-7 min-w-0">
              <div className="rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-md)] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-ink">
                    <GitBranch size={15} className="text-[var(--accent-text)]" aria-hidden="true" />
                    <span>Ask NEXORA — Live Cross-Division Trace</span>
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted">
                    Demo trace · Local state
                  </span>
                </div>

                {/* Scenario Selector */}
                <div className="flex flex-wrap gap-1.5 border-b border-line-subtle px-4 py-2.5 bg-surface">
                  {ASK_SCENARIOS.map((scenario, idx) => {
                    const active = idx === scenarioIndex;
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        onClick={() => {
                          setScenarioIndex(idx);
                          setStepIndex(0);
                        }}
                        className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--accent-primary)] text-white"
                            : "bg-subtle text-ink-secondary hover:bg-hover hover:text-ink"
                        }`}
                      >
                        {scenario.label}
                      </button>
                    );
                  })}
                </div>

                {/* Prompt Bar */}
                <div className="border-b border-line-subtle px-4 py-3 bg-canvas/60">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-ink">
                      &ldquo;{activeScenario.prompt}&rdquo;
                    </p>
                    <StatusBadge
                      tone="info"
                      label={activeScenario.confidenceSummary}
                      className="hidden sm:inline-flex"
                    />
                  </div>
                </div>

                {/* Interactive Spine Steps */}
                <div className="grid sm:grid-cols-12">
                  <div className="sm:col-span-5 min-w-0 border-b sm:border-b-0 sm:border-r border-line-subtle p-3 space-y-1.5">
                    {activeScenario.steps.map((step, idx) => {
                      const active = idx === stepIndex;
                      return (
                        <button
                          key={step.id}
                          type="button"
                          onClick={() => setStepIndex(idx)}
                          className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? "border-[var(--accent-primary)] bg-brand-soft"
                              : "border-transparent hover:bg-hover"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <DivisionIcon
                              id={step.divisionId}
                              size={16}
                              className={
                                active
                                  ? "text-[var(--accent-text)] shrink-0"
                                  : "text-ink-muted shrink-0"
                              }
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-ink">
                                {step.divisionLabel}
                              </div>
                              <div className="font-mono text-[11px] text-ink-muted tabular-nums">
                                {step.durationMs}ms
                              </div>
                            </div>
                          </div>
                          {step.status === "verified" ? (
                            <CheckCircle
                              size={15}
                              weight="fill"
                              className="text-[var(--status-verified)] shrink-0"
                              aria-label="Verified"
                            />
                          ) : (
                            <Warning
                              size={15}
                              weight="fill"
                              className="text-[var(--status-warning)] shrink-0"
                              aria-label="Attention"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Step Inspection Pane */}
                  <div className="sm:col-span-7 min-w-0 p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-muted">
                          {activeStep.divisionLabel} Output
                        </span>
                        <StatusBadge
                          tone={activeStep.status}
                          label={
                            activeStep.status === "verified"
                              ? "Evidence Verified"
                              : activeStep.status === "warning"
                              ? "Finding Flagged"
                              : "Delegated"
                          }
                        />
                      </div>

                      <h2 className="text-base font-semibold text-ink">
                        {activeStep.artifactTitle}
                      </h2>
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        {activeStep.summary}
                      </p>

                      <div className="rounded-md border border-line bg-subtle p-3 font-mono text-xs text-ink leading-relaxed break-words">
                        {activeStep.artifactDetail}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {activeStep.citations.map((cit) => (
                          <span
                            key={cit}
                            className="max-w-full break-all rounded border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-secondary"
                          >
                            {cit}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-line-subtle pt-3">
                      <span className="text-xs text-ink-muted">
                        Inspect full controls in module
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
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive 13-Division Architecture Index */}
        <section id="divisions" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-line">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
                Thirteen divisions under one workspace architecture
              </h2>
              <p className="mt-2 text-sm sm:text-base text-ink-secondary">
                Five core execution engines form the primary daily workbench, connected directly
                with eight specialized intelligence and operations modules.
              </p>
            </div>

            <div className="inline-flex rounded-md border border-line bg-surface p-1">
              {(
                [
                  { id: "all", label: "All 13" },
                  { id: "core", label: "5 Core Engine" },
                  { id: "extended", label: "8 Specialized" },
                ] as const
              ).map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => {
                    setDivisionFilter(filter.id);
                  }}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    divisionFilter === filter.id
                      ? "bg-[var(--accent-primary)] text-white"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Left List */}
            <div className="lg:col-span-6 min-w-0 divide-y divide-line-subtle rounded-lg border border-line bg-surface overflow-hidden">
              {visibleDivisions.map((div) => {
                const selected = div.id === selectedDivision.id;
                return (
                  <button
                    key={div.id}
                    type="button"
                    onClick={() => setSelectedDivisionId(div.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                      selected ? "bg-brand-soft" : "hover:bg-hover"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <DivisionIcon
                        id={div.id}
                        size={18}
                        className={
                          selected
                            ? "text-[var(--accent-text)] shrink-0"
                            : "text-ink-secondary shrink-0"
                        }
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-ink">
                          {div.name}
                        </div>
                        <div className="truncate text-xs text-ink-muted">
                          {div.accentTag} · {div.capabilities.length} capabilities
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {div.tier === "core" && (
                        <StatusBadge tone="info" label="Core" />
                      )}
                      <ArrowRight size={14} className="text-ink-muted" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Inspector Panel */}
            <div className="lg:col-span-6 min-w-0">
              <div className="sticky top-24 rounded-lg border border-line bg-surface p-6 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-md border border-line bg-subtle text-[var(--accent-text)]">
                      <DivisionIcon id={selectedDivision.id} size={22} />
                    </span>
                    <div>
                      <h3 className="text-lg font-semibold text-ink">
                        {selectedDivision.name}
                      </h3>
                      <p className="text-xs text-ink-muted">
                        {selectedDivision.codeName ?? selectedDivision.shortName} ·{" "}
                        {selectedDivision.accentTag}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    tone={selectedDivision.tier === "core" ? "verified" : "neutral"}
                    label={
                      selectedDivision.tier === "core"
                        ? "Core Division"
                        : selectedDivision.tier === "platform"
                        ? "Platform Layer"
                        : "Specialized Module"
                    }
                  />
                </div>

                <p className="text-sm text-ink-secondary leading-relaxed">
                  {selectedDivision.summary}
                </p>

                <div className="rounded-md border border-line bg-subtle p-4">
                  <div className="text-xs font-semibold text-ink">
                    Typical Operator Workflow
                  </div>
                  <p className="mt-1 text-sm text-ink-secondary">
                    {selectedDivision.exampleUse}
                  </p>
                </div>

                <div>
                  <div className="text-xs font-semibold text-ink mb-2.5">
                    Capabilities Included
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDivision.capabilities.map((cap) => (
                      <span
                        key={cap}
                        className="rounded border border-line bg-canvas px-2.5 py-1 text-xs text-ink-secondary"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
                  <Link
                    href={selectedDivision.href}
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-[var(--accent-primary)] px-4 text-sm font-medium text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] transition-colors"
                  >
                    <Play size={14} weight="fill" aria-hidden="true" />
                    <span>Launch {selectedDivision.shortName}</span>
                  </Link>
                  <Link
                    href="/workspace"
                    className="text-xs font-medium text-ink-secondary hover:text-ink hover:underline"
                  >
                    View in unified workspace
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Closing Action Band */}
        <section className="border-t border-line bg-rail py-12">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-xl sm:text-2xl font-semibold text-ink">
                Start with workspace setup or open the live hub directly
              </h2>
              <p className="mt-1.5 text-sm text-ink-secondary">
                Customize your workspace profile, connect initial repositories and specifications,
                and operate all 13 divisions backed by live PostgreSQL and Gemini AI workflows.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/onboarding"
                className={buttonClassName("secondary", "lg")}
              >
                Configure Workspace
              </Link>
              <Link
                href="/workspace"
                className={buttonClassName("primary", "lg")}
              >
                <span>Open Workspace</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <NexoraLogo size={20} />
            <span>Universal Intelligence &amp; Execution Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/workspace" className="hover:text-ink">
              Workspace
            </Link>
            <Link href="/workspace/context" className="hover:text-ink">
              ContextOS
            </Link>
            <Link href="/workspace/developer" className="hover:text-ink">
              Developer
            </Link>
            <Link href="/workspace/verify" className="hover:text-ink">
              VeriFlow
            </Link>
            <Link href="/workspace/agents" className="hover:text-ink">
              AgentOS
            </Link>
            <Link href="/workspace/workflows" className="hover:text-ink">
              FlowPilot
            </Link>
            <Link href="/privacy" className="hover:text-ink">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-ink">
              Terms
            </Link>
            <Link href="/cookies" className="hover:text-ink">
              Cookies
            </Link>
            <Link href="/refund-policy" className="hover:text-ink">
              Refund Policy
            </Link>
            <Link href="/dpa" className="hover:text-ink">
              DPA
            </Link>
            <Link href="/security-policy" className="hover:text-ink">
              Security
            </Link>
            <Link href="/licenses" className="hover:text-ink">
              Licenses
            </Link>
          </div>
        </div>
        <div className="mx-auto mt-3 max-w-7xl px-4 text-[11px] text-ink-muted sm:px-6 lg:px-8">
          Operated by NEXORA Platform · Security &amp; Privacy Contact:{" "}
          <a href="mailto:admin.zylron.feastify@gmail.com" className="hover:text-ink underline">
            admin.zylron.feastify@gmail.com
          </a>
        </div>
      </footer>
    </div>
  );
}
