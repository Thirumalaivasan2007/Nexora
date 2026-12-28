import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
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
            Privacy Policy &amp; Data Governance
          </h1>
          <p className="text-xs text-ink-muted">
            Effective Date: December 2026 · NEXORA Enterprise Intelligence Platform
          </p>
        </div>

        <Panel padded className="p-6 liquid-glass-elevated space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Information We Collect</h2>
            <p>
              When you create an account, verify your email via 6-digit OTP, accept a team
              invitation, or sign in via Google OAuth, GitHub, Microsoft Entra ID, OIDC, or SAML 2.0,
              NEXORA collects your full name, work email address, authentication provider metadata,
              assigned workspace role, and files or prompts you explicitly submit to workspace
              divisions.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. Legal Basis &amp; Purpose (GDPR / Data Protection)</h2>
            <p>
              We process personal data under contractual necessity (operating your authenticated
              workspace), legitimate security interest (preventing abuse, brute-force logins, and
              maintaining audit trails), and explicit consent (optional product communications and
              optional analytics). NEXORA never sells user data or shares it with ad networks.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. Third-Party Subprocessors</h2>
            <p>NEXORA relies on vetted infrastructure subprocessors to operate securely:</p>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li><strong>Supabase (PostgreSQL &amp; Storage):</strong> Encrypted cloud database &amp; artifact storage with Row Level Security blocking unauthenticated REST queries.</li>
              <li><strong>Vercel &amp; Render:</strong> TLS-encrypted frontend edge delivery and Java Spring Boot API compute.</li>
              <li><strong>Google Gemini API:</strong> Document comparison, verification, and assistant inference when triggered by authorized workspace operators.</li>
              <li><strong>Transactional Email / Identity Providers:</strong> Resend/Brevo/SMTP/Apps Script webhook for OTP delivery and Google/GitHub/Microsoft OAuth or SAML IdPs configured by your Admin.</li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">4. Data Security, Retention &amp; Breach Procedure</h2>
            <p>
              Passwords are hashed with scrypt, workspace vault secrets are encrypted using AES-256-GCM,
              and sessions run over HTTP-only signed JWT cookies backed by server revocation.
              One-time OTP codes expire in 10 minutes; auth sessions expire after 7 days; audit logs
              and indexed workspace artifacts remain retained while the workspace is active. In the
              unlikely event of a confirmed personal data breach, affected workspace administrators
              will be notified within 72 hours with remediation steps.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">5. Your Rights, Data Export &amp; Account Deletion</h2>
            <p>
              Authorized users can download a JSON export of their personal profile and membership
              data or permanently delete their account directly inside{" "}
              <Link href="/workspace/platform" className="text-[var(--accent-text)] hover:underline">
                Platform -&gt; Account &amp; Privacy
              </Link>
              . Data Processing Agreement (DPA) requests or privacy inquiries may also be sent to{" "}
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
            <Link href="/terms" className="text-[var(--accent-text)] hover:underline">
              Terms of Service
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
