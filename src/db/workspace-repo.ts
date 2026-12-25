import { desc, eq } from "drizzle-orm";
import { getDb } from "./index";
import { auditLogs, workspaces } from "./schema";

export const DEFAULT_WORKSPACE_SLUG = "default-workspace";

export async function getOrCreateWorkspace(payload?: {
  name?: string;
  organization?: string;
  operatorName?: string;
  operatorRole?: string;
  connectedSources?: string[];
  activeDivisions?: string[];
}) {
  const db = getDb();
  if (!db) return null;

  const existing = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.slug, DEFAULT_WORKSPACE_SLUG))
    .limit(1);

  if (existing.length > 0) {
    if (payload) {
      const [updated] = await db
        .update(workspaces)
        .set({
          name: payload.name ?? existing[0].name,
          organization: payload.organization ?? existing[0].organization,
          operatorName: payload.operatorName ?? existing[0].operatorName,
          operatorRole: payload.operatorRole ?? existing[0].operatorRole,
          connectedSources: payload.connectedSources ?? existing[0].connectedSources,
          activeDivisions: payload.activeDivisions ?? existing[0].activeDivisions,
          updatedAt: new Date(),
        })
        .where(eq(workspaces.id, existing[0].id))
        .returning();
      return updated;
    }
    return existing[0];
  }

  const [created] = await db
    .insert(workspaces)
    .values({
      slug: DEFAULT_WORKSPACE_SLUG,
      name: payload?.name ?? "NEXORA Enterprise Workspace",
      organization: payload?.organization ?? "Primary Organization",
      operatorName: payload?.operatorName ?? "Workspace Owner",
      operatorRole: payload?.operatorRole ?? "Principal Architect",
      connectedSources: payload?.connectedSources ?? ["src/"],
      activeDivisions: payload?.activeDivisions ?? [
        "context",
        "developer",
        "verify",
        "agents",
        "workflows",
      ],
    })
    .returning();

  return created;
}

export async function recordAuditLog(params: {
  workspaceId?: string | null;
  division: string;
  action: string;
  actor: string;
  metadata?: Record<string, unknown>;
}) {
  const db = getDb();
  if (!db) return;

  await db.insert(auditLogs).values({
    workspaceId: params.workspaceId ?? null,
    division: params.division,
    action: params.action,
    actor: params.actor,
    metadata: params.metadata ?? {},
  });
}

export async function getRecentAuditLogs(limit = 20) {
  const db = getDb();
  if (!db) return [];

  return db
    .select()
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}
