import Link from "next/link";
import type { Metadata } from "next";
import { NexoraLogo } from "@/components/ui/NexoraLogo";
import { Panel, ThemeToggle } from "@/components/ui/Primitives";

export const metadata: Metadata = {
  title: "Open-Source Licenses",
};

const LICENSES = [
  { name: "Next.js", version: "16.4.x", license: "MIT", role: "App Router frontend framework & security headers" },
  { name: "React & React DOM", version: "19.x", license: "MIT", role: "Interactive UI runtime" },
  { name: "Tailwind CSS", version: "4.x", license: "MIT", role: "Design-token utility styling" },
  { name: "Phosphor Icons", version: "2.x", license: "MIT", role: "Consistent SVG iconography" },
  { name: "jose & otpauth", version: "6.x / 9.x", license: "MIT", role: "Edge JWT & TOTP verification primitives" },
  { name: "Spring Boot / Web / Data JPA", version: "3.4.x", license: "Apache-2.0", role: "Java 21 backend API & scheduling engine" },
  { name: "Hibernate ORM & PostgreSQL JDBC", version: "6.6 / 42.x", license: "LGPL-2.1 / BSD-2-Clause", role: "Cloud PostgreSQL connectivity" },
  { name: "BouncyCastle Crypto", version: "1.x", license: "MIT", role: "Scrypt password derivation & cryptographic utilities" },
  { name: "Apache PDFBox & POI / ZXing", version: "3.x / 5.x / 3.5", license: "Apache-2.0", role: "Document parsing & MFA QR generation" },
];

export default function LicensesPage() {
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
            Intellectual Property &amp; Open-Source Licenses
          </h1>
          <p className="text-xs text-ink-muted">
            Effective Date: December 2026 · NEXORA Enterprise Intelligence Platform
          </p>
        </div>

        <Panel padded className="p-6 liquid-glass-elevated space-y-4 text-sm text-ink-secondary leading-relaxed">
          <p className="text-xs">
            Customer organizations retain 100% ownership of all documents, code, claims, and datasets
            submitted to their isolated NEXORA workspaces. Core platform orchestration, UI design,
            and architecture incorporate the following permissively licensed open-source software:
          </p>
          <div className="divide-y divide-line-subtle rounded-md border border-line">
            {LICENSES.map((pkg) => (
              <div key={pkg.name} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div>
                  <span className="font-semibold text-ink">{pkg.name}</span>{" "}
                  <span className="font-mono text-ink-muted">({pkg.version})</span>
                  <div className="text-ink-muted">{pkg.role}</div>
                </div>
                <span className="rounded border border-line bg-subtle px-2 py-0.5 font-mono text-[11px] text-ink">
                  {pkg.license}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </main>
    </div>
  );
}
