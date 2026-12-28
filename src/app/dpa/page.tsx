import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Data Processing Agreement (DPA)",
};

export default function DpaPage() {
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
            Data Processing Agreement (DPA)
          </h1>
          <p className="text-xs text-ink-muted">
            GDPR Article 28 &amp; Enterprise Standard Terms · Effective December 2026
          </p>
        </div>

        <Panel padded className="p-6 liquid-glass-elevated space-y-4 text-sm text-ink-secondary leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">1. Controller &amp; Processor Roles</h2>
            <p>
              For organization workspaces provisioned on NEXORA, your organization acts as the{" "}
              <strong className="text-ink">Data Controller</strong> for uploaded documents, prompts,
              team rosters, and verification artifacts. NEXORA acts as a{" "}
              <strong className="text-ink">Data Processor</strong> processing workspace data solely
              upon documented operator instructions through authenticated workspace sessions.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">2. Subprocessors &amp; International Transfers</h2>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li><strong>Supabase (AWS EU West):</strong> Cloud PostgreSQL tenant isolation &amp; encrypted artifact storage.</li>
              <li><strong>Vercel Edge Network:</strong> Frontend TLS termination &amp; static asset delivery.</li>
              <li><strong>Render Cloud Compute:</strong> Java Spring Boot API processing container.</li>
              <li><strong>Google Gemini API:</strong> Ephemeral inference requests triggered explicitly by workspace users.</li>
              <li><strong>Transactional Mail &amp; SSO Providers:</strong> Resend/Brevo/Apps Script webhook &amp; customer-configured OAuth/SAML IdPs.</li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">3. Confidentiality, Security &amp; Breach Notification</h2>
            <p>
              NEXORA isolates every organization using PostgreSQL <span className="font-mono text-ink">workspace_id</span>{" "}
              tenant boundaries, scrypt password hashing, AES-256-GCM vault secret encryption, and
              automated 24-hour OTP / 30-day stale-session retention cleanup. Verified personal data
              breaches affecting workspace data will be communicated to the Workspace Admin within
              72 hours.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">4. Executed DPA &amp; Data Subject Assistance</h2>
            <p>
              Users may export personal records or permanently delete accounts from{" "}
              <Link href="/workspace/platform" className="text-[var(--accent-text)] hover:underline">
                Platform -&gt; Account &amp; Privacy
              </Link>
              . For a countersigned enterprise DPA PDF, email{" "}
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
