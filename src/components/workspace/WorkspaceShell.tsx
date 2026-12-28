"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  Buildings,
  CaretDown,
  CaretRight,
  Check,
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
import { DivisionBadge, DivisionIcon } from "@/components/ui/DivisionIcon";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { ThemeToggle } from "@/components/ui/Primitives";
import { CommandPalette } from "./CommandPalette";
import { PlatformManualDrawer } from "./PlatformManualDrawer";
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
      className={`group flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-all duration-150 ease-[var(--ease-out)] active:scale-[0.98] ${
        active
          ? "liquid-glass text-ink font-semibold shadow-[var(--shadow-sm)]"
          : "text-ink-secondary hover:bg-hover/70 hover:text-ink border border-transparent"
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        {collapsed ? (
          <DivisionIcon
            id={id}
            size={18}
            colored
            weight={active ? "fill" : "duotone"}
            className="shrink-0"
          />
        ) : (
          <DivisionBadge id={id} size={15} boxSize="sm" />
        )}
        {!collapsed && <span className="truncate">{label}</span>}
      </span>
      {!collapsed && badge && (
        <span
          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] shrink-0 ${
            active
              ? "bg-[var(--accent-soft)] text-[var(--accent-text)] font-bold"
              : "bg-subtle/80 text-ink-muted"
          }`}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { config, setCommandOpen, setManualOpen } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const flowOrder = ["context", "verify", "workflows", "agents", "developer"];
  const coreDivisions = DIVISIONS.filter((d) => d.tier === "core").sort(
    (a, b) => flowOrder.indexOf(a.id) - flowOrder.indexOf(b.id)
  );
  const secondaryDivisions = DIVISIONS.filter((d) => d.tier !== "core");

  const activeDivision = DIVISIONS.find((d) => pathname === d.href);
  const currentTitle = activeDivision
    ? activeDivision.name
    : "Unified Workspace & Ask NEXORA";

  const closeMobile = () => setMobileOpen(false);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--glass-elevated)] backdrop-blur-xl border-r border-line">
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
              Recommended Flow (1 -&gt; 5)
            </div>
          )}
          <div className="space-y-0.5">
            {coreDivisions.map((division, idx) => (
              <NavLink
                key={division.id}
                href={division.href}
                id={division.id}
                label={division.shortName}
                badge={String(idx + 1)}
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
          href="/workspace/platform"
          onClick={closeMobile}
          className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs text-ink-secondary hover:bg-hover hover:text-ink transition-colors"
          title="Workspace settings, team & security"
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
    <div className="nexora-mesh-bg flex min-h-dvh bg-canvas text-ink overflow-x-clip">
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
          className="fixed inset-0 z-40 flex lg:hidden bg-black/50 backdrop-blur-xs"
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
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-[var(--glass-elevated)] px-4 sm:px-6 backdrop-blur-xl">
          <div className="flex flex-1 items-center gap-2.5 min-w-0 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open division menu"
              className="btn-neon-glow inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl liquid-glass text-ink-secondary hover:text-ink cursor-pointer"
            >
              <List size={18} aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0 overflow-hidden">
              <WorkspaceSwitcher fallbackName={config.workspaceName} />
              <CaretRight size={13} className="text-ink-muted shrink-0" aria-hidden="true" />
              <span className="truncate font-semibold text-ink">{currentTitle}</span>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="btn-fill-center inline-flex h-9 items-center gap-1.5 rounded-xl liquid-glass px-2.5 text-xs font-medium text-ink transition-all active:scale-[0.97] cursor-pointer"
              title="Open interactive NEXORA User Manual & Step-by-Step Flow"
              aria-label="Open user manual and flow guide"
            >
              <BookOpen size={15} className="text-[var(--accent-text)] shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Manual</span>
            </button>
            <NotificationBell />
            <WorkspaceAuthControls />
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="btn-scale-lift inline-flex h-9 items-center gap-2 rounded-xl liquid-glass px-2.5 text-xs text-ink-secondary hover:text-ink active:scale-[0.97] cursor-pointer"
              aria-label="Open global search and command palette"
            >
              <MagnifyingGlass size={15} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              <span className="hidden xl:inline">Search 13 divisions...</span>
              <span className="hidden md:inline xl:hidden">Search</span>
              <kbd className="hidden sm:inline rounded-md border border-line bg-canvas/80 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                Ctrl K
              </kbd>
            </button>
            <ThemeToggle compact />
          </div>
        </header>

        <main id="workspace-main" className="flex-1 min-w-0 px-4 pt-6 pb-24 md:pb-8 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          <div key={user?.workspaceId ?? "default"}>{children}</div>
        </main>
      </div>

      {/* Floating Magnetic Glass Capsule Mobile Navigation Dock (Reel 4 Cyber + Magnetic) */}
      <nav
        aria-label="Quick mobile navigation"
        className="md:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 rounded-full liquid-glass-elevated px-2 py-1.5 max-w-[95vw]"
      >
        {[
          { href: "/workspace", id: "hub", label: "Hub" },
          { href: "/workspace/context", id: "context", label: "Context" },
          { href: "/workspace/developer", id: "developer", label: "Dev" },
          { href: "/workspace/verify", id: "verify", label: "Verify" },
          { href: "/workspace/platform", id: "platform", label: "Account" },
        ].map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-[transform,background-color,color,box-shadow] duration-200 ease-[var(--ease-out)] active:scale-[0.95] select-none touch-manipulation cursor-pointer whitespace-nowrap ${
                active
                  ? "-translate-y-1 bg-[image:var(--accent-gradient)] text-white shadow-[0_8px_20px_rgba(37,99,235,0.4)] ring-2 ring-white/25"
                  : "text-ink-secondary hover:bg-hover/70 hover:text-ink"
              }`}
            >
              <span className="flex items-center gap-1">
                <DivisionIcon id={item.id} size={14} colored={!active} className="shrink-0" />
                <span>{item.label}</span>
              </span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1 h-0.5 w-5 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.95)]"
                />
              )}
            </Link>
          );
        })}
      </nav>

      <CommandPalette />
      <PlatformManualDrawer />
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
  const { user, workspaces } = useAuth();
  if (collapsed) return null;
  const activeWs = workspaces.find((w) => w.id === user?.workspaceId);
  return (
    <div className="min-w-0">
      <div className="truncate font-medium text-ink">
        {activeWs?.name ?? configWorkspaceName}
      </div>
      <div className="truncate text-[11px] text-ink-muted">
        {user?.name ?? configUserName} · {(user?.role ?? "member").toUpperCase()}
      </div>
    </div>
  );
}

function WorkspaceSwitcher({ fallbackName }: { fallbackName: string }) {
  const { user, workspaces, switchWorkspace } = useAuth();
  const [open, setOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const activeWs = workspaces.find((w) => w.id === user?.workspaceId) ?? workspaces[0];
  const label = activeWs?.name ?? fallbackName;

  if (!user || workspaces.length <= 1) {
    return (
      <Link
        href="/workspace"
        className="text-ink-muted hover:text-ink transition-colors min-w-0 truncate max-w-[140px] sm:max-w-[190px]"
      >
        {label}
      </Link>
    );
  }

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-subtle px-2 text-xs font-medium text-ink hover:bg-hover transition-colors cursor-pointer"
      >
        <Buildings size={13} className="text-[var(--accent-text)] shrink-0" aria-hidden="true" />
        <span className="max-w-[140px] truncate">{label}</span>
        <CaretDown size={11} className="text-ink-muted shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-10 z-50 w-64 rounded-md border border-line bg-surface p-1.5 shadow-[var(--shadow-lg)]"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            Switch Workspace ({workspaces.length})
          </div>
          <div className="space-y-0.5">
            {workspaces.map((ws) => {
              const isCurrent = ws.id === user.workspaceId;
              const isBusy = switchingId === ws.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  role="menuitem"
                  disabled={Boolean(switchingId)}
                  onClick={async () => {
                    if (isCurrent) {
                      setOpen(false);
                      return;
                    }
                    setSwitchingId(ws.id);
                    const ok = await switchWorkspace(ws.id);
                    setSwitchingId(null);
                    if (ok) setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-brand-soft text-ink"
                      : "text-ink-secondary hover:bg-hover hover:text-ink"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-ink">{ws.name}</div>
                    <div className="truncate text-[10px] text-ink-muted">
                      {ws.organization || "Workspace"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                      {isBusy ? "..." : ws.role}
                    </span>
                    {isCurrent && (
                      <Check size={13} className="text-[var(--accent-text)]" aria-hidden="true" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Array<{ id: string; title: string; body: string; readAt: string | null }>>([]);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user?.workspaceId) return;
    fetch("/api/platform/notifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { notifications?: typeof items; unreadCount?: number } | null) => {
        if (d) {
          if (Array.isArray(d.notifications)) setItems(d.notifications);
          if (typeof d.unreadCount === "number") setUnread(d.unreadCount);
        }
      })
      .catch(() => {});
  }, [user?.workspaceId]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  if (!user) return null;

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Workspace notifications"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-subtle text-ink-secondary hover:bg-hover hover:text-ink transition-colors cursor-pointer"
      >
        <Bell size={16} aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 font-mono text-[10px] font-semibold text-[var(--accent-primary-fg)]">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 rounded-md border border-line bg-surface p-2 shadow-[var(--shadow-lg)] text-xs">
          <div className="flex items-center justify-between border-b border-line-subtle px-2 py-1.5">
            <span className="font-semibold text-ink">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await fetch("/api/platform/notifications/read-all", { method: "POST" });
                  setUnread(0);
                  setItems((p) => p.map((n) => ({ ...n, readAt: n.readAt ?? "now" })));
                }}
                className="text-[11px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-line-subtle">
            {items.length === 0 ? (
              <div className="p-4 text-center text-ink-muted">No workspace notifications yet.</div>
            ) : (
              items.slice(0, 8).map((n) => (
                <div key={n.id} className={`p-2.5 ${n.readAt ? "opacity-75" : "bg-brand-soft/40"}`}>
                  <div className="font-semibold text-ink">{n.title}</div>
                  <div className="text-ink-secondary mt-0.5">{n.body}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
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
        <span className="hidden xl:inline max-w-[100px] truncate">{user.name}</span>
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
        <span className="hidden xl:inline">Sign Out</span>
      </button>
    </div>
  );
}
