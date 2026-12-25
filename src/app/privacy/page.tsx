import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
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
            Privacy Policy
          </h1>
          <p className="text-xs text-ink-muted">
            Effective Date: December 2026 · NEXORA Enterprise Intelligence Platform
          </p>
        </div>

        <Panel padded className="space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Information We Collect</h2>
            <p>
              When you register, accept a workspace invitation, or sign in via Email OTP,
              Google OAuth, GitHub, Microsoft Entra ID, or SAML 2.0 SSO, NEXORA collects
              your name, work email address, authentication provider identifier, and
              assigned workspace role to provision access.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. How Data Is Used</h2>
            <p>
              Account data is used solely to authenticate your workspace session, enforce
              role-based access controls, deliver one-time verification codes and workspace
              invitations, and store workspace documents, verification claims, and audit logs
              explicitly submitted by authorized team members.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. Data Storage &amp; Security</h2>
            <p>
              Credentials are protected with scrypt password hashing, HTTP-only signed JWT
              session cookies, optional TOTP two-factor authentication, and TLS-encrypted
              PostgreSQL persistence. NEXORA does not sell user data or share data with
              advertising networks.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">4. Contact</h2>
            <p>
              For privacy or data deletion requests, contact the workspace administrator at{" "}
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
