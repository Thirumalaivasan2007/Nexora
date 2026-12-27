"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { ShieldCheck, X } from "@phosphor-icons/react";
import { Analytics } from "@vercel/analytics/react";

const CONSENT_KEY = "nexora-cookie-consent";
const CONSENT_EVENT = "nexora-cookie-consent-change";

type ConsentState = "unset" | "essential" | "all";

function subscribeConsent(cb: () => void) {
  window.addEventListener(CONSENT_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CONSENT_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getConsentSnapshot(): ConsentState {
  try {
    const val = localStorage.getItem(CONSENT_KEY);
    if (val === "essential" || val === "all") return val;
    return "unset";
  } catch {
    return "essential";
  }
}

function getServerConsentSnapshot(): ConsentState {
  return "essential";
}

function saveConsent(choice: "essential" | "all") {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch {}
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

export function CookieConsentBanner() {
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot
  );

  return (
    <>
      {consent === "all" && <Analytics />}

      {consent === "unset" && (
        <aside
          aria-label="Cookie and privacy consent notice"
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-lg border border-line-strong bg-surface/95 backdrop-blur-md p-4 shadow-[var(--shadow-lg)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <ShieldCheck
                size={16}
                weight="duotone"
                className="text-[var(--accent-text)] shrink-0"
                aria-hidden="true"
              />
              <span>Cookie &amp; Privacy Preferences</span>
            </div>
            <button
              type="button"
              onClick={() => saveConsent("essential")}
              aria-label="Use essential cookies only"
              className="rounded p-1 text-ink-muted hover:bg-hover hover:text-ink transition-colors cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-ink-secondary leading-relaxed">
            NEXORA uses strictly necessary HTTP-only cookies for login security. You can also
            enable privacy-preserving Vercel Analytics. Read our{" "}
            <Link href="/cookies" className="text-ink font-medium underline underline-offset-2 hover:text-[var(--accent-text)]">
              Cookie Policy
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-ink font-medium underline underline-offset-2 hover:text-[var(--accent-text)]">
              Privacy Policy
            </Link>
            .
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => saveConsent("essential")}
              className="inline-flex h-8 items-center rounded-md border border-line bg-canvas px-3 text-xs font-medium text-ink hover:bg-hover active:scale-[0.97] transition-[transform,background-color] duration-150 select-none touch-manipulation cursor-pointer"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => saveConsent("all")}
              className="inline-flex h-8 items-center rounded-md bg-[var(--accent-primary)] px-3 text-xs font-medium text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.97] transition-[transform,background-color] duration-150 select-none touch-manipulation cursor-pointer"
            >
              Accept All
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
