import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Terms of Service",
};

export default function TermsPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Return to NEXORA home">
            <NexoraLogo size={24} />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle compact />
            <Link
              href="/login"
              className="text-xs font-medium text-[var(--accent-text)] hover:underline"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Terms of Service
          </h1>
          <p className="text-xs text-ink-muted">
            Effective Date: December 2026 · NEXORA Enterprise Intelligence Platform
          </p>
        </div>

        <Panel padded className="space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Workspace Access</h2>
            <p>
              Access to NEXORA workspaces is governed by email verification, invited user
              confirmation, and organization role permissions (Admin, Developer, Viewer).
              Users must safeguard their credentials and two-factor recovery codes.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. Acceptable Use</h2>
            <p>
              You agree to use NEXORA divisions solely for authorized engineering, document
              indexing, verification, and workflow execution within your organization, and
              not to upload unlawful material or attempt unauthorized access.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. Contact</h2>
            <p>
              Questions regarding these terms may be sent to{" "}
              <a
                href="mailto:admin.zylron.feastify@gmail.com"
                className="text-[var(--accent-text)] hover:underline"
              >
                admin.zylron.feastify@gmail.com
              </a>
              .
            </p>
          </section>
        </Panel>
      </main>
    </div>
  );
}
