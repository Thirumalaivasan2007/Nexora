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
    <div className="min-h-dvh flex flex-col items-center justify-center bg-canvas px-4 text-center text-ink">
      <NexoraLogo size={28} />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">
        Something interrupted this view
      </h1>
      <p className="mt-2 max-w-md text-sm text-ink-secondary">
        A recoverable rendering error occurred and was logged to operations telemetry.
        Retry the section or return to the workspace hub.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex h-10 items-center rounded-md bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
        >
          Try again
        </button>
        <Link
          href="/workspace"
          className="inline-flex h-10 items-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-hover transition-colors"
        >
          Back to Workspace
        </Link>
      </div>
    </div>
  );
}
