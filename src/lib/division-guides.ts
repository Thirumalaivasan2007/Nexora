export interface DivisionExample {
  label: string;
  value: string;
  extra?: string;
}

export interface DivisionGuide {
  id: string;
  headline: string;
  purpose: string;
  steps: [
    { title: string; detail: string },
    { title: string; detail: string },
    { title: string; detail: string }
  ];
  examples: DivisionExample[];
  nextStep: { label: string; href: string };
}

export const MASTER_FLOW_STEPS = [
  {
    step: 1,
    divisionId: "context",
    title: "Upload Files & Specs (Knowledge Brain)",
    summary:
      "Start here. Upload PDFs, Word (.docx) files, or paste architecture notes so NEXORA AI learns your organization's real rules and documents.",
    actionLabel: "Open ContextOS",
    href: "/workspace/context",
  },
  {
    step: 2,
    divisionId: "verify",
    title: "Fact-Check Claims & Detect Conflicts",
    summary:
      "Compare two versions of a file in ContextOS or verify any requirement in VeriFlow to catch contradictions and unsupported claims before shipping.",
    actionLabel: "Open VeriFlow",
    href: "/workspace/verify",
  },
  {
    step: 3,
    divisionId: "workflows",
    title: "Automate Pipelines & Run AI Agents",
    summary:
      "Turn plain-English goals into repeatable FlowPilot steps with human approval gates, or run AgentOS multi-agent, Vision, and Voice tasks.",
    actionLabel: "Open FlowPilot",
    href: "/workspace/workflows",
  },
  {
    step: 4,
    divisionId: "developer",
    title: "Inspect Code, Clean Data, Run Security Scans",
    summary:
      "Generate/debug code and SQL, deduplicate CSV datasets, run What-If architecture simulations, and scan workspace files for leaked keys or PII.",
    actionLabel: "Open Developer Suite",
    href: "/workspace/developer",
  },
  {
    step: 5,
    divisionId: "platform",
    title: "Secure Access, Budgets & Backups",
    summary:
      "Enable 2FA, invite Developers or Viewers via Admin OTP, set AI monthly token quotas, monitor call logs, configure SAML SSO, and export backups.",
    actionLabel: "Open Platform Control",
    href: "/workspace/platform",
  },
];

export const ROLE_PERMISSION_GUIDE = [
  {
    role: "admin",
    title: "Workspace Admin (Owner)",
    badgeTone: "verified" as const,
    summary: "Full organization control, security vault, billing quotas, invites & audit logs.",
    permissions: [
      "Invite members via 6-digit Admin OTP & change roles",
      "Configure SAML 2.0 SSO & inspect Security Audit Logs",
      "Store AES-256-GCM secrets & issue Bearer API keys (/api/v1/*)",
      "Update Workspace profile, AI quotas, MCP/Webhooks & export JSON backups",
      "Full read/write access across all AI tools, files, workflows & agents",
    ],
  },
  {
    role: "developer",
    title: "Developer (Builder)",
    badgeTone: "info" as const,
    summary: "Builds documents, workflows, agents, code, and datasets inside the workspace.",
    permissions: [
      "Upload PDF/DOCX files, ask AI & compare documents in ContextOS",
      "Run VeriFlow claims, build FlowPilot workflows & approve runs",
      "Create/orchestrate AI Agents, Vision/Voice & Dev AI Code Studio",
      "Clean CSV datasets, run Digital Twin simulations, Business/Research/Learning AI",
      "Restricted from Admin Audit Logs, Team Invites, Vault writes, and Workspace rename (403)",
    ],
  },
  {
    role: "viewer",
    title: "Viewer (Read-Only Auditor)",
    badgeTone: "neutral" as const,
    summary: "Inspects workspace intelligence and telemetry without mutating data or spending AI quota.",
    permissions: [
      "Read documents, verification results, compliance scores & cost dashboards",
      "Use offline Developer tools (SQL Linter, JWT/JSON/Regex/Base64) safely",
      "Update own personal profile password & enable personal 2FA Authenticator",
      "Switch between any workspaces they belong to",
      "Blocked (HTTP 403) from creating, modifying, or deleting workspace records",
    ],
  },
];

export const DIVISION_GUIDES: Record<string, DivisionGuide> = {
  context: {
    id: "context",
    headline: "Your Private Workspace Knowledge Brain (Upload Files -> Ask AI -> Compare)",
    purpose:
      "Upload PDFs, Word (.docx) specs, or code notes so every AI assistant, fact checker, and workflow answers directly from YOUR real files.",
    steps: [
      {
        title: "Upload or Save Files",
        detail: "Click 'Choose File' (.pdf, .docx, .ts, .txt) or paste text -> click 'Save to Knowledge Base'.",
      },
      {
        title: "Ask Across All Files",
        detail: "Open 'Cross-Document Ask AI' to query everything you uploaded with exact document citations.",
      },
      {
        title: "Compare Versions",
        detail: "Open 'Compare Docs', select Doc A and Doc B -> detect differences and policy conflicts.",
      },
    ],
    examples: [
      {
        label: "Sample Security Policy",
        extra: "Auth Policy v1",
        value:
          "All user signups and password logins enforce 6-digit email OTP verification. TOTP 2FA enforces a strict 30-second active bucket with replay protection. Workspace secrets are encrypted using AES-256-GCM.",
      },
      {
        label: "Sample Conflicting Draft",
        extra: "Client Draft v2",
        value:
          "Draft proposal allows skipping email OTP verification on internal VPN subnets and permits reusing expired TOTP 2FA codes for up to 60 seconds.",
      },
    ],
    nextStep: { label: "Fact-check claims against these files in VeriFlow", href: "/workspace/verify" },
  },
  verify: {
    id: "verify",
    headline: "Verify Claims & Catch Contradictions Before Shipping",
    purpose:
      "Paste any statement, AI output, or requirement; VeriFlow checks it against your uploaded ContextOS files and reports Verified or Contradiction.",
    steps: [
      {
        title: "Ensure Context Exists",
        detail: "VeriFlow compares against your saved ContextOS files (upload 1–2 files there first).",
      },
      {
        title: "Enter Any Claim",
        detail: "Type a statement you want checked or click one of the ready sample claims below.",
      },
      {
        title: "Inspect Evidence Score",
        detail: "Click 'Verify Claim' to see Verified / Contradiction status, confidence %, and file citation.",
      },
    ],
    examples: [
      {
        label: "Check Valid Security Rule",
        value: "Workspace secrets must be encrypted with AES-256-GCM and TOTP codes expire strictly every 30 seconds.",
      },
      {
        label: "Test Contradiction Alert",
        value: "Our application allows users to log in with password only and skips email OTP checks.",
      },
    ],
    nextStep: { label: "Turn checks into automated pipelines in FlowPilot", href: "/workspace/workflows" },
  },
  workflows: {
    id: "workflows",
    headline: "Turn Plain English Into Executable Pipelines & Approval Gates",
    purpose:
      "Describe a recurring multi-step process in plain English; Gemini compiles visual workflow nodes you can execute, log, and gate with human approvals.",
    steps: [
      {
        title: "Describe or Pick Template",
        detail: "Type steps like 'Scan docs -> Verify claims -> Save report' or click a ready template.",
      },
      {
        title: "Execute Pipeline",
        detail: "Click 'Execute Pipeline' to run the workflow and save real execution logs to PostgreSQL.",
      },
      {
        title: "Human Approval Gate",
        detail: "Use 'Request Approval' below to require Admin/Developer Approve or Reject sign-off.",
      },
    ],
    examples: [
      {
        label: "Security Audit Flow",
        value: "Scan uploaded specs for leaked secrets -> Verify compliance claims -> Save audit summary",
      },
      {
        label: "CSV Revenue Pipeline",
        value: "Clean uploaded customer CSV duplicates -> Analyze revenue metrics -> Notify workspace team",
      },
    ],
    nextStep: { label: "Assign specialized AI teammates in AgentOS", href: "/workspace/agents" },
  },
  agents: {
    id: "agents",
    headline: "Build Custom AI Agents, Run Team Missions & Analyze Images/Voice",
    purpose:
      "Coordinate multiple Gemini agents over your workspace files, install specialized roles, or analyze screenshots and audio recordings.",
    steps: [
      {
        title: "Check or Install Agents",
        detail: "Go to 'Agent Studio & Marketplace' to install Security Reviewer or create custom agents.",
      },
      {
        title: "Run Multi-Agent Mission",
        detail: "Describe a goal in 'Multi-Agent Orchestrator' and watch steps run across your docs.",
      },
      {
        title: "Vision & Voice AI",
        detail: "Open 'Vision & Voice Agents' to upload architecture PNG screenshots or MP3/WAV voice notes.",
      },
    ],
    examples: [
      {
        label: "Security Spec Audit Mission",
        value: "Audit all saved ContextOS security specs for vulnerabilities and list 3 immediate fixes.",
      },
      {
        label: "Onboarding & Release Plan",
        value: "Review workspace artifacts and summarize deployment readiness across auth, DB, and APIs.",
      },
    ],
    nextStep: { label: "Generate, review & test code in Developer Intelligence", href: "/workspace/developer" },
  },
  developer: {
    id: "developer",
    headline: "AI Code Studio, API Tester, SQL Linter & Offline Utilities",
    purpose:
      "One workspace for AI code generation/PR review/tests, repository secret scanning, live HTTPS API testing, JS Web Worker execution, SQL linting & JWT/JSON tools.",
    steps: [
      {
        title: "Pick Your Dev Mode",
        detail: "Use tabs above: 'AI Code Studio' for Gemini assistance, or 'Artifact Scanner' to inspect saved code.",
      },
      {
        title: "Test Live APIs or Sandbox",
        detail: "Open 'API Tester & JS Sandbox' to call public https:// APIs or run JavaScript safely in-browser.",
      },
      {
        title: "Lint SQL & Decode Tokens",
        detail: "Use 'SQL Linter' to spot missing WHERE/SELECT * issues, or 'Tools' for JWT/JSON/Regex/Base64.",
      },
    ],
    examples: [
      {
        label: "Generate Unit Tests",
        value:
          "export function calculateInvoiceTotal(items: { price: number; qty: number }[], discount = 0) { return items.reduce((s, i) => s + i.price * i.qty, 0) * (1 - discount); }",
      },
      {
        label: "Audit Unsafe SQL + Code",
        value:
          "SELECT * FROM invoices WHERE customer_email LIKE '%acme%' ORDER BY created_at;\nDELETE FROM temp_sessions;",
      },
    ],
    nextStep: { label: "Check Vault Secrets, PII Alerts & Compliance Score in Security", href: "/workspace/security" },
  },
  data: {
    id: "data",
    headline: "Clean Dirty CSV Files, Spot Drift & Query Data in Plain English",
    purpose:
      "Upload CSV exports to instantly calculate null rates, deduplicate repeated rows, detect missing columns, chart values, and ask plain-English analytics questions.",
    steps: [
      {
        title: "Upload or Load Sample CSV",
        detail: "Click 'Upload .csv File' or click 'Load Sample Dirty CSV' to test right away.",
      },
      {
        title: "Clean & Analyze",
        detail: "Click 'Clean & Deduplicate' to remove duplicates, then 'Analyze CSV' for quality charts.",
      },
      {
        title: "Ask Plain-English Query",
        detail: "After analyzing, ask questions like 'Which plan tier generates the highest spend?'.",
      },
    ],
    examples: [
      {
        label: "Load Sample Dirty CSV",
        value: [
          "order_id,customer_email,plan_tier,seats,monthly_spend_usd,status",
          "ORD-1001,ops@acme-cloud.io,Enterprise,45,2400,active",
          "ORD-1002,finance@bluewave.ai,Growth,12,490,active",
          "ORD-1002,finance@bluewave.ai,Growth,12,490,active",
          "ORD-1003,,Starter,3,49,trial",
          "ORD-1004,sec@northstar.org,Enterprise,120,6800,active",
          "ORD-1004,sec@northstar.org,Enterprise,120,6800,active",
        ].join("\n"),
        extra: "sample-saas-orders.csv",
      },
    ],
    nextStep: { label: "Simulate scaling impacts in Digital Twin", href: "/workspace/twin" },
  },
  twin: {
    id: "twin",
    headline: "Test Architecture & Scaling Changes Before Touching Production",
    purpose:
      "Run AI What-If simulations over your ContextOS architecture specs to estimate risk level, latency delta, impacted components, and rollback steps.",
    steps: [
      {
        title: "Describe Planned Change",
        detail: "Enter a DB migration, cache change, or traffic spike scenario below.",
      },
      {
        title: "Run Simulation",
        detail: "Click 'Run Simulation' for a risk badge, latency impact, and mitigation plan.",
      },
      {
        title: "Trace Impacted Artifacts",
        detail: "Use the Symbol Tracer below to find every saved file referencing a table or endpoint.",
      },
    ],
    examples: [
      {
        label: "Redis Session Migration",
        value: "Migrate auth_sessions from PostgreSQL pooler to Redis cluster with 2 read replicas under 5x login traffic.",
      },
      {
        label: "API Rate-Limit Rollout",
        value: "Add strict 100 req/min rate limit across /api/v1/* endpoints and monitor latency overhead.",
      },
    ],
    nextStep: { label: "Analyze executive KPIs in Business Intelligence", href: "/workspace/business" },
  },
  security: {
    id: "security",
    headline: "Compliance Posture Score, PII Alerts, Secret Scanner & AES-256 Vault",
    purpose:
      "Monitor organization MFA adoption and ContextOS PII leaks, scan files for exposed credentials, and store third-party secrets encrypted with AES-256-GCM.",
    steps: [
      {
        title: "Inspect Posture & PII",
        detail: "Check top scorecard for MFA coverage % and any emails/phones/keys found in saved docs.",
      },
      {
        title: "Run Secret Scanner",
        detail: "Click 'Scan Workspace Artifacts' (Admin/Developer) to detect hardcoded key patterns.",
      },
      {
        title: "Admin Secret Vault",
        detail: "Admins encrypt API keys in PostgreSQL — only masked suffix hints ever return in responses.",
      },
    ],
    examples: [],
    nextStep: { label: "Track AI costs & configure integrations in Operations", href: "/workspace/operations" },
  },
  business: {
    id: "business",
    headline: "AI Executive Advisor & Measured KPI Bottleneck Tracker",
    purpose:
      "Ask Gemini for SaaS revenue, churn, or bottleneck recommendations based on your uploaded datasets and track open operational action items.",
    steps: [
      {
        title: "Ask Business Question",
        detail: "Enter a revenue, pricing, or retention scenario and click 'Analyze'.",
      },
      {
        title: "Log Measured KPI",
        detail: "Save real operational bottlenecks with financial impact ($/mo) and owner fixes below.",
      },
      {
        title: "Review Priority Risks",
        detail: "Track open risks cleanly across your team in PostgreSQL.",
      },
    ],
    examples: [
      {
        label: "90-Day ARR Expansion",
        value: "Identify enterprise SaaS upgrade triggers and create a 90-day ARR expansion plan.",
      },
      {
        label: "Reduce Onboarding Churn",
        value: "Analyze why new workspaces drop off after signup and propose activation KPIs.",
      },
    ],
    nextStep: { label: "Create slides, diagrams & papers in Research Studio", href: "/workspace/research" },
  },
  research: {
    id: "research",
    headline: "Generate 5-Slide Decks, Literature Reviews, Diagrams & AI Images",
    purpose:
      "Synthesize workspace notes into presentation slides, structured research drafts, Mermaid architecture diagrams, generated PNG graphics, and literature gap tables.",
    steps: [
      {
        title: "Choose Output Format",
        detail: "Select Slides, Literature Review, Paper Draft, Mermaid Diagram, or Article -> click Create.",
      },
      {
        title: "Generate Visual Graphics",
        detail: "Open 'AI Image Studio' tab to generate downloadable PNG visuals via Gemini.",
      },
      {
        title: "Track Literature Gaps",
        detail: "Open 'Literature Gap Matrix' to save papers, key findings, and open research gaps.",
      },
    ],
    examples: [
      {
        label: "Zero-Trust SaaS Slide Deck",
        value: "Multi-tenant enterprise RBAC, TOTP replay defense, and XMLDSig SAML architecture.",
      },
      {
        label: "Microservices Mermaid Graph",
        value: "Event-driven verification pipeline connecting ContextOS, VeriFlow, and FlowPilot.",
      },
    ],
    nextStep: { label: "Practice concepts & quizzes in Student & Learning", href: "/workspace/learning" },
  },
  learning: {
    id: "learning",
    headline: "AI Tutor, Interactive Quizzes, Flashcards & CGPA Coursework Tracker",
    purpose:
      "Turn any technical topic or uploaded document into step-by-step Tutor explanations, interactive MCQs, flip flashcards, exam answers, and CGPA GPA records.",
    steps: [
      {
        title: "Select Learning Mode",
        detail: "Choose Tutor, Quiz, Flashcards, Study Plan, or Exam Answer and type any topic.",
      },
      {
        title: "Practice Interactively",
        detail: "Click answers in Quiz mode for instant scoring, or click cards to flip Flashcards.",
      },
      {
        title: "Track Courses & CGPA",
        detail: "Open 'Courses & CGPA' tab to save credits and grade points with live GPA calculation.",
      },
    ],
    examples: [
      {
        label: "OAuth 2.0 + SAML Quiz",
        value: "Difference between OAuth 2.0, OIDC, and SAML 2.0 XML signatures in enterprise SSO",
      },
      {
        label: "Distributed Systems Plan",
        value: "PostgreSQL connection pooling, Redis read replicas, and idempotent retries",
      },
    ],
    nextStep: { label: "Inspect token budget & jobs in Cost & Operations", href: "/workspace/operations" },
  },
  operations: {
    id: "operations",
    headline: "Monitor Real AI Spend, Enforce Token Quotas & Manage Webhooks",
    purpose:
      "See real-time Gemini token usage, recent model calls, background jobs, monthly spend estimates, endpoint latency probes, and SSRF-validated MCP/Webhook connectors.",
    steps: [
      {
        title: "Audit Usage & Jobs",
        detail: "Inspect Monthly Tokens Used, Est. Spend, Recent AI Calls table, and Background Job Queue.",
      },
      {
        title: "Run Endpoint Probe",
        detail: "Test /api/health or any public https:// URL for live HTTP status and latency in ms.",
      },
      {
        title: "Admin Governance",
        detail: "Admins adjust monthly token quota caps and register public MCP / Webhook connectors.",
      },
    ],
    examples: [],
    nextStep: { label: "Manage Team Roles, 2FA, SAML SSO & Backups in Platform", href: "/workspace/platform" },
  },
  platform: {
    id: "platform",
    headline: "Admin Control Center: 2FA, Invites, SAML SSO, API Keys, Projects & Backups",
    purpose:
      "Configure your personal 2FA & password; Admins invite teammates with Inviter OTP, configure SAML 2.0 SSO, generate /api/v1/* Bearer keys, export JSON backups & audit logs.",
    steps: [
      {
        title: "Personal Security",
        detail: "Enable 2FA Authenticator QR code (strict 30s active window) and update your user profile below.",
      },
      {
        title: "Invite & Govern Teams (Admin)",
        detail: "Verify via 6-digit Inviter OTP -> send Pending invite -> manage Developer / Viewer roles.",
      },
      {
        title: "SSO, API Keys & Export (Admin)",
        detail: "Configure Okta/Entra SAML 2.0, create nxr_live_ Bearer keys, inspect Audit Log, or Export JSON backup.",
      },
    ],
    examples: [],
    nextStep: { label: "Return to Workspace Hub & Ask NEXORA", href: "/workspace" },
  },
};
