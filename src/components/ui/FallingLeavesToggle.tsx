"use client";

import React, { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Leaf } from "@phosphor-icons/react";
import { FallingLeaves } from "falling-leaves/react";

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

export function FallingLeavesToggle() {
  const [enabled, setEnabled] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  if (reducedMotion) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setEnabled((prev) => !prev)}
        aria-pressed={enabled}
        aria-label={enabled ? "Turn off ambient falling leaves" : "Turn on ambient falling leaves"}
        title={enabled ? "Disable falling leaves animation" : "Enable seasonal falling leaves"}
        className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] select-none touch-manipulation cursor-pointer ${
          enabled
            ? "border-[var(--status-verified)] bg-[var(--status-verified-soft)] text-[var(--status-verified)]"
            : "border-line bg-surface text-ink-secondary hover:bg-hover hover:text-ink"
        }`}
      >
        <Leaf size={15} weight={enabled ? "fill" : "regular"} aria-hidden="true" />
        <span className="hidden sm:inline">Leaves</span>
      </button>

      {enabled &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
          >
            <FallingLeaves
              fullScreen
              count={22}
              opacity={0.7}
              wind={[-0.3, 0.6]}
              shapes={["maple", "ginkgo", "oak", "birch"]}
            />
          </div>,
          document.body
        )}
    </>
  );
}
