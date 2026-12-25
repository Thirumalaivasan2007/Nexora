import fs from "node:fs";
import path from "node:path";

export interface CsvColumnReport {
  name: string;
  inferredType: string;
  nullRate: number;
  duplicateCount: number;
  quality: "Clean" | "Duplicate Found" | "Schema Drift" | "High Nulls";
}

export interface CsvAnalysisResult {
  rowCount: number;
  columnCount: number;
  columns: CsvColumnReport[];
  driftAlerts: string[];
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function inferValueType(values: string[]): string {
  const nonEmpty = values.filter((v) => v.length > 0);
  if (nonEmpty.length === 0) return "empty";

  const isInt = nonEmpty.every((v) => /^-?\d+$/.test(v));
  if (isInt) return "integer";

  const isFloat = nonEmpty.every((v) => /^-?\d+(\.\d+)?$/.test(v));
  if (isFloat) return "decimal";

  const isBool = nonEmpty.every((v) =>
    /^(true|false|yes|no|0|1)$/i.test(v)
  );
  if (isBool) return "boolean";

  const isIsoDate = nonEmpty.every(
    (v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v))
  );
  if (isIsoDate) return "date";

  return "string";
}

/**
 * Deterministically parses real CSV text and computes null rates, duplicates,
 * inferred types, and schema drift relative to an optional baseline header list.
 */
export function analyzeCsvText(
  csvText: string,
  baselineHeaders?: string[]
): CsvAnalysisResult {
  const rawLines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return { rowCount: 0, columnCount: 0, columns: [], driftAlerts: ["Empty CSV payload"] };
  }

  const headers = splitCsvLine(rawLines[0]);
  const rows = rawLines.slice(1).map(splitCsvLine);
  const rowCount = rows.length;
  const driftAlerts: string[] = [];

  if (baselineHeaders && baselineHeaders.length > 0) {
    const missing = baselineHeaders.filter((h) => !headers.includes(h));
    const added = headers.filter((h) => !baselineHeaders.includes(h));
    if (missing.length > 0) {
      driftAlerts.push(`Missing baseline column(s): ${missing.join(", ")}`);
    }
    if (added.length > 0) {
      driftAlerts.push(`Unexpected new column(s): ${added.join(", ")}`);
    }
  }

  const columns: CsvColumnReport[] = headers.map((header, colIdx) => {
    const values = rows.map((r) => (r[colIdx] ?? "").trim());
    const emptyCount = values.filter((v) => v === "" || v.toLowerCase() === "null").length;
    const nullRate = rowCount > 0 ? Number(((emptyCount / rowCount) * 100).toFixed(1)) : 0;

    const seen = new Set<string>();
    let duplicateCount = 0;
    for (const v of values) {
      if (!v) continue;
      if (seen.has(v)) duplicateCount++;
      seen.add(v);
    }

    const inferredType = inferValueType(values);
    const raggedRowExists = rows.some((r) => r.length !== headers.length);

    let quality: CsvColumnReport["quality"] = "Clean";
    if (raggedRowExists && colIdx === headers.length - 1) {
      quality = "Schema Drift";
      driftAlerts.push("One or more rows have mismatched column counts.");
    } else if (nullRate >= 5) {
      quality = "High Nulls";
    } else if (
      duplicateCount > 0 &&
      /(^id$|_id$|email|slug|invoice|uuid|key)/i.test(header)
    ) {
      quality = "Duplicate Found";
    }

    return {
      name: header || `col_${colIdx + 1}`,
      inferredType,
      nullRate,
      duplicateCount,
      quality,
    };
  });

  return {
    rowCount,
    columnCount: headers.length,
    columns,
    driftAlerts: Array.from(new Set(driftAlerts)),
  };
}

export interface SecretFinding {
  severity: "High" | "Medium" | "Low";
  ruleId: string;
  title: string;
  location: string;
}

const SECRET_RULES: Array<{
  id: string;
  severity: SecretFinding["severity"];
  title: string;
  pattern: RegExp;
}> = [
  {
    id: "SEC-AWS-KEY",
    severity: "High",
    title: "AWS Access Key ID pattern detected",
    pattern: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    id: "SEC-PRIVATE-KEY",
    severity: "High",
    title: "PEM private key header detected",
    pattern: /-----BEGIN (RSA|EC|OPENSSH|PGP)? ?PRIVATE KEY-----/,
  },
  {
    id: "SEC-STRIPE-LIVE",
    severity: "High",
    title: "Stripe live secret key prefix detected",
    pattern: /\bsk_live_[0-9a-zA-Z]{16,}\b/,
  },
  {
    id: "SEC-GITHUB-PAT",
    severity: "High",
    title: "GitHub personal access token pattern detected",
    pattern: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
  },
  {
    id: "SEC-DB-URI-CREDS",
    severity: "Medium",
    title: "Embedded database URI with inline password",
    pattern: /postgres(ql)?:\/\/[^:\s]+:[^@\s${]+@/i,
  },
  {
    id: "SEC-HARDCODED-SECRET",
    severity: "Medium",
    title: "Potential hardcoded secret/token assignment",
    pattern: /(api_key|secret_key|jwt_secret|auth_token)\s*[:=]\s*["'][^"']{12,}["']/i,
  },
];

export function scanContentForSecrets(
  filePath: string,
  content: string
): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    for (const rule of SECRET_RULES) {
      if (rule.pattern.test(line)) {
        findings.push({
          severity: rule.severity,
          ruleId: rule.id,
          title: rule.title,
          location: `${filePath}#L${idx + 1}`,
        });
      }
    }
  });

  return findings;
}

export interface RepoScanResult {
  scannedDir: string;
  fileCount: number;
  totalLines: number;
  routeHandlers: string[];
  files: Array<{
    path: string;
    bytes: number;
    lines: number;
    imports: string[];
    summary: string;
    contentPreview: string;
  }>;
  secretFindings: SecretFinding[];
}

const TEXT_EXTS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".css",
  ".json",
  ".md",
  ".sql",
  ".yaml",
  ".yml",
]);

/**
 * Safely scans a directory inside the project workspace (no path escape allowed).
 */
export function scanWorkspaceDirectory(relativeDir = "src"): RepoScanResult {
  const root = process.cwd();
  const target = path.resolve(/*turbopackIgnore: true*/ root, relativeDir);
  if (!target.startsWith(root) || !fs.existsSync(target)) {
    throw new Error("Target folder must exist inside the active workspace.");
  }

  const collected: string[] = [];
  const skipDirs = new Set(["node_modules", ".next", ".git", ".agent", ".agents", ".impeccable"]);

  function walk(dir: string) {
    if (collected.length >= 60) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (collected.length >= 60) break;
      if (skipDirs.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) {
        collected.push(full);
      }
    }
  }

  walk(target);

  let totalLines = 0;
  const routeHandlers: string[] = [];
  const secretFindings: SecretFinding[] = [];
  const files: RepoScanResult["files"] = [];

  for (const absPath of collected) {
    const rel = path.relative(root, absPath).replace(/\\/g, "/");
    const content = fs.readFileSync(absPath, "utf8");
    const lines = content.split(/\r?\n/);
    totalLines += lines.length;

    if (rel.endsWith("/route.ts") || rel.endsWith("/route.js")) {
      routeHandlers.push(rel);
    }

    const imports: string[] = [];
    const importRegex = /from\s+["']([^"']+)["']/g;
    let match: RegExpExecArray | null;
    while ((match = importRegex.exec(content)) !== null) {
      if (!imports.includes(match[1])) imports.push(match[1]);
    }

    secretFindings.push(...scanContentForSecrets(rel, content));

    files.push({
      path: rel,
      bytes: Buffer.byteLength(content, "utf8"),
      lines: lines.length,
      imports: imports.slice(0, 12),
      summary: `${lines.length} lines · ${imports.length} imports`,
      contentPreview: lines.slice(0, 18).join("\n"),
    });
  }

  return {
    scannedDir: path.relative(root, target).replace(/\\/g, "/") || ".",
    fileCount: files.length,
    totalLines,
    routeHandlers,
    files,
    secretFindings,
  };
}

export interface VerifiedClaimResult {
  claim: string;
  status: "Verified" | "Hallucination Risk" | "Contradiction" | "Missing Req";
  confidence: number;
  citation: string;
  rationale: string;
}

/**
 * Verifies claims against real workspace files on disk and uploaded corpus docs.
 */
export function verifyClaimDeterministically(
  claim: string,
  indexedDocs: Array<{ title: string; content: string }>
): VerifiedClaimResult {
  const pathMatches = claim.match(/(?:src|docs|app|drizzle)\/[A-Za-z0-9_./-]+\.[a-z]+/g) ?? [];
  const root = process.cwd();

  const existingDiskPaths: string[] = [];
  const missingDiskPaths: string[] = [];

  for (const p of pathMatches) {
    const abs = path.resolve(/*turbopackIgnore: true*/ root, p);
    if (abs.startsWith(root) && fs.existsSync(abs)) {
      existingDiskPaths.push(p);
    } else {
      missingDiskPaths.push(p);
    }
  }

  if (missingDiskPaths.length > 0) {
    return {
      claim,
      status: "Contradiction",
      confidence: 22,
      citation: `Missing file: ${missingDiskPaths.join(", ")}`,
      rationale:
        "Referenced file path does not exist in the active workspace directory.",
    };
  }

  const tokens = claim
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((w) => w.length >= 4);

  const matchedDocs = indexedDocs.filter((doc) => {
    const hay = `${doc.title} ${doc.content}`.toLowerCase();
    return tokens.some((tok) => hay.includes(tok));
  });

  if (existingDiskPaths.length > 0 && matchedDocs.length > 0) {
    return {
      claim,
      status: "Verified",
      confidence: 92,
      citation: `${existingDiskPaths[0]} · ${matchedDocs[0].title}`,
      rationale:
        "Confirmed file exists on disk and matching symbols appear in indexed workspace corpus.",
    };
  }

  if (existingDiskPaths.length > 0) {
    return {
      claim,
      status: "Verified",
      confidence: 86,
      citation: existingDiskPaths.join(", "),
      rationale: "Referenced workspace file verified present on disk.",
    };
  }

  if (matchedDocs.length > 0) {
    return {
      claim,
      status: "Missing Req",
      confidence: 64,
      citation: matchedDocs[0].title,
      rationale:
        "Partial keyword match found in indexed documents, but no direct source file citation was provided.",
    };
  }

  const absoluteClaim = /\b(100%|always|never|zero|guaranteed|soc2|hipaa)\b/i.test(claim);
  return {
    claim,
    status: absoluteClaim ? "Hallucination Risk" : "Missing Req",
    confidence: absoluteClaim ? 25 : 44,
    citation: "No matching workspace file or indexed document",
    rationale: absoluteClaim
      ? "Contains unverified absolute compliance/reliability assertion without supporting workspace evidence."
      : "No matching artifact found in indexed corpus; upload supporting specs or reference exact file paths.",
  };
}
