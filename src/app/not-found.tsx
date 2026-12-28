import Link from "next/link";
import { NexoraLogo } from "@/components/ui/NexoraLogo";

export default function NotFoundPage() {
  return (
    <div className="nexora-mesh-bg min-h-dvh flex flex-col items-center justify-center bg-canvas px-4 text-center text-ink">
      <div className="w-full max-w-md rounded-2xl liquid-glass-elevated p-7 flex flex-col items-center">
        <NexoraLogo size={28} />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          Route not found
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          This workspace view does not exist or moved. Return to the main hub or
          open one of the 13 active divisions.
        </p>
        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/workspace"
            className="btn-ripple inline-flex h-10 items-center rounded-xl bg-[image:var(--accent-gradient)] px-4 text-sm font-medium text-white shadow-[0_6px_18px_rgba(37,99,235,0.28)] hover:brightness-110 active:scale-[0.97] transition-all"
          >
            Go to Workspace
          </Link>
          <Link
            href="/"
            className="btn-fill-center inline-flex h-10 items-center rounded-xl liquid-glass px-4 text-sm font-medium text-ink transition-all active:scale-[0.97]"
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
