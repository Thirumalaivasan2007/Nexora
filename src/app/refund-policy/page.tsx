import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
};

export default function RefundPolicyPage() {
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
            Refund &amp; Cancellation Policy
          </h1>
          <p className="text-xs text-ink-muted">
            Effective Date: December 2026 · NEXORA Enterprise Intelligence Platform
          </p>
        </div>

        <Panel padded className="p-6 liquid-glass-elevated space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Workspace Plan Access &amp; Free Evaluation</h2>
            <p>
              NEXORA workspaces can currently be provisioned and evaluated without upfront payment
              card charges during onboarding and pilot deployments. When paid team or enterprise
              subscriptions are enabled on an organization workspace, billing terms and seat counts
              are disclosed before checkout.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. Subscription Cancellations</h2>
            <p>
              Workspace Administrators can cancel recurring paid plans at any time prior to the next
              renewal cycle. Cancellations stop future billing while preserving access until the
              end of the active billing period.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. 14-Day Refund Window</h2>
            <p>
              For newly activated paid subscriptions or accidental duplicate charges, contact billing
              support within 14 calendar days of the transaction date for a full refund review.
              To request a refund or invoice adjustment, email{" "}
              <a
                href="mailto:admin.zylron.feastify@gmail.com"
                className="text-[var(--accent-text)] hover:underline"
              >
                admin.zylron.feastify@gmail.com
              </a>{" "}
              from the Workspace Admin address.
            </p>
          </section>
        </Panel>
      </main>
    </div>
  );
}
