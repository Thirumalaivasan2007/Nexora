export interface TraceStep {
  id: string;
  divisionId: string;
  divisionLabel: string;
  href: string;
  status: "verified" | "warning" | "info";
  durationMs: number;
  summary: string;
  artifactTitle: string;
  artifactDetail: string;
  citations: string[];
}

export interface AskScenario {
  id: string;
  prompt: string;
  label: string;
  confidenceSummary: string;
  steps: TraceStep[];
}

export const ASK_SCENARIOS: AskScenario[] = [
  {
    id: "saas-audit",
    label: "SaaS Architecture & Release Audit",
    prompt:
      "Analyze our SaaS project, verify OAuth stability, and propose a remediation workflow.",
    confidenceSummary: "91% evidence-backed across 18 indexed files",
    steps: [
      {
        id: "step-context",
        divisionId: "context",
        divisionLabel: "ContextOS",
        href: "/workspace/context",
        status: "verified",
        durationMs: 310,
        summary:
          "Indexed 18 architecture files, ADR-014, and OpenAPI v3 specs; matched session schema migration.",
        artifactTitle: "Retrieved Decision Timeline",
        artifactDetail:
          "ADR-014 shifted refresh tokens from cookie storage to Redis rotation, but callback middleware spec was never updated.",
        citations: ["docs/adr-014-session-rotation.md#L22", "openapi/auth-v3.yaml#L89"],
      },
      {
        id: "step-dev",
        divisionId: "developer",
        divisionLabel: "Developer Intelligence",
        href: "/workspace/developer",
        status: "warning",
        durationMs: 420,
        summary:
          "Isolated 401 failure to clock-skew drift and unawaited Redis write in callback handler.",
        artifactTitle: "Root-Cause Trace (auth/callback.ts)",
        artifactDetail:
          "verifyJwt() enforces strict exp without 30s tolerance while tokenFamilyId writes asynchronously before redirect.",
        citations: ["src/auth/jwt.ts#L44-L61", "src/routes/callback.ts#L19"],
      },
      {
        id: "step-verify",
        divisionId: "verify",
        divisionLabel: "VeriFlow",
        href: "/workspace/verify",
        status: "warning",
        durationMs: 280,
        summary:
          "Confirmed 6 of 8 security requirements against code; flagged 1 missing regression test and 1 stale spec.",
        artifactTitle: "Verification Ledger",
        artifactDetail:
          "Confidence 88% (Verified by unit trace + OpenAPI diff). Missing requirement: PKCE verifier entropy assertion.",
        citations: ["tests/auth.spec.ts#L102", "specs/oauth-requirements.md#L14"],
      },
      {
        id: "step-agents",
        divisionId: "agents",
        divisionLabel: "AgentOS",
        href: "/workspace/agents",
        status: "info",
        durationMs: 540,
        summary:
          "Assigned Patch Agent (sandboxed branch) + QA Evaluator to generate and benchmark fix diff.",
        artifactTitle: "Delegated Agent Handoff",
        artifactDetail:
          "Code Patch Agent wrote 22-line fix; Verification Agent validated 14/14 integration assertions on branch fix/oauth-skew.",
        citations: ["run_84f19a · 4,820 tokens · $0.031"],
      },
      {
        id: "step-flow",
        divisionId: "workflows",
        divisionLabel: "FlowPilot",
        href: "/workspace/workflows",
        status: "verified",
        durationMs: 190,
        summary:
          "Compiled repeatable PR Verification & Release Gate pipeline with webhook trigger and rollback step.",
        artifactTitle: "Generated Remediation Workflow",
        artifactDetail:
          "Trigger: PR -> Extract Diff -> VeriFlow Gate -> Security Secret Scan -> Post Signed Evidence Report.",
        citations: ["flow_pr_release_gate_v2"],
      },
    ],
  },
  {
    id: "auth-debug",
    label: "Root-Cause Auth Failure",
    prompt: "Why is my authentication failing on mobile OAuth callbacks?",
    confidenceSummary: "94% verified via AST + session trace",
    steps: [
      {
        id: "auth-ctx",
        divisionId: "context",
        divisionLabel: "ContextOS",
        href: "/workspace/context",
        status: "verified",
        durationMs: 210,
        summary: "Found mobile deep-link redirect URI policy change in Release 2.4 notes.",
        artifactTitle: "Release 2.4 Policy Context",
        artifactDetail:
          "Mobile clients moved to custom scheme nexora://callback without updating allowlist regex.",
        citations: ["docs/release-2.4-notes.md#L11"],
      },
      {
        id: "auth-dev",
        divisionId: "developer",
        divisionLabel: "Developer Intelligence",
        href: "/workspace/developer",
        status: "warning",
        durationMs: 360,
        summary: "Detected regex mismatch in redirect validator rejecting non-HTTPS schemes.",
        artifactTitle: "Hidden Dependency Match",
        artifactDetail:
          "validateRedirectUri() in src/security/origins.ts strips custom schemes before PKCE lookup.",
        citations: ["src/security/origins.ts#L31-L48"],
      },
      {
        id: "auth-verify",
        divisionId: "verify",
        divisionLabel: "VeriFlow",
        href: "/workspace/verify",
        status: "verified",
        durationMs: 240,
        summary: "Verified regex patch passes web + iOS + Android test vectors with 0 open regressions.",
        artifactTitle: "Evidence Report",
        artifactDetail: "All 12 positive and 8 negative URI test cases verified.",
        citations: ["tests/origins.test.ts#L1-L78"],
      },
    ],
  },
  {
    id: "invoice-automation",
    label: "Invoice-to-Report Automation",
    prompt:
      "Extract client invoice totals, verify tax calculations, and publish weekly reconciliation.",
    confidenceSummary: "96% deterministic calculation verified",
    steps: [
      {
        id: "inv-ctx",
        divisionId: "context",
        divisionLabel: "ContextOS",
        href: "/workspace/context",
        status: "verified",
        durationMs: 290,
        summary: "Parsed 14 PDF invoices and matched line items against active client rate cards.",
        artifactTitle: "Extracted Rate Card Context",
        artifactDetail: "Matched 14/14 vendor entities; flagged 1 duplicate invoice ID (#INV-4092).",
        citations: ["contracts/rate-cards-2026.csv#L18"],
      },
      {
        id: "inv-verify",
        divisionId: "verify",
        divisionLabel: "VeriFlow",
        href: "/workspace/verify",
        status: "warning",
        durationMs: 260,
        summary: "Recalculated GST/VAT lines; flagged $142.50 rounding variance on INV-4088.",
        artifactTitle: "Calculation Verification",
        artifactDetail: "13 invoices balanced exactly; INV-4088 held for manual finance review.",
        citations: ["invoices/INV-4088.pdf#p2"],
      },
      {
        id: "inv-flow",
        divisionId: "workflows",
        divisionLabel: "FlowPilot",
        href: "/workspace/workflows",
        status: "verified",
        durationMs: 180,
        summary: "Scheduled daily 08:00 UTC extraction -> verify -> ledger export workflow.",
        artifactTitle: "Active FlowPilot Pipeline",
        artifactDetail: "Auto-routes clean batches to ledger and holds variances in exception queue.",
        citations: ["flow_invoice_reconcile"],
      },
    ],
  },
];

export interface ContextDocument {
  id: string;
  title: string;
  kind: "PDF" | "Code" | "Spec" | "Screenshot";
  division: string;
  tokens: number;
  updatedAt: string;
  status: "Indexed" | "Gap Detected" | "Duplicate";
  summary: string;
  excerpt: string;
  linkedNodes: string[];
}

export const CONTEXT_DOCUMENTS: ContextDocument[] = [
  {
    id: "doc-adr-014",
    title: "ADR-014: Refresh Token Rotation & Session Store",
    kind: "Spec",
    division: "Architecture",
    tokens: 3420,
    updatedAt: "2h ago",
    status: "Indexed",
    summary:
      "Mandates Redis-backed refresh token families with immediate revocation on reuse detection.",
    excerpt:
      "Decision: Persist token_family_id synchronously before issuing Set-Cookie response headers to prevent race conditions during concurrent mobile refreshes.",
    linkedNodes: ["node-auth", "node-redis", "node-gateway"],
  },
  {
    id: "doc-openapi",
    title: "openapi/auth-billing-v3.yaml",
    kind: "Code",
    division: "API Specs",
    tokens: 8140,
    updatedAt: "45m ago",
    status: "Gap Detected",
    summary:
      "OpenAPI contract defining OAuth callback, session refresh, and Stripe webhook endpoints.",
    excerpt:
      "/v1/auth/callback expects code_verifier (43-128 chars) and optional device_attestation header; code route currently omits device_attestation validation.",
    linkedNodes: ["node-gateway", "node-billing", "node-auth"],
  },
  {
    id: "doc-schema",
    title: "migrations/014_sessions_pg.sql",
    kind: "Code",
    division: "Database",
    tokens: 1890,
    updatedAt: "1d ago",
    status: "Indexed",
    summary:
      "PostgreSQL migration introducing tenant_id composite indexes and session audit columns.",
    excerpt:
      "CREATE INDEX CONCURRENTLY idx_sessions_tenant_user ON user_sessions(tenant_id, user_id, expires_at DESC);",
    linkedNodes: ["node-postgres", "node-auth"],
  },
  {
    id: "doc-screen",
    title: "checkout-401-console-capture.png",
    kind: "Screenshot",
    division: "Incident Trace",
    tokens: 940,
    updatedAt: "3h ago",
    status: "Indexed",
    summary:
      "Captured browser network trace showing 401 Unauthorized on POST /v1/billing/checkout after tab idle.",
    excerpt:
      "OCR & DOM Extraction: Response x-nexora-err: ERR_TOKEN_SKEW_EXPIRED (skew=42s > tolerance=0s). Converted to Developer task #DEV-312.",
    linkedNodes: ["node-billing", "node-gateway"],
  },
  {
    id: "doc-legacy-auth",
    title: "Legacy Auth Onboarding Notes (2025 Copy)",
    kind: "PDF",
    division: "Knowledge Base",
    tokens: 4120,
    updatedAt: "6d ago",
    status: "Duplicate",
    summary:
      "92% overlapping content with ADR-014; references deprecated stateless JWT strategy.",
    excerpt:
      "Duplicate Warning: Paragraph 3 contradicts ADR-014 rotation rules. Recommended action: Archive or merge into ADR-014.",
    linkedNodes: ["node-auth"],
  },
];

export interface KnowledgeNode {
  id: string;
  label: string;
  category: string;
  x: number;
  y: number;
  health: "verified" | "warning" | "info";
  owner: string;
  decisions: string[];
  gaps: string[];
}

export const KNOWLEDGE_NODES: KnowledgeNode[] = [
  {
    id: "node-gateway",
    label: "API Gateway",
    category: "Edge Routing",
    x: 110,
    y: 170,
    health: "verified",
    owner: "Platform Edge Team",
    decisions: ["ADR-009: Enforce TLS 1.3 and tenant header propagation"],
    gaps: ["Missing rate-limit burst documentation for /v1/workflows/trigger"],
  },
  {
    id: "node-auth",
    label: "Auth Service",
    category: "Identity",
    x: 360,
    y: 75,
    health: "warning",
    owner: "Identity Core",
    decisions: ["ADR-014: Rotating refresh token families in Redis"],
    gaps: ["Mobile custom URI allowlist regex contradicts Release 2.4 notes"],
  },
  {
    id: "node-redis",
    label: "Redis Session Bus",
    category: "State Cache",
    x: 630,
    y: 75,
    health: "verified",
    owner: "Storage Infra",
    decisions: ["TTL capped at 7d with sliding family invalidation"],
    gaps: [],
  },
  {
    id: "node-postgres",
    label: "Postgres Primary",
    category: "Persistence",
    x: 630,
    y: 265,
    health: "verified",
    owner: "Data Engineering",
    decisions: ["Composite tenant indexes required on all audit tables"],
    gaps: [],
  },
  {
    id: "node-billing",
    label: "Billing Webhook",
    category: "Payments",
    x: 360,
    y: 265,
    health: "info",
    owner: "Revenue Ops",
    decisions: ["Idempotency key retention set to 72 hours"],
    gaps: ["OpenAPI v3 missing webhook retry backoff header definition"],
  },
];

export const KNOWLEDGE_EDGES: Array<[string, string, string]> = [
  ["node-gateway", "node-auth", "JWT + PKCE"],
  ["node-gateway", "node-billing", "Signed proxy"],
  ["node-auth", "node-redis", "Token family"],
  ["node-auth", "node-postgres", "User + audit"],
  ["node-billing", "node-postgres", "Ledger write"],
];

export interface VerificationClaim {
  id: string;
  claim: string;
  sourceDoc: string;
  status: "Verified" | "Hallucination Risk" | "Contradiction" | "Missing Req";
  confidence: number;
  citation: string;
  rationale: string;
}

export const VERIFLOW_CLAIMS: VerificationClaim[] = [
  {
    id: "cl-01",
    claim: "Session rotation invalidates entire token family upon replay detection.",
    sourceDoc: "Release Spec v3.2",
    status: "Verified",
    confidence: 96,
    citation: "src/auth/rotation.ts#L78-L94",
    rationale: "Confirmed in unit suite rotation.test.ts and Redis LUA script.",
  },
  {
    id: "cl-02",
    claim: "All OAuth callbacks accept 60-second clock skew tolerance across regions.",
    sourceDoc: "AI Summary Draft",
    status: "Contradiction",
    confidence: 24,
    citation: "src/auth/jwt.ts#L48",
    rationale:
      "Contradicts code: verifyJwt() sets clockTolerance: 0, causing 401 spikes across edge nodes.",
  },
  {
    id: "cl-03",
    claim: "SOC2 retention policy automatically purges PII logs after 30 days.",
    sourceDoc: "Compliance Memo",
    status: "Hallucination Risk",
    confidence: 31,
    citation: "No retention cron found in infrastructure/",
    rationale:
      "No executable retention job or database TTL policy exists in repository files.",
  },
  {
    id: "cl-04",
    claim: "Every billing webhook handler validates Stripe-Signature timestamp within 300s.",
    sourceDoc: "API Security Checklist",
    status: "Verified",
    confidence: 92,
    citation: "src/routes/billingWebhook.ts#L15-L29",
    rationale: "Signature header and tolerance window verified via AST inspection.",
  },
  {
    id: "cl-05",
    claim: "WCAG AA focus indicator and ARIA live announcements implemented on checkout error.",
    sourceDoc: "Release Spec v3.2",
    status: "Missing Req",
    confidence: 48,
    citation: "src/components/CheckoutForm.tsx",
    rationale:
      "Error message renders visually, but lacks role='alert' or aria-describedby linkage.",
  },
];

export interface AgentItem {
  id: string;
  name: string;
  role: string;
  version: string;
  permission: "Read-Only" | "Scoped Write" | "External API";
  status: "Idle" | "Executing" | "Recovered" | "Blocked";
  evalScore: number;
  tokensUsed: number;
  costUsd: number;
  memoryKeys: string[];
  lastAction: string;
}

export const INITIAL_AGENTS: AgentItem[] = [
  {
    id: "ag-research",
    name: "Research Agent",
    role: "Corpus & External Evidence Retrieval",
    version: "v2.4.1",
    permission: "Read-Only",
    status: "Idle",
    evalScore: 95,
    tokensUsed: 18420,
    costUsd: 0.042,
    memoryKeys: ["adr-014-context", "oauth-rfc-7636"],
    lastAction: "Indexed 18 architecture docs into ContextOS graph.",
  },
  {
    id: "ag-data",
    name: "Data Agent",
    role: "Telemetry, Logs & Schema Extractor",
    version: "v1.9.0",
    permission: "Read-Only",
    status: "Idle",
    evalScore: 93,
    tokensUsed: 12190,
    costUsd: 0.029,
    memoryKeys: ["pg-slow-queries", "auth-401-metrics"],
    lastAction: "Isolated 401 spike correlation in us-east edge PoP.",
  },
  {
    id: "ag-analysis",
    name: "Analysis Agent",
    role: "Architecture & Root-Cause Synthesis",
    version: "v3.1.0",
    permission: "Scoped Write",
    status: "Executing",
    evalScore: 91,
    tokensUsed: 24500,
    costUsd: 0.071,
    memoryKeys: ["jwt-skew-hypothesis", "redirect-uri-ast"],
    lastAction: "Drafted patch for src/auth/jwt.ts and migration index.",
  },
  {
    id: "ag-report",
    name: "Report Agent",
    role: "Executive & PR Artifact Composer",
    version: "v2.0.3",
    permission: "Scoped Write",
    status: "Idle",
    evalScore: 94,
    tokensUsed: 9340,
    costUsd: 0.019,
    memoryKeys: ["release-brief-template"],
    lastAction: "Compiled structured incident summary with line citations.",
  },
  {
    id: "ag-verify",
    name: "Verification Agent",
    role: "Independent Evidence & Regression Gate",
    version: "v2.8.0",
    permission: "Read-Only",
    status: "Recovered",
    evalScore: 98,
    tokensUsed: 15810,
    costUsd: 0.037,
    memoryKeys: ["veriflow-rubric-v3", "regression-baseline"],
    lastAction: "Auto-recovered after rate limit; re-verified 14/14 assertions.",
  },
];

export interface WorkflowNodeItem {
  id: string;
  label: string;
  kind: "Trigger" | "Extract" | "Verify" | "Transform" | "Action";
  division: string;
  detail: string;
  retryPolicy: string;
}

export interface WorkflowPreset {
  id: string;
  name: string;
  schedule: string;
  webhookPath: string;
  active: boolean;
  successRate: string;
  lastRun: string;
  nodes: WorkflowNodeItem[];
}

export const WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: "flow-invoice",
    name: "Client Invoice Processing & Verification",
    schedule: "Daily · 08:00 UTC",
    webhookPath: "/hooks/v1/invoices/ingest",
    active: true,
    successRate: "99.2%",
    lastRun: "18m ago",
    nodes: [
      {
        id: "n1",
        label: "Upload Invoice",
        kind: "Trigger",
        division: "FlowPilot",
        detail: "Accepts PDF/CSV batch via workspace upload or webhook.",
        retryPolicy: "Immediate",
      },
      {
        id: "n2",
        label: "Extract Data",
        kind: "Extract",
        division: "ContextOS",
        detail: "Parses line items, vendor tax IDs, and currency rates.",
        retryPolicy: "2 retries · OCR fallback",
      },
      {
        id: "n3",
        label: "Verify Amount",
        kind: "Verify",
        division: "VeriFlow",
        detail: "Checks totals vs rate cards; flags rounding variances > $0.05.",
        retryPolicy: "Hold on mismatch",
      },
      {
        id: "n4",
        label: "Generate Report",
        kind: "Transform",
        division: "Business",
        detail: "Formats reconciliation table + exception summary.",
        retryPolicy: "1 retry",
      },
      {
        id: "n5",
        label: "Save File",
        kind: "Action",
        division: "Platform",
        detail: "Commits verified ledger artifact to workspace storage.",
        retryPolicy: "Dead-letter queue",
      },
    ],
  },
  {
    id: "flow-pr-gate",
    name: "PR Architecture, Secret & VeriFlow Gate",
    schedule: "Webhook · pull_request",
    webhookPath: "/hooks/v1/github/pr-gate",
    active: true,
    successRate: "97.8%",
    lastRun: "4m ago",
    nodes: [
      {
        id: "g1",
        label: "PR Diff Event",
        kind: "Trigger",
        division: "Developer",
        detail: "Triggered on opened or synchronized GitHub pull request.",
        retryPolicy: "Signature verified",
      },
      {
        id: "g2",
        label: "Impact & Secret Scan",
        kind: "Extract",
        division: "Security",
        detail: "Detects exposed tokens and cross-module dependency breaks.",
        retryPolicy: "Block on High",
      },
      {
        id: "g3",
        label: "Verify Spec Compliance",
        kind: "Verify",
        division: "VeriFlow",
        detail: "Asserts OpenAPI contract parity and test coverage delta.",
        retryPolicy: "Annotate PR inline",
      },
      {
        id: "g4",
        label: "Publish Signed Check",
        kind: "Action",
        division: "AgentOS",
        detail: "Posts evidence ledger and confidence score to PR status.",
        retryPolicy: "3 exponential retries",
      },
    ],
  },
];

export interface WorkspaceActivityRow {
  id: string;
  item: string;
  division: string;
  divisionHref: string;
  type: string;
  status: "Verified" | "Drift Detected" | "Executing" | "Blocked";
  confidence: string;
  updated: string;
}

export const WORKSPACE_ACTIVITY: WorkspaceActivityRow[] = [
  {
    id: "act-1",
    item: "auth-gateway · OAuth Skew Root Cause",
    division: "Developer",
    divisionHref: "/workspace/developer",
    type: "Code Trace",
    status: "Drift Detected",
    confidence: "94%",
    updated: "4m ago",
  },
  {
    id: "act-2",
    item: "ADR-014 <-> OpenAPI v3 Compliance",
    division: "VeriFlow",
    divisionHref: "/workspace/verify",
    type: "Evidence Audit",
    status: "Blocked",
    confidence: "62%",
    updated: "12m ago",
  },
  {
    id: "act-3",
    item: "Invoice Batch #2026-11-25 Reconciliation",
    division: "FlowPilot",
    divisionHref: "/workspace/workflows",
    type: "Scheduled Run",
    status: "Verified",
    confidence: "99%",
    updated: "18m ago",
  },
  {
    id: "act-4",
    item: "Architecture Corpus (18 Files, 4 Decisions)",
    division: "ContextOS",
    divisionHref: "/workspace/context",
    type: "Graph Sync",
    status: "Verified",
    confidence: "96%",
    updated: "34m ago",
  },
  {
    id: "act-5",
    item: "Release Candidate Patch Delegation",
    division: "AgentOS",
    divisionHref: "/workspace/agents",
    type: "5-Agent Swarm",
    status: "Executing",
    confidence: "88%",
    updated: "Live",
  },
  {
    id: "act-6",
    item: "Stripe Webhook Key Rotation Audit",
    division: "Security",
    divisionHref: "/workspace/security",
    type: "Secret Scan",
    status: "Verified",
    confidence: "100%",
    updated: "1h ago",
  },
];
