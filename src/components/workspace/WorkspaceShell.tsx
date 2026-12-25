"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CaretRight,
  Database,
  List,
  MagnifyingGlass,
  ShieldCheck,
  SidebarSimple,
  SignOut,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { DIVISIONS } from "@/lib/divisions";
import { DivisionIcon } from "@/components/ui/DivisionIcon";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { ThemeToggle } from "@/components/ui/Primitives";
import { CommandPalette } from "./CommandPalette";
import { useWorkspace } from "./WorkspaceProvider";

function NavLink({
  href,
  id,
  label,
  badge,
  active,
  collapsed,
  onNavigate,
}: {
  href: string;
  id: string;
  label: string;
  badge?: string;
  active: boolean;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={`group flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors duration-150 ${
        active
          ? "bg-surface text-ink font-medium shadow-[var(--shadow-sm)] border border-line"
          : "text-ink-secondary hover:bg-hover hover:text-ink border border-transparent"
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <DivisionIcon
          id={id}
          size={17}
          weight={active ? "fill" : "regular"}
          className={active ? "text-[var(--accent-text)] shrink-0" : "shrink-0"}
        />
        {!collapsed && <span className="truncate">{label}</span>}
      </span>
      {!collapsed && badge && (
        <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted shrink-0">
          {badge}
        </span>
      )}
    </Link>
  );
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { config, setCommandOpen } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dbBadge, setDbBadge] = useState<{
    connected: boolean;
    label: string;
  }>({ connected: false, label: "Cloud DB Setup" });

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: { connected?: boolean; provider?: string }) => {
        if (!active) return;
        if (data.connected) {
          const prov =
            data.provider === "neon"
              ? "Neon PG"
              : data.provider === "supabase"
              ? "Supabase PG"
              : "PostgreSQL";
          setDbBadge({ connected: true, label: prov });
        } else {
          setDbBadge({ connected: false, label: "Connect Cloud DB" });
        }
      })
      .catch(() => {
        // Ignore transient health errors
      });
    return () => {
      active = false;
    };
  }, []);

  const coreDivisions = DIVISIONS.filter((d) => d.tier === "core");
  const secondaryDivisions = DIVISIONS.filter((d) => d.tier !== "core");

  const activeDivision = DIVISIONS.find((d) => pathname === d.href);
  const currentTitle = activeDivision
    ? activeDivision.name
    : "Unified Workspace & Ask NEXORA";

  const closeMobile = () => setMobileOpen(false);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-rail border-r border-line">
      <div className="flex h-14 items-center justify-between border-b border-line px-3.5">
        <Link
          href="/"
          className="flex items-center min-w-0 focus-visible:outline-2"
          aria-label="Return to NEXORA home"
        >
          <NexoraLogo size={24} withWordmark={!collapsed} />
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <SidebarSimple size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={closeMobile}
          aria-label="Close navigation menu"
          className="inline-flex lg:hidden h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink cursor-pointer"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        <div className="space-y-1">
          <NavLink
            href="/workspace"
            id="overview"
            label="Workspace Hub"
            active={pathname === "/workspace"}
            collapsed={collapsed}
            onNavigate={closeMobile}
          />
        </div>

        <div>
          {!collapsed && (
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-ink-muted">
              Core Execution Engine
            </div>
          )}
          <div className="space-y-0.5">
            {coreDivisions.map((division) => (
              <NavLink
                key={division.id}
                href={division.href}
                id={division.id}
                label={division.shortName}
                active={pathname === division.href}
                collapsed={collapsed}
                onNavigate={closeMobile}
              />
            ))}
          </div>
        </div>

        <div>
          {!collapsed && (
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-ink-muted">
              All Platform Divisions
            </div>
          )}
          <div className="space-y-0.5">
            {secondaryDivisions.map((division) => (
              <NavLink
                key={division.id}
                href={division.href}
                id={division.id}
                label={division.shortName}
                active={pathname === division.href}
                collapsed={collapsed}
                onNavigate={closeMobile}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-line p-2.5">
        <Link
          href="/onboarding"
          onClick={closeMobile}
          className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs text-ink-secondary hover:bg-hover hover:text-ink transition-colors"
          title="Configure workspace and connected sources"
        >
          <SlidersHorizontal size={16} className="shrink-0" aria-hidden="true" />
          {!collapsed && (
            <SidebarAccountSummary
              collapsed={collapsed}
              configWorkspaceName={config.workspaceName}
              configUserName={config.userName}
            />
          )}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-canvas text-ink">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[var(--accent-primary)] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to workspace content
      </a>

      {/* Desktop persistent sidebar */}
      <aside
        aria-label="NEXORA divisions"
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-dvh">{sidebarContent}</div>
      </aside>

      {/* Mobile / tablet slide-over sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
          onClick={closeMobile}
        >
          <div className="w-72 max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 sm:px-6 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open division menu"
              className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:bg-hover cursor-pointer"
            >
              <List size={18} aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <Link
                href="/workspace"
                className="text-ink-muted hover:text-ink transition-colors shrink-0"
              >
                {config.workspaceName}
              </Link>
              <CaretRight size={13} className="text-ink-muted shrink-0" aria-hidden="true" />
              <span className="truncate font-semibold text-ink">{currentTitle}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <WorkspaceAuthControls />
            <Link
              href="/workspace/platform"
              title="View Cloud PostgreSQL status (Neon / Supabase)"
              className={`hidden md:inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                dbBadge.connected
                  ? "border-[color-mix(in_srgb,var(--status-verified)_35%,transparent)] bg-[var(--status-verified-soft)] text-[var(--status-verified)]"
                  : "border-line bg-subtle text-ink-secondary hover:bg-hover hover:text-ink"
              }`}
            >
              <Database size={14} aria-hidden="true" />
              <span>{dbBadge.label}</span>
            </Link>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex h-9 items-center gap-2.5 rounded-md border border-line bg-subtle px-3 text-xs text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
              aria-label="Open global search and command palette"
            >
              <MagnifyingGlass size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Search 13 divisions, files...</span>
              <kbd className="hidden md:inline rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                Ctrl K
              </kbd>
            </button>
            <ThemeToggle compact />
          </div>
        </header>

        <main id="workspace-main" className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      <CommandPalette />
    </div>
  );
}

function SidebarAccountSummary({
  collapsed,
  configWorkspaceName,
  configUserName,
}: {
  collapsed: boolean;
  configWorkspaceName: string;
  configUserName: string;
}) {
  const { user } = useAuth();
  if (collapsed) return null;
  return (
    <div className="min-w-0">
      <div className="truncate font-medium text-ink">{configWorkspaceName}</div>
      <div className="truncate text-[11px] text-ink-muted">
        {user?.name ?? configUserName} · Setup
      </div>
    </div>
  );
}

function WorkspaceAuthControls() {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/workspace/platform#access-control"
        title={`Signed in as ${user.email} (${user.role})`}
        className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-subtle px-2.5 text-xs font-medium text-ink hover:bg-hover transition-colors"
      >
        <ShieldCheck
          size={14}
          className={
            user.mfaEnabled
              ? "text-[var(--status-verified)]"
              : "text-ink-muted"
          }
          aria-hidden="true"
        />
        <span className="max-w-[110px] truncate">{user.name}</span>
        <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
          {user.role}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => void logout()}
        title="Sign out"
        aria-label="Sign out"
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
      >
        <SignOut size={14} aria-hidden="true" />
        <span className="hidden md:inline">Sign Out</span>
      </button>
    </div>
  );
}
