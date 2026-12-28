"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FileCode,
  Lightning,
  MagnifyingGlass,
  Moon,
  Sun,
  X,
} from "@phosphor-icons/react";
import { DIVISIONS } from "@/lib/divisions";
import { DivisionBadge } from "@/components/ui/DivisionIcon";
import { useTheme } from "@/components/ui/ThemeProvider";
import { useWorkspace } from "./WorkspaceProvider";

interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  group: "Navigation" | "Indexed Context" | "Quick Actions";
  href?: string;
  divisionId?: string;
  onSelect?: () => void;
}

export function CommandPalette() {
  const { commandOpen, setCommandOpen } = useWorkspace();
  if (!commandOpen) return null;
  return <CommandPaletteDialog onClose={() => setCommandOpen(false)} />;
}

function CommandPaletteDialog({ onClose }: { onClose: () => void }) {
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [liveDocs, setLiveDocs] = useState<
    Array<{ id: string; title: string; kind: string; division: string; status: string }>
  >([]);
  const [searchResults, setSearchResults] = useState<
    Array<{ type: string; title: string; subtitle: string; href: string }>
  >([]);

  useEffect(() => {
    let active = true;
    fetch("/api/context", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { documents?: Array<{ id: string; title: string; kind: string; division: string; status: string }> } | null) => {
        if (active && data && Array.isArray(data.documents)) {
          setLiveDocs(data.documents);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      fetch(`/api/platform/search?q=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { results?: typeof searchResults } | null) => {
          if (active && d?.results) setSearchResults(d.results);
        })
        .catch(() => {});
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const items: PaletteItem[] = useMemo(() => {
    const navItems: PaletteItem[] = [
      {
        id: "nav-overview",
        title: "Workspace Overview & Ask NEXORA",
        subtitle: "Cross-division command console and activity ledger",
        group: "Navigation",
        href: "/workspace",
        divisionId: "overview",
      },
      ...DIVISIONS.map((d) => ({
        id: `nav-${d.id}`,
        title: `${d.shortName} — ${d.name}`,
        subtitle: d.accentTag,
        group: "Navigation" as const,
        href: d.href,
        divisionId: d.id,
      })),
    ];

    const docItems: PaletteItem[] = liveDocs.map((doc) => ({
      id: `doc-${doc.id}`,
      title: doc.title,
      subtitle: `${doc.kind} · ${doc.division} · ${doc.status}`,
      group: "Indexed Context" as const,
      href: "/workspace/context",
      divisionId: "context",
    }));

    const actions: PaletteItem[] = [
      {
        id: "act-security-sso",
        title: "Open 2FA, Team Roles & SAML 2.0 SSO Controls",
        subtitle: "Manage authenticator, RBAC permissions, and enterprise SSO",
        group: "Quick Actions",
        href: "/workspace/platform#access-control",
      },
      {
        id: "act-scanner",
        title: "Open Developer AI & Artifact Scanner",
        subtitle: "Scan workspace artifacts and run Code Studio, API Tester & JS Sandbox",
        group: "Quick Actions",
        href: "/workspace/developer",
      },
      {
        id: "act-onboarding",
        title: "Workspace Setup & Source Onboarding",
        subtitle: "Configure workspace identity and active divisions",
        group: "Quick Actions",
        href: "/onboarding",
      },
      {
        id: "act-theme",
        title: `Switch to ${theme === "dark" ? "Light" : "Dark"} Theme`,
        subtitle: "Toggle architectural daylight or control room contrast",
        group: "Quick Actions",
        onSelect: () => toggleTheme(),
      },
    ];

    const dbSearchItems: PaletteItem[] = query.trim().length >= 2
      ? searchResults.map((r, i) => ({
          id: `search-${r.type}-${i}`,
          title: r.title,
          subtitle: `${r.type} · ${r.subtitle}`,
          group: "Indexed Context" as const,
          href: r.href,
        }))
      : docItems;

    return [...actions, ...navItems, ...dbSearchItems];
  }, [liveDocs, query, searchResults, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  const safeIndex =
    filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;

  const triggerItem = (item: PaletteItem) => {
    onClose();
    if (item.onSelect) {
      item.onSelect();
    } else if (item.href) {
      router.push(item.href);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) =>
        filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (event.key === "Enter" && filtered[safeIndex]) {
      event.preventDefault();
      triggerItem(filtered[safeIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs px-4 pt-16 sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Global Workspace Search and Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl liquid-glass-elevated"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <MagnifyingGlass
            size={18}
            className="text-[var(--accent-text)] shrink-0"
            aria-hidden="true"
          />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search 13 divisions, files, specs, or quick actions..."
            aria-label="Search divisions, files, and commands"
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search query"
              className="rounded-lg p-1 text-ink-muted hover:bg-hover hover:text-ink cursor-pointer"
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line text-ink-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-ink-muted">
              No matching divisions, indexed files, or actions for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul role="listbox" aria-label="Search results" className="space-y-1">
              {filtered.map((item, index) => {
                const selected = index === safeIndex;
                return (
                  <li key={item.id} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => triggerItem(item)}
                      onMouseEnter={() => setActiveIndex(index)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer ${
                        selected ? "bg-brand-soft text-ink shadow-[var(--shadow-sm)]" : "hover:bg-hover/60 text-ink"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.divisionId ? (
                          <DivisionBadge id={item.divisionId} size={16} boxSize="sm" />
                        ) : (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-ink-secondary">
                            {item.id === "act-theme" ? (
                              theme === "dark" ? (
                                <Sun size={15} aria-hidden="true" />
                              ) : (
                                <Moon size={15} aria-hidden="true" />
                              )
                            ) : item.group === "Indexed Context" ? (
                              <FileCode size={15} aria-hidden="true" />
                            ) : (
                              <Lightning size={15} aria-hidden="true" />
                            )}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-ink">
                            {item.title}
                          </div>
                          <div className="truncate text-xs text-ink-muted">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline rounded-full bg-subtle/85 px-2.5 py-0.5 font-mono text-[11px] text-ink-muted">
                          {item.group}
                        </span>
                        <ArrowRight
                          size={14}
                          className="text-ink-muted"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line-subtle bg-subtle px-4 py-2 text-[11px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono">
                ↑↓
              </kbd>{" "}
              Navigate
            </span>
            <span>
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono">
                Enter
              </kbd>{" "}
              Open
            </span>
          </div>
          <span>
            <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono">
              Esc
            </kbd>{" "}
            Dismiss
          </span>
        </div>
      </div>
    </div>
  );
}
