export type DivisionTier = "core" | "platform" | "extended";

export interface DivisionMeta {
  id: string;
  order: number;
  name: string;
  shortName: string;
  codeName?: string;
  href: string;
  tier: DivisionTier;
  summary: string;
  exampleUse: string;
  capabilities: string[];
  accentTag: string;
}

export const DIVISIONS: DivisionMeta[] = [
  {
    id: "context",
    order: 2,
    name: "Context & Knowledge Intelligence",
    shortName: "ContextOS",
    codeName: "ContextOS",
    href: "/workspace/context",
    tier: "core",
    summary:
      "Universal file understanding, cross-document search, project memory, decision timelines, and knowledge gap detection.",
    exampleUse:
      "Index 20 architecture PDFs, codebases, and screenshots to answer system questions with source citations.",
    capabilities: [
      "Universal File Understanding",
      "Cross-Document Search",
      "Knowledge Graph",
      "Project Memory",
      "Screenshot-to-Task",
      "PDF-to-Workflow",
      "Related Information Discovery",
      "Duplicate Knowledge Detection",
      "Decision History",
      "Knowledge Gap Detection",
      "Timeline Reconstruction",
      "Context Comparison",
    ],
    accentTag: "Memory & Graph",
  },
  {
    id: "developer",
    order: 7,
    name: "Developer Intelligence",
    shortName: "Developer",
    codeName: "DevIntel",
    href: "/workspace/developer",
    tier: "core",
    summary:
      "Repository understanding, architecture analysis, hidden dependency detection, API drift alerts, SQL optimization, and built-in dev utilities.",
    exampleUse:
      "Trace failing authentication across gateway, JWT middleware, and Postgres schema in one root-cause trace.",
    capabilities: [
      "Architecture Analysis",
      "Hidden Dependency Detection",
      "Change Impact Analysis",
      "Repository Understanding",
      "Code Explanation",
      "Debugging Assistant",
      "SQL Optimization",
      "Database Schema Analysis",
      "API Drift Detection",
      "API Behaviour Analysis",
      "Regex Builder",
      "JSON / JWT / Base64 Tools",
      "Database Migration Assistance",
      "Documentation & Test Generation",
      "Code-to-Diagram Conversion",
    ],
    accentTag: "Code & API",
  },
  {
    id: "verify",
    order: 3,
    name: "Verification & Quality Intelligence",
    shortName: "VeriFlow",
    codeName: "VeriFlow",
    href: "/workspace/verify",
    tier: "core",
    summary:
      "Evidence verification, hallucination risk detection, citation checking, requirement-to-code validation, and confidence scoring.",
    exampleUse:
      "Audit AI-generated specs or research papers to isolate unsupported claims, broken citations, and missing tests.",
    capabilities: [
      "AI Hallucination Risk Detection",
      "Evidence Verification",
      "Citation Verification",
      "Instruction Compliance",
      "Requirement-to-Code Verification",
      "Document Consistency",
      "Missing Requirement Detection",
      "Calculation Verification",
      "Output Comparison",
      "Regression Checking",
      "Test Coverage Analysis",
      "API Response Validation",
      "Code Quality & Accessibility Checking",
    ],
    accentTag: "Evidence & Trust",
  },
  {
    id: "agents",
    order: 1,
    name: "AI & Agent Intelligence",
    shortName: "AgentOS",
    codeName: "AgentOS",
    href: "/workspace/agents",
    tier: "core",
    summary:
      "Multi-agent orchestration, studio builder, shared memory, permission controls, failure recovery, simulation, and cost tracking.",
    exampleUse:
      "Coordinate Research, Data, Analysis, Report, and Verification agents from a single goal.",
    capabilities: [
      "Multi-Agent Orchestration",
      "Agent Builder / Studio",
      "Agent Memory",
      "Agent-to-Agent Communication",
      "Task Delegation",
      "Agent Evaluator",
      "Agent Permission Management",
      "Agent History",
      "Failure Detection & Auto Recovery",
      "Agent Marketplace",
      "Agent Version Control",
      "Agent Simulation & Security",
      "Agent Cost Tracking",
    ],
    accentTag: "Orchestration",
  },
  {
    id: "workflows",
    order: 4,
    name: "Workflow & Automation",
    shortName: "FlowPilot",
    codeName: "FlowPilot",
    href: "/workspace/workflows",
    tier: "core",
    summary:
      "Visual and natural-language workflow builder, browser/file pipelines, webhooks, schedules, and automatic failure recovery.",
    exampleUse:
      "Turn an invoice upload into automated extraction, verification, report generation, and storage.",
    capabilities: [
      "Visual Workflow Builder",
      "Natural Language Workflow Creation",
      "Multi-Step Execution",
      "Browser Automation",
      "File Processing Pipelines",
      "Form-to-Report Automation",
      "Scheduled Workflows",
      "Website Change Monitoring",
      "Webhooks",
      "Failure Investigation & Recovery",
      "Workflow Marketplace",
    ],
    accentTag: "Execution",
  },
  {
    id: "twin",
    order: 5,
    name: "Digital Twin & Simulation",
    shortName: "Digital Twin",
    href: "/workspace/twin",
    tier: "extended",
    summary:
      "Project digital twin, dependency mapping, architecture simulation, and what-if schema or resource impact prediction.",
    exampleUse:
      "Simulate a Postgres column migration before merging to preview every impacted service and workflow.",
    capabilities: [
      "Project Digital Twin",
      "Website Dependency Map",
      "Software Architecture Simulation",
      "Business Process Simulation",
      "What-if Testing",
      "Impact Prediction",
      "Resource Simulation",
      "Dependency Visualization",
    ],
    accentTag: "Simulation",
  },
  {
    id: "security",
    order: 6,
    name: "Privacy, Security & Compliance",
    shortName: "Security",
    href: "/workspace/security",
    tier: "extended",
    summary:
      "Sensitive data detection, API secret scanning, permission auditing, audit trails, and policy compliance.",
    exampleUse:
      "Scan repositories and workspaces for leaked keys, overly permissive roles, and retention gaps.",
    capabilities: [
      "Sensitive Data Detection",
      "API Secret Scanning",
      "Permission Auditing",
      "Data Sharing Risk Analysis",
      "File Privacy Analysis",
      "Data Retention Management",
      "Audit Trails",
      "Policy Compliance",
      "Vulnerability Detection",
      "Privacy Exposure Analysis",
    ],
    accentTag: "Governance",
  },
  {
    id: "learning",
    order: 8,
    name: "Student & Learning Intelligence",
    shortName: "Learning",
    href: "/workspace/learning",
    tier: "extended",
    summary:
      "CGPA/GPA/attendance calculators, syllabus coverage tracking, adaptive study paths, MCQ generation, and interview simulation.",
    exampleUse:
      "Upload a course syllabus PDF to map units, track weak topics, and run targeted practice sessions.",
    capabilities: [
      "CGPA & GPA Calculator",
      "Attendance & Internal Marks Calculator",
      "Syllabus Coverage Tracker",
      "Assignment Requirement Analysis",
      "Practical Output Verification",
      "Adaptive Learning Paths",
      "Exam Preparation",
      "Weak Topic Detection",
      "MCQ Generator",
      "Interview Simulation",
    ],
    accentTag: "Education",
  },
  {
    id: "business",
    order: 9,
    name: "Business Intelligence",
    shortName: "Business",
    href: "/workspace/business",
    tier: "extended",
    summary:
      "Bottleneck detection, revenue leakage tracking, automated reports, decision impact analysis, and team productivity analytics.",
    exampleUse:
      "Inspect sales spreadsheets and delivery queues to uncover underperforming segments and cost leakage.",
    capabilities: [
      "Business Bottleneck Detection",
      "Workflow Analysis",
      "Revenue Leakage Detection",
      "Automated Reports",
      "Decision Impact Analysis",
      "Task Analytics",
      "Project Progress Tracking",
      "Business Risk Detection",
      "Process Optimization",
      "Team Productivity Analytics",
    ],
    accentTag: "Operations BI",
  },
  {
    id: "data",
    order: 10,
    name: "Data Intelligence",
    shortName: "Data",
    href: "/workspace/data",
    tier: "extended",
    summary:
      "Anomaly detection, data quality scoring, schema drift detection, lineage graphs, deduplication, and dataset comparison.",
    exampleUse:
      "Compare incoming CSV exports against baseline schemas to catch nulls, duplicates, and outliers.",
    capabilities: [
      "Anomaly Detection",
      "Data Quality Checking",
      "Schema Drift Detection",
      "Data Lineage",
      "Duplicate Detection",
      "Data Transformation",
      "Dataset Comparison",
      "Data Visualization",
    ],
    accentTag: "Observability",
  },
  {
    id: "research",
    order: 11,
    name: "Research & Creation Intelligence",
    shortName: "Research",
    href: "/workspace/research",
    tier: "extended",
    summary:
      "Research gap identification, paper comparison matrices, literature review assistance, diagram-to-code, and localization.",
    exampleUse:
      "Synthesize findings, methodology limits, and open gaps across multiple uploaded research papers.",
    capabilities: [
      "Research Gap Identification",
      "Research Paper Comparison",
      "Literature Review Assistant",
      "Document-to-Presentation",
      "Requirement-to-Prototype",
      "Diagram-to-Code",
      "Workflow-to-Documentation",
      "Content Transformation",
      "Translation & Localization",
    ],
    accentTag: "Synthesis",
  },
  {
    id: "operations",
    order: 12,
    name: "Integration, Cost & Operations Intelligence",
    shortName: "Cost & Ops",
    href: "/workspace/operations",
    tier: "extended",
    summary:
      "MCP server testing, API compatibility checks, webhook diagnosis, AI token cost forecasting, and cloud waste tracking.",
    exampleUse:
      "Monitor connected MCP servers, diagnose failing webhooks, and forecast monthly LLM token spend.",
    capabilities: [
      "MCP Server Testing",
      "API Compatibility Testing",
      "Webhook Diagnosis",
      "Connector Health Monitoring",
      "AI Token Cost Tracking",
      "Cloud Waste Detection",
      "Subscription Usage Tracking",
      "API Spending Forecast",
      "Incident Root Cause Analysis",
      "System Health Monitoring",
      "Workflow Cost Analysis",
    ],
    accentTag: "Connectors & Spend",
  },
  {
    id: "platform",
    order: 13,
    name: "Universal Platform Capabilities",
    shortName: "Platform",
    href: "/workspace/platform",
    tier: "platform",
    summary:
      "Workspaces, global search, team collaboration, version comparison, templates, plugin ecosystem, and public developer API.",
    exampleUse:
      "Manage shared organization workspaces, invite collaborators, configure API tokens, and share templates.",
    capabilities: [
      "Global Search",
      "Workspaces",
      "Unified Dashboard",
      "Collaboration",
      "Version Comparison",
      "Knowledge Sharing",
      "Templates",
      "Plugin System",
      "Public Tool Publishing",
      "Developer API",
    ],
    accentTag: "Foundation",
  },
];

export const CORE_DIVISION_IDS = [
  "context",
  "developer",
  "verify",
  "agents",
  "workflows",
] as const;

export function getDivisionById(id: string): DivisionMeta | undefined {
  return DIVISIONS.find((division) => division.id === id);
}
