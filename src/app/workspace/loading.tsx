import React from "react";

export default function WorkspaceLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading workspace">
      <div className="space-y-2">
        <div className="h-7 w-72 rounded-xl bg-subtle/80 backdrop-blur-sm" />
        <div className="h-4 w-96 max-w-full rounded-xl bg-subtle/60 backdrop-blur-sm" />
      </div>
      <div className="h-64 rounded-2xl liquid-glass" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-32 rounded-2xl liquid-glass" />
        <div className="h-32 rounded-2xl liquid-glass" />
        <div className="h-32 rounded-2xl liquid-glass" />
      </div>
    </div>
  );
}
