import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Security & Breach Response Policy",
};

export default function SecurityPolicyPage() {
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
            Data Security, Retention &amp; Incident Response
          </h1>
          <p className="text-xs text-ink-muted">
            Effective Date: December 2026 · NEXORA Enterprise Intelligence Platform
          </p>
        </div>

        <Panel padded className="p-6 liquid-glass-elevated space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Cryptographic &amp; Access Controls</h2>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li><strong>Passwords &amp; Secrets:</strong> Scrypt password hashing (16,384 cost) and AES-256-GCM encrypted workspace secret storage.</li>
              <li><strong>Sessions &amp; Tokens:</strong> HttpOnly, SameSite=Lax, HTTPS-only signed HS256 JWT cookies with PostgreSQL token-ID revocation and automatic session rotation.</li>
              <li><strong>MFA &amp; Invite Shield:</strong> Single-use 10-minute email OTPs, strict 30-second active-bucket TOTP 2FA with anti-replay lock, and inviter OTP authorization.</li>
              <li><strong>Abuse Guards:</strong> Per-email/IP OTP send throttling, 5-attempt failed-password lockout, global API rate limiting, SSRF outbound blocking, and Supabase Row Level Security blocking unauthenticated PostgREST queries.</li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. Automated Retention &amp; Deletion Schedule</h2>
            <p>
              Expired verification OTP records are automatically purged after 24 hours and stale or
              revoked session rows are purged after 30 days via scheduled backend maintenance. User
              accounts deleted through self-service controls immediately revoke active sessions and
              remove user credentials.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. 72-Hour Security Incident &amp; Breach Procedure</h2>
            <p>
              Upon identifying a suspected security incident, NEXORA immediately revokes compromised
              credentials or tokens, isolates affected workspace records, preserves immutable audit logs,
              and notifies impacted Workspace Administrators within 72 hours. Security disclosures can be
              sent directly to{" "}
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
