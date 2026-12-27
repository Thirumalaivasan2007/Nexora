"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { CORE_DIVISION_IDS, DIVISIONS } from "@/lib/divisions";
import { DivisionIcon } from "@/components/ui/DivisionIcon";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Button, Panel, StatusBadge, ThemeToggle } from "@/components/ui/Primitives";
import { useWorkspace } from "@/components/workspace/WorkspaceProvider";

const PRESET_SOURCES = [
  "Product Specs & PRDs",
  "API & Architecture Docs",
  "Security & Compliance Policies",
  "Engineering Knowledge Base",
];

export default function OnboardingPage() {
  const router = useRouter();
  const { config, updateConfig } = useWorkspace();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [workspaceName, setWorkspaceName] = useState(config.workspaceName);
  const [organization, setOrganization] = useState(config.organization);
  const [userName, setUserName] = useState(config.userName);
  const [role, setRole] = useState(config.role);
  const [sources, setSources] = useState<string[]>(config.connectedSources);
  const [customSource, setCustomSource] = useState("");
  const [selectedDivisions, setSelectedDivisions] = useState<string[]>(
    config.activeDivisions
  );
  const [nameError, setNameError] = useState("");
  const [launchLoading, setLaunchLoading] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const toggleSource = (src: string) => {
    setSources((prev) =>
      prev.includes(src) ? prev.filter((item) => item !== src) : [...prev, src]
    );
  };

  const addCustomSource = () => {
    const trimmed = customSource.trim();
    if (!trimmed) return;
    if (!sources.includes(trimmed)) {
      setSources((prev) => [...prev, trimmed]);
    }
    setCustomSource("");
  };

  const toggleDivision = (id: string) => {
    if ((CORE_DIVISION_IDS as readonly string[]).includes(id)) return;
    setSelectedDivisions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleNext = () => {
    if (step === 1) {
      if (!workspaceName.trim()) {
        setNameError("Enter a workspace name to continue.");
        return;
      }
      setNameError("");
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  const handleLaunch = async () => {
    const cleanName = workspaceName.trim() || "NEXORA Workspace";
    const cleanOrg = organization.trim() || "Primary Organization";
    const cleanUser = userName.trim() || "Workspace Owner";
    const cleanRole = role.trim() || "Principal Architect";

    updateConfig({
      workspaceName: cleanName,
      organization: cleanOrg,
      userName: cleanUser,
      role: cleanRole,
      connectedSources: sources,
      activeDivisions: selectedDivisions,
      onboarded: true,
    });

    setLaunchError(null);
    setLaunchLoading(true);
    try {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          organization: cleanOrg,
          operatorName: cleanUser,
          operatorRole: cleanRole,
          connectedSources: sources,
          activeDivisions: selectedDivisions,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setLaunchError(data.error ?? "Unable to save workspace configuration.");
        return;
      }
      router.push("/workspace");
    } catch {
      setLaunchError("Network error while saving workspace configuration.");
    } finally {
      setLaunchLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="Back to NEXORA landing page">
              <NexoraLogo size={24} />
            </Link>
            <span className="text-xs text-ink-muted">Workspace Initialization</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link
              href="/workspace"
              className="text-xs font-medium text-ink-secondary hover:text-ink"
            >
              Skip to workspace
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Configure your NEXORA workspace
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Set up workspace identity, attach initial context sources, and choose
            active divisions. Settings sync directly to your workspace.
          </p>
        </div>

        {/* Sequential Progress Stepper (genuine 3-step flow) */}
        <ol className="mb-8 grid grid-cols-3 gap-3" aria-label="Onboarding steps">
          {[
            { num: 1, title: "Workspace Identity" },
            { num: 2, title: "Connect Sources" },
            { num: 3, title: "Active Divisions" },
          ].map((item) => {
            const current = step === item.num;
            const completed = step > item.num;
            return (
              <li
                key={item.num}
                className={`rounded-md border px-3.5 py-2.5 text-xs transition-colors ${
                  current
                    ? "border-[var(--accent-primary)] bg-surface"
                    : completed
                    ? "border-line bg-subtle"
                    : "border-line-subtle bg-canvas text-ink-muted"
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] ${
                      completed
                        ? "bg-[var(--status-verified)] text-white"
                        : current
                        ? "bg-[var(--accent-primary)] text-white"
                        : "bg-subtle text-ink-muted border border-line"
                    }`}
                  >
                    {completed ? <Check size={11} weight="bold" aria-hidden="true" /> : item.num}
                  </span>
                  <span className={current || completed ? "text-ink" : "text-ink-muted"}>
                    {item.title}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>

        <Panel padded className="space-y-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-ink">Workspace Identity</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Defines the active tenant header and operator attribution across VeriFlow and AgentOS runs.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ws-name"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    Workspace Name *
                  </label>
                  <input
                    id="ws-name"
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    aria-describedby={nameError ? "ws-name-error" : undefined}
                    className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                    placeholder="e.g. Production Platform"
                  />
                  {nameError && (
                    <p id="ws-name-error" className="mt-1 text-xs text-[var(--status-danger)]">
                      {nameError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="ws-org"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    Organization
                  </label>
                  <input
                    id="ws-org"
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                    placeholder="Organization name"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ws-user"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    Operator Name
                  </label>
                  <input
                    id="ws-user"
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    className="h-10 w-full rounded-md border border-line bg-canvas px-3 text-sm text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ws-role"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    Primary Role
                  </label>
                  <select
                    id="ws-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="h-10 w-full rounded-md border border-line bg-canvas px-3 py-1.5 text-sm leading-normal text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    <option value="Principal Architect">Principal Architect</option>
                    <option value="Staff Backend Engineer">Staff Backend Engineer</option>
                    <option value="Product & Operations Lead">Product &amp; Operations Lead</option>
                    <option value="Security & Compliance Lead">Security &amp; Compliance Lead</option>
                    <option value="Research / Student Lead">Research / Student Lead</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Connect Repositories, Documents &amp; Endpoints
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  ContextOS and Developer Intelligence build the cross-division dependency graph from these inputs.
                </p>
              </div>

              <div className="space-y-2">
                {PRESET_SOURCES.map((src) => {
                  const active = sources.includes(src);
                  return (
                    <label
                      key={src}
                      className={`flex items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                        active
                          ? "border-[var(--accent-primary)] bg-brand-soft"
                          : "border-line bg-canvas hover:bg-hover"
                      }`}
                    >
                      <span className="flex items-center gap-3 font-mono text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleSource(src)}
                          className="h-4 w-4 accent-[var(--accent-primary)]"
                        />
                        {src}
                      </span>
                      <StatusBadge
                        tone={active ? "verified" : "neutral"}
                        label={active ? "Attached" : "Available"}
                      />
                    </label>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <label htmlFor="custom-src" className="sr-only">
                  Add custom repository or file URI
                </label>
                <input
                  id="custom-src"
                  type="text"
                  value={customSource}
                  onChange={(e) => setCustomSource(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomSource();
                    }
                  }}
                  placeholder="Add custom repository, file path, or MCP URL..."
                  className="h-9 flex-1 rounded-md border border-line bg-canvas px-3 font-mono text-xs text-ink focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <Button variant="secondary" size="md" onClick={addCustomSource}>
                  <Plus size={14} aria-hidden="true" />
                  <span>Add Source</span>
                </Button>
              </div>

              {sources.filter((s) => !PRESET_SOURCES.includes(s)).length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-line-subtle">
                  {sources
                    .filter((s) => !PRESET_SOURCES.includes(s))
                    .map((custom) => (
                      <div
                        key={custom}
                        className="flex items-center justify-between rounded border border-line bg-subtle px-3 py-1.5 font-mono text-xs"
                      >
                        <span>{custom}</span>
                        <button
                          type="button"
                          onClick={() => toggleSource(custom)}
                          aria-label={`Remove ${custom}`}
                          className="text-ink-muted hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Enable Divisions in Your Workspace
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  The 5 foundational divisions are pinned on; toggle any specialized suites for your team.
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {DIVISIONS.map((div) => {
                  const isCore = (CORE_DIVISION_IDS as readonly string[]).includes(div.id);
                  const enabled = selectedDivisions.includes(div.id);
                  return (
                    <button
                      key={div.id}
                      type="button"
                      onClick={() => toggleDivision(div.id)}
                      disabled={isCore}
                      className={`flex items-start justify-between gap-3 rounded-md border p-3 text-left transition-colors ${
                        enabled
                          ? "border-[var(--accent-primary)] bg-brand-soft"
                          : "border-line bg-canvas hover:bg-hover"
                      } ${isCore ? "cursor-default" : "cursor-pointer"}`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <DivisionIcon
                          id={div.id}
                          size={18}
                          className="mt-0.5 shrink-0 text-[var(--accent-text)]"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink">
                            {div.shortName}
                          </div>
                          <div className="text-[11px] text-ink-muted truncate">
                            {div.name}
                          </div>
                        </div>
                      </div>
                      <StatusBadge
                        tone={isCore ? "verified" : enabled ? "info" : "neutral"}
                        label={isCore ? "Core" : enabled ? "Enabled" : "Off"}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-line-subtle pt-5">
            {step > 1 ? (
              <Button
                variant="secondary"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Previous</span>
              </Button>
            ) : (
              <Link
                href="/"
                className="text-xs font-medium text-ink-muted hover:text-ink"
              >
                Back to overview
              </Link>
            )}

            {launchError && (
              <div role="alert" className="rounded-md border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3.5 py-2 text-xs text-[var(--status-danger)]">
                {launchError}
              </div>
            )}

            {step < 3 ? (
              <Button variant="primary" onClick={handleNext}>
                <span>Continue</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="primary" loading={launchLoading} onClick={handleLaunch}>
                <span>Launch Workspace</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
            )}
          </div>
        </Panel>
      </main>
    </div>
  );
}
