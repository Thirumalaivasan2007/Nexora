import Link from "next/link";
import { NexoraLogo } from "@/components/ui/NexoraLogo";

export default function NotFoundPage() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-canvas px-4 text-center text-ink">
      <NexoraLogo size={28} />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">
        Route not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-ink-secondary">
        This workspace view does not exist or moved. Return to the main hub or
        open one of the 13 active divisions.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/workspace"
          className="inline-flex h-10 items-center rounded-md bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-primary-hover)] transition-colors"
        >
          Go to Workspace
        </Link>
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-hover transition-colors"
        >
          Back Home
        </Link>
      </div>
    </div>
  );
}
