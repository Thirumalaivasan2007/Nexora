"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { NexoraLogo } from "@/components/ui/NexoraLogo";

export default function ErrorBoundary({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    const message =
      error instanceof Error ? error.message : String(error ?? "Unknown UI error");
    const path = typeof window !== "undefined" ? window.location.pathname : "";
    fetch("/api/health/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message.slice(0, 300), path }),
    }).catch(() => {});
  }, [error]);

  return (
    <div className="nexora-mesh-bg min-h-dvh flex flex-col items-center justify-center bg-canvas px-4 text-center text-ink">
      <div className="w-full max-w-md rounded-2xl liquid-glass-elevated p-7 flex flex-col items-center">
        <NexoraLogo size={28} />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          Something interrupted this view
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          A recoverable rendering error occurred and was logged to operations telemetry.
          Retry the section or return to the workspace hub.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="btn-ripple inline-flex h-10 items-center rounded-xl bg-[image:var(--accent-gradient)] px-4 text-sm font-medium text-white shadow-[0_6px_18px_rgba(37,99,235,0.28)] hover:brightness-110 active:scale-[0.97] transition-all cursor-pointer"
          >
            Try again
          </button>
          <Link
            href="/workspace"
            className="btn-fill-center inline-flex h-10 items-center rounded-xl liquid-glass px-4 text-sm font-medium text-ink transition-all active:scale-[0.97]"
          >
            Back to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
