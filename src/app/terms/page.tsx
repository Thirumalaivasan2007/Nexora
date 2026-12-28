import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Terms of Service",
};

export default function TermsPage() {
  return (
    <div className="nexora-mesh-bg min-h-dvh flex flex-col bg-canvas text-ink overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-line bg-[var(--glass-elevated)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Return to NEXORA home">
            <NexoraLogo size={24} />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle compact />
            <Link
              href="/login"
              className="btn-fill-center rounded-lg liquid-glass px-3 py-1.5 text-xs font-medium text-ink hover:text-[var(--accent-text)]"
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

        <Panel padded className="p-6 liquid-glass-elevated space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Workspace Access &amp; Responsibilities</h2>
            <p>
              Access to NEXORA workspaces is governed by email verification, invited user confirmation,
              and organization role permissions (Admin, Developer, Viewer). You agree to protect your
              password, verification codes, API tokens, and TOTP recovery codes, and never attempt
              to bypass authentication or multi-tenant workspace isolation.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. Acceptable Use &amp; Account Termination</h2>
            <p>
              You agree to use NEXORA divisions solely for lawful engineering, document analysis,
              verification, and workflow automation within your organization. Accounts engaging in
              abusive automation, malware distribution, or unauthorized probing may be rate-limited or
              suspended. Users may delete their own accounts anytime from Platform settings.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. Intellectual Property &amp; Open-Source Notices</h2>
            <p>
              You retain full ownership of documents, code, datasets, and artifacts you upload to your
              workspace. NEXORA platform interfaces, orchestration services, and source architecture remain
              the intellectual property of NEXORA and incorporate permissively licensed open-source
              libraries (Next.js, React, Spring Boot, Phosphor Icons, Tailwind CSS).
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">4. Service Availability &amp; Contact</h2>
            <p>
              AI-assisted outputs and verification scores support human engineering judgment and are
              provided &ldquo;as is&rdquo; without implied commercial warranties beyond statutory rights.
              Questions regarding these terms or billing refunds (see our{" "}
              <Link href="/refund-policy" className="text-[var(--accent-text)] hover:underline">
                Refund Policy
              </Link>
              ) may be directed to{" "}
              <a
                href="mailto:admin.zylron.feastify@gmail.com"
                className="text-[var(--accent-text)] hover:underline"
              >
                admin.zylron.feastify@gmail.com
              </a>
              .
            </p>
          </section>

          <div className="border-t border-line-subtle pt-4 flex flex-wrap gap-4 text-xs">
            <Link href="/privacy" className="text-[var(--accent-text)] hover:underline">
              Privacy Policy
            </Link>
            <Link href="/cookies" className="text-[var(--accent-text)] hover:underline">
              Cookie Policy
            </Link>
            <Link href="/refund-policy" className="text-[var(--accent-text)] hover:underline">
              Refund Policy
            </Link>
          </div>
        </Panel>
      </main>
    </div>
  );
}
