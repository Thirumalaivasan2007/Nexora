import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Cookie Policy",
};

export default function CookiesPage() {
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
            Cookie &amp; Local Storage Policy
          </h1>
          <p className="text-xs text-ink-muted">
            Effective Date: December 2026 · NEXORA Enterprise Intelligence Platform
          </p>
        </div>

        <Panel padded className="p-6 liquid-glass-elevated space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Strictly Necessary Authentication Cookies</h2>
            <p>
              NEXORA uses HTTP-only, SameSite-protected, HTTPS-secured cookies solely to keep your
              workspace session authenticated and prevent Cross-Site Request Forgery (CSRF):
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li>
                <span className="font-mono text-ink">nexora_session</span> — Signed JWT session token
                linked to a revocable PostgreSQL session ID (7-day expiry).
              </li>
              <li>
                <span className="font-mono text-ink">nexora_mfa_pending</span> — Short-lived (10-minute)
                two-factor challenge cookie while verifying your authenticator app.
              </li>
              <li>
                <span className="font-mono text-ink">nexora_oauth_state</span> — Temporary (10-minute)
                PKCE/state cookie protecting Google, GitHub, Microsoft, and OIDC logins.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. Functional Local Storage</h2>
            <p>
              Browser <span className="font-mono text-ink">localStorage</span> is strictly limited to
              non-sensitive interface preferences such as light/dark theme selection (
              <span className="font-mono text-ink">nexora-theme</span>), workspace layout preferences,
              and your cookie consent choice. No passwords, API keys, or auth tokens are ever stored in{" "}
              <span className="font-mono text-ink">localStorage</span>.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. Privacy-Preserving Performance Telemetry</h2>
            <p>
              When you choose &ldquo;Accept All&rdquo; on our cookie notice, NEXORA enables privacy-preserving
              aggregate Web Vitals metrics via Vercel Analytics without cross-site advertising cookies.
              If you select &ldquo;Essential Only&rdquo;, optional analytics remain inactive.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">4. Managing Cookies</h2>
            <p>
              You may clear cookies or site data anytime in your browser settings. Review our{" "}
              <Link href="/privacy" className="text-[var(--accent-text)] hover:underline">
                Privacy Policy
              </Link>{" "}
              and{" "}
              <Link href="/terms" className="text-[var(--accent-text)] hover:underline">
                Terms of Service
              </Link>{" "}
              for full details.
            </p>
          </section>
        </Panel>
      </main>
    </div>
  );
}
