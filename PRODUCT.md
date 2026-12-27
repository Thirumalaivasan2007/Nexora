# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + TypeScript + Tailwind CSS (selected by user).

## Users

- Engineering leads, full-stack developers, and technical founders analyzing architectures, debugging APIs, verifying requirements, and orchestrating automated workflows across repositories and documents.
- Operations, research, and product teams centralizing cross-document knowledge, enforcing evidence-backed verification, and managing multi-agent tasks inside shared workspaces.
- Extended user roles across the 13-division platform (students, researchers, data/business analysts, security auditors) accessing specialized modules from the same unified workspace shell.

## Product Purpose

NEXORA is a Universal Intelligence & Execution Platform designed to eliminate fragmented AI tools by unifying knowledge ingestion, code and architecture intelligence, evidence verification, multi-agent orchestration, and workflow automation in one interconnected workspace.

## Positioning

Instead of isolated point tools or opaque single-turn chat boxes, NEXORA operates as an interconnected intelligence chain: `ContextOS` grounds answers in uploaded files and decisions, `Developer Intelligence` inspects code and API drift, `VeriFlow` verifies claims and requirements with explicit confidence and citations, `AgentOS` delegates coordinated multi-agent execution, and `FlowPilot` automates repeatable pipelines—all surfaced through a single workspace, global search, and natural-language execution bar ("Ask NEXORA").

## Operating Context

- Desktop-first enterprise SaaS workspace (`Operate` mode) used for sustained technical analysis, architecture debugging, verification review, agent supervision, and workflow building, paired with a public landing and workspace onboarding surface (`Persuade` mode).
- Supports both light mode (primary daytime engineering work) and dark mode (low-light control room work), plus responsive tablet and mobile inspection layouts.
- Core first-pass workspace scope prioritizes Account/Workspace/Global Search + deep interactive workspaces for the 5 foundational divisions (`ContextOS`, `Developer Intelligence`, `VeriFlow`, `AgentOS`, `FlowPilot`), while providing coherent navigation and structured module views across all 13 divisions.

## Capabilities and Constraints

- **13 Platform Divisions**:
  1. AI & Agent Intelligence (`AgentOS`) — Multi-agent orchestration, studio, memory, delegation, evaluator, permissions, recovery, simulation, security, cost tracking.
  2. Context & Knowledge Intelligence (`ContextOS`) — Universal file understanding, cross-document search, knowledge graph, project memory, decision history, knowledge gaps, timeline reconstruction.
  3. Verification & Quality Intelligence (`VeriFlow`) — Hallucination risk detection, evidence & citation verification, requirement-to-code verification, output comparison, test coverage, regression checking.
  4. Workflow & Automation (`FlowPilot`) — Visual & natural-language workflow builder, multi-step pipelines, webhooks, schedules, failure recovery.
  5. Digital Twin & Simulation — Dependency maps, what-if schema/impact prediction, architecture & resource simulation.
  6. Privacy, Security & Compliance — Secret scanning, permission auditing, data retention, policy compliance.
  7. Developer Intelligence — Architecture analysis, hidden dependencies, change impact, debugging assistant, SQL/API analysis, JWT/JSON/Regex/Base64 developer tools.
  8. Student & Learning Intelligence — CGPA/GPA/attendance calculators, syllabus tracker, adaptive study paths, MCQ & interview prep.
  9. Business Intelligence — Bottleneck detection, revenue leakage, automated reports, team/task analytics.
  10. Data Intelligence — Anomaly detection, data quality, schema drift, data lineage, dataset comparison.
  11. Research & Creation Intelligence — Research gap identification, paper comparison, literature synthesis, content transformation.
  12. Integration, Cost & Operations Intelligence — MCP server testing, webhook diagnosis, connector health, AI token & cloud cost forecasting.
  13. Universal Platform Capabilities — Global search, workspaces, collaboration, version comparison, templates, plugin marketplace, developer API.
- **Honesty & Verification Constraint**: Verification outputs (`VeriFlow`) explicitly present supporting evidence, unresolved claims, and confidence scores rather than claiming ungrounded perfection.
- **Production Architecture**: Backed by Java 21 Spring Boot REST services, Supabase Cloud PostgreSQL with tenant isolation (`workspace_id`), AES-256-GCM encrypted secrets vault, scrypt password hashing, TOTP 2FA, OAuth 2.0 / SAML 2.0, HTTPS OTP/invite mail delivery, and Google Gemini AI workflows.

## Evidence on Hand

- Live deployed Next.js 16 frontend on Vercel and Java Spring Boot API on Render backed by Supabase Cloud PostgreSQL and Gemini AI.
- Absence to preserve: no invented customer testimonials or third-party endorsement logos; interactive demo traces on the public landing page are clearly labeled as preview demonstrations.

## Product Principles

1. **Interconnected over isolated**: Every division shows upstream context and downstream execution links rather than acting like a siloed widget.
2. **Evidence before assertion**: Outputs pair claims with concrete citations, file paths, confidence bands, and inspectable diffs.
3. **Serious enterprise craft**: Clarity, dense scanability, semantic restraint, and working controls take precedence over flashy AI gradients or decorative chrome.
4. **Progressive complexity**: New users enter smoothly via workspace onboarding and "Ask NEXORA" while power users inspect full graphs, tables, and multi-step pipelines.

## Accessibility & Inclusion

- WCAG AA contrast (>= 4.5:1 body text, >= 3:1 large text and UI boundaries) verified independently in both light and dark modes.
- Full keyboard navigation, visible focus rings, `prefers-reduced-motion` support, semantic landmarks, and >= 44px touch targets on mobile navigation and actions.
