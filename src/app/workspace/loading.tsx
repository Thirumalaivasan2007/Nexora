import React from "react";

export default function WorkspaceLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading workspace">
      <div className="space-y-2">
        <div className="h-7 w-72 rounded bg-subtle" />
        <div className="h-4 w-96 max-w-full rounded bg-subtle" />
      </div>
      <div className="h-64 rounded-lg border border-line bg-surface" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-32 rounded-lg border border-line bg-surface" />
        <div className="h-32 rounded-lg border border-line bg-surface" />
        <div className="h-32 rounded-lg border border-line bg-surface" />
      </div>
    </div>
  );
}
