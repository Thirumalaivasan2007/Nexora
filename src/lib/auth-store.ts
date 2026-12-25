import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  auditLogs,
  authSessions,
  invitations,
  mfaRecoveryCodes,
  oauthAccounts,
  otpCodes,
  samlConnections,
  users,
} from "@/db/schema";
import { sha256, UserRole } from "./auth-crypto";

export type UserStatus = "active" | "pending";
export type InviteStatus = "pending" | "accepted" | "declined" | "revoked";

export interface AuthUserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string | null;
  role: UserRole;
  mfaEnabled: boolean;
  mfaSecret: string | null;
  emailVerified: boolean;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface SamlConnectionRecord {
  id: string;
  name: string;
  domain: string;
  idpEntityId: string;
  ssoUrl: string;
  certificatePem: string;
  defaultRole: UserRole;
  active: boolean;
  createdAt: string;
}

export interface AuthAuditRecord {
  id: number | string;
  division: string;
  action: string;
  actor: string;
  createdAt: string;
}

export interface InviteRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  invitedBy: string;
  token: string;
  status: InviteStatus;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

interface LocalAuthFileData {
  users: AuthUserRecord[];
  oauthAccounts: Array<{
    id: string;
    userId: string;
    provider: string;
    providerAccountId: string;
  }>;
  otpCodes: Array<{
    id: string;
    email: string;
    codeHash: string;
    purpose: string;
    attempts: number;
    expiresAt: string;
    consumedAt: string | null;
  }>;
  recoveryCodes: Array<{
    id: string;
    userId: string;
    codeHash: string;
    usedAt: string | null;
  }>;
  samlConnections: SamlConnectionRecord[];
  sessions: Array<{
    tokenId: string;
    userId: string;
    provider: string;
    expiresAt: string;
    revokedAt: string | null;
  }>;
  auditLogs: AuthAuditRecord[];
  invites: InviteRecord[];
}

const LOCAL_FILE = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "data",
  "nexora-auth-store.json"
);

function readLocalStore(): LocalAuthFileData {
  try {
    if (fs.existsSync(LOCAL_FILE)) {
      const raw = fs.readFileSync(LOCAL_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalAuthFileData>;
      return {
        users: (parsed.users ?? []).map((u) => ({
          ...u,
          status: u.status === "pending" ? "pending" : "active",
        })),
        oauthAccounts: parsed.oauthAccounts ?? [],
        otpCodes: parsed.otpCodes ?? [],
        recoveryCodes: parsed.recoveryCodes ?? [],
        samlConnections: parsed.samlConnections ?? [],
        sessions: parsed.sessions ?? [],
        auditLogs: parsed.auditLogs ?? [],
        invites: (parsed.invites ?? []).map((inv) => ({
          ...inv,
          name: inv.name ?? "",
          status:
            inv.status ??
            (inv.acceptedAt ? "accepted" : "pending"),
          createdAt: inv.createdAt ?? new Date().toISOString(),
        })),
      };
    }
  } catch {
    // Re-initialize on corrupt local file
  }
  return {
    users: [],
    oauthAccounts: [],
    otpCodes: [],
    recoveryCodes: [],
    samlConnections: [],
    sessions: [],
    auditLogs: [],
    invites: [],
  };
}

function writeLocalStore(data: LocalAuthFileData) {
  fs.mkdirSync(path.dirname(LOCAL_FILE), { recursive: true });
  fs.writeFileSync(LOCAL_FILE, JSON.stringify(data, null, 2), "utf8");
}

function normalizeRole(role: string): UserRole {
  if (role === "admin" || role === "developer" || role === "viewer") return role;
  return "developer";
}

function normalizeUserStatus(status?: string | null): UserStatus {
  return status === "pending" ? "pending" : "active";
}

function normalizeInviteStatus(status?: string | null): InviteStatus {
  if (
    status === "accepted" ||
    status === "declined" ||
    status === "revoked" ||
    status === "pending"
  ) {
    return status;
  }
  return "pending";
}

function mapDbUser(u: typeof users.$inferSelect): AuthUserRecord {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    passwordHash: u.passwordHash,
    role: normalizeRole(u.role),
    mfaEnabled: u.mfaEnabled,
    mfaSecret: u.mfaSecret,
    emailVerified: u.emailVerified,
    status: normalizeUserStatus(u.status),
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  };
}

function mapDbInvite(i: typeof invitations.$inferSelect): InviteRecord {
  return {
    id: i.id,
    email: i.email,
    name: i.name,
    role: normalizeRole(i.role),
    invitedBy: i.invitedBy,
    token: i.token,
    status: normalizeInviteStatus(i.status),
    expiresAt: i.expiresAt.toISOString(),
    acceptedAt: i.acceptedAt?.toISOString() ?? null,
    createdAt: i.createdAt.toISOString(),
  };
}

export async function recordAuthAudit(params: {
  division?: string;
  action: string;
  actor: string;
  metadata?: Record<string, unknown>;
}) {
  const db = getDb();
  const division = params.division ?? "Auth & Security";
  if (db) {
    try {
      await db.insert(auditLogs).values({
        division,
        action: params.action,
        actor: params.actor,
        metadata: params.metadata ?? {},
      });
      return;
    } catch {
      // Fall through to local fallback if table not pushed yet
    }
  }

  const store = readLocalStore();
  store.auditLogs.unshift({
    id: Date.now(),
    division,
    action: params.action,
    actor: params.actor,
    createdAt: new Date().toISOString(),
  });
  store.auditLogs = store.auditLogs.slice(0, 50);
  writeLocalStore(store);
}

export async function getAuthAuditLogs(limit = 20): Promise<AuthAuditRecord[]> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(limit);
      return rows.map((r) => ({
        id: r.id,
        division: r.division,
        action: r.action,
        actor: r.actor,
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      // Fallback
    }
  }

  return readLocalStore().auditLogs.slice(0, limit);
}

export async function countUsers(): Promise<number> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db.select({ id: users.id }).from(users);
      return rows.length;
    } catch {
      // Fallback
    }
  }
  return readLocalStore().users.length;
}

export async function findUserByEmail(email: string): Promise<AuthUserRecord | null> {
  const clean = email.trim().toLowerCase();
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.email, clean))
        .limit(1);
      if (rows[0]) return mapDbUser(rows[0]);
      return null;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  return store.users.find((u) => u.email === clean) ?? null;
}

export async function findUserById(id: string): Promise<AuthUserRecord | null> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.id, id))
        .limit(1);
      if (rows[0]) return mapDbUser(rows[0]);
      return null;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  return store.users.find((u) => u.id === id) ?? null;
}

export async function listUsers(): Promise<AuthUserRecord[]> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(100);
      return rows.map(mapDbUser);
    } catch {
      // Fallback
    }
  }

  return readLocalStore().users;
}

export async function createUser(input: {
  email: string;
  name: string;
  passwordHash: string | null;
  role: UserRole;
  emailVerified?: boolean;
  status?: UserStatus;
}): Promise<AuthUserRecord> {
  const cleanEmail = input.email.trim().toLowerCase();
  const status = input.status ?? "active";
  const db = getDb();
  if (db) {
    try {
      const [created] = await db
        .insert(users)
        .values({
          email: cleanEmail,
          name: input.name.trim(),
          passwordHash: input.passwordHash,
          role: input.role,
          emailVerified: input.emailVerified ?? false,
          status,
        })
        .returning();
      return mapDbUser(created);
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const record: AuthUserRecord = {
    id: crypto.randomUUID(),
    email: cleanEmail,
    name: input.name.trim(),
    passwordHash: input.passwordHash,
    role: input.role,
    mfaEnabled: false,
    mfaSecret: null,
    emailVerified: input.emailVerified ?? false,
    status,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };
  store.users.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function updateUserRecord(
  userId: string,
  patch: Partial<{
    name: string;
    passwordHash: string | null;
    role: UserRole;
    mfaEnabled: boolean;
    mfaSecret: string | null;
    emailVerified: boolean;
    lastLoginAt: Date;
    status: UserStatus;
  }>
) {
  const db = getDb();
  if (db) {
    try {
      await db.update(users).set(patch).where(eq(users.id, userId));
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.users = store.users.map((u) => {
    if (u.id !== userId) return u;
    return {
      ...u,
      name: patch.name !== undefined ? patch.name : u.name,
      passwordHash:
        patch.passwordHash !== undefined ? patch.passwordHash : u.passwordHash,
      role: patch.role ?? u.role,
      mfaEnabled: patch.mfaEnabled ?? u.mfaEnabled,
      mfaSecret:
        patch.mfaSecret !== undefined ? patch.mfaSecret : u.mfaSecret,
      emailVerified: patch.emailVerified ?? u.emailVerified,
      status: patch.status ?? u.status ?? "active",
      lastLoginAt: patch.lastLoginAt
        ? patch.lastLoginAt.toISOString()
        : u.lastLoginAt,
    };
  });
  writeLocalStore(store);
}

export async function deletePendingUserByEmail(email: string) {
  const cleanEmail = email.trim().toLowerCase();
  const db = getDb();
  if (db) {
    try {
      await db
        .delete(users)
        .where(and(eq(users.email, cleanEmail), eq(users.status, "pending")));
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.users = store.users.filter(
    (u) => !(u.email === cleanEmail && u.status === "pending")
  );
  writeLocalStore(store);
}

export async function linkOAuthAccount(params: {
  userId: string;
  provider: string;
  providerAccountId: string;
}) {
  const db = getDb();
  if (db) {
    try {
      const existing = await db
        .select()
        .from(oauthAccounts)
        .where(
          and(
            eq(oauthAccounts.provider, params.provider),
            eq(oauthAccounts.providerAccountId, params.providerAccountId)
          )
        )
        .limit(1);
      if (existing.length === 0) {
        await db.insert(oauthAccounts).values(params);
      }
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const exists = store.oauthAccounts.some(
    (a) =>
      a.provider === params.provider &&
      a.providerAccountId === params.providerAccountId
  );
  if (!exists) {
    store.oauthAccounts.push({
      id: crypto.randomUUID(),
      ...params,
    });
    writeLocalStore(store);
  }
}

export async function createInvite(params: {
  email: string;
  name?: string;
  role: UserRole;
  invitedBy: string;
}): Promise<InviteRecord> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName =
    params.name?.trim() ||
    cleanEmail.split("@")[0].replace(/[._-]+/g, " ");
  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const db = getDb();
  if (db) {
    try {
      // Mark previous pending invites for same email as revoked
      await db
        .update(invitations)
        .set({ status: "revoked" })
        .where(
          and(eq(invitations.email, cleanEmail), eq(invitations.status, "pending"))
        );

      const [created] = await db
        .insert(invitations)
        .values({
          email: cleanEmail,
          name: cleanName,
          role: params.role,
          invitedBy: params.invitedBy,
          token,
          status: "pending",
          expiresAt,
        })
        .returning();
      return mapDbInvite(created);
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.invites = store.invites.map((i) =>
    i.email === cleanEmail && i.status === "pending"
      ? { ...i, status: "revoked" as const }
      : i
  );
  const record: InviteRecord = {
    id: crypto.randomUUID(),
    email: cleanEmail,
    name: cleanName,
    role: params.role,
    invitedBy: params.invitedBy,
    token,
    status: "pending",
    expiresAt: expiresAt.toISOString(),
    acceptedAt: null,
    createdAt: new Date().toISOString(),
  };
  store.invites.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function findInviteByToken(token: string): Promise<InviteRecord | null> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(invitations)
        .where(eq(invitations.token, token))
        .limit(1);
      if (rows[0]) return mapDbInvite(rows[0]);
      return null;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  return store.invites.find((i) => i.token === token) ?? null;
}

export async function findInviteById(id: string): Promise<InviteRecord | null> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(invitations)
        .where(eq(invitations.id, id))
        .limit(1);
      if (rows[0]) return mapDbInvite(rows[0]);
      return null;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  return store.invites.find((i) => i.id === id) ?? null;
}

export async function acceptInvite(token: string): Promise<boolean> {
  const now = new Date();
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(invitations)
        .where(and(eq(invitations.token, token), eq(invitations.status, "pending")))
        .limit(1);
      const invite = rows[0];
      if (!invite || invite.expiresAt < now) return false;
      await db
        .update(invitations)
        .set({ status: "accepted", acceptedAt: now })
        .where(eq(invitations.id, invite.id));
      return true;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const invite = store.invites.find(
    (i) => i.token === token && i.status === "pending" && !i.acceptedAt
  );
  if (!invite) return false;
  if (new Date(invite.expiresAt) < now) return false;
  invite.status = "accepted";
  invite.acceptedAt = now.toISOString();
  writeLocalStore(store);
  return true;
}

export async function declineInvite(token: string): Promise<boolean> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(invitations)
        .where(and(eq(invitations.token, token), eq(invitations.status, "pending")))
        .limit(1);
      const invite = rows[0];
      if (!invite) return false;
      await db
        .update(invitations)
        .set({ status: "declined" })
        .where(eq(invitations.id, invite.id));
      return true;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const invite = store.invites.find(
    (i) => i.token === token && i.status === "pending"
  );
  if (!invite) return false;
  invite.status = "declined";
  writeLocalStore(store);
  return true;
}

export async function revokeInvite(id: string): Promise<InviteRecord | null> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(invitations)
        .where(eq(invitations.id, id))
        .limit(1);
      const invite = rows[0];
      if (!invite) return null;
      await db
        .update(invitations)
        .set({ status: "revoked" })
        .where(eq(invitations.id, id));
      return mapDbInvite({ ...invite, status: "revoked" });
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const invite = store.invites.find((i) => i.id === id);
  if (!invite) return null;
  invite.status = "revoked";
  writeLocalStore(store);
  return invite;
}

export async function listInvites(): Promise<InviteRecord[]> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(invitations)
        .orderBy(desc(invitations.createdAt))
        .limit(100);
      return rows.map(mapDbInvite);
    } catch {
      // Fallback
    }
  }

  return readLocalStore().invites;
}

export async function createOtpCode(params: {
  email: string;
  code: string;
  purpose: "login" | "mfa" | "register" | "invite";
}) {
  const cleanEmail = params.email.trim().toLowerCase();
  const codeHash = sha256(params.code);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  const db = getDb();
  if (db) {
    try {
      await db.insert(otpCodes).values({
        email: cleanEmail,
        codeHash,
        purpose: params.purpose,
        attempts: 0,
        expiresAt,
      });
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.otpCodes.unshift({
    id: crypto.randomUUID(),
    email: cleanEmail,
    codeHash,
    purpose: params.purpose,
    attempts: 0,
    expiresAt: expiresAt.toISOString(),
    consumedAt: null,
  });
  store.otpCodes = store.otpCodes.slice(0, 100);
  writeLocalStore(store);
}

export async function verifyAndConsumeOtp(params: {
  email: string;
  code: string;
  purpose: "login" | "mfa" | "register" | "invite";
}): Promise<boolean> {
  const cleanEmail = params.email.trim().toLowerCase();
  const candidateHash = sha256(params.code.trim());
  const now = new Date();

  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(otpCodes)
        .where(
          and(
            eq(otpCodes.email, cleanEmail),
            eq(otpCodes.purpose, params.purpose),
            isNull(otpCodes.consumedAt),
            gt(otpCodes.expiresAt, now)
          )
        )
        .orderBy(desc(otpCodes.createdAt))
        .limit(1);

      const latest = rows[0];
      if (!latest || latest.attempts >= 5) return false;

      if (latest.codeHash !== candidateHash) {
        await db
          .update(otpCodes)
          .set({ attempts: latest.attempts + 1 })
          .where(eq(otpCodes.id, latest.id));
        return false;
      }

      await db
        .update(otpCodes)
        .set({ consumedAt: now })
        .where(eq(otpCodes.id, latest.id));
      return true;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const latest = store.otpCodes.find(
    (c) =>
      c.email === cleanEmail &&
      c.purpose === params.purpose &&
      !c.consumedAt &&
      new Date(c.expiresAt) > now
  );
  if (!latest || latest.attempts >= 5) return false;

  if (latest.codeHash !== candidateHash) {
    latest.attempts += 1;
    writeLocalStore(store);
    return false;
  }

  latest.consumedAt = now.toISOString();
  writeLocalStore(store);
  return true;
}

export async function replaceRecoveryCodes(userId: string, plainCodes: string[]) {
  const hashes = plainCodes.map((c) => sha256(c.toUpperCase()));
  const db = getDb();
  if (db) {
    try {
      await db
        .delete(mfaRecoveryCodes)
        .where(eq(mfaRecoveryCodes.userId, userId));
      await db.insert(mfaRecoveryCodes).values(
        hashes.map((codeHash) => ({ userId, codeHash }))
      );
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.recoveryCodes = store.recoveryCodes.filter((r) => r.userId !== userId);
  for (const codeHash of hashes) {
    store.recoveryCodes.push({
      id: crypto.randomUUID(),
      userId,
      codeHash,
      usedAt: null,
    });
  }
  writeLocalStore(store);
}

export async function consumeRecoveryCode(
  userId: string,
  plainCode: string
): Promise<boolean> {
  const candidate = sha256(plainCode.trim().toUpperCase());
  const now = new Date();
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(mfaRecoveryCodes)
        .where(
          and(
            eq(mfaRecoveryCodes.userId, userId),
            eq(mfaRecoveryCodes.codeHash, candidate),
            isNull(mfaRecoveryCodes.usedAt)
          )
        )
        .limit(1);
      if (!rows[0]) return false;
      await db
        .update(mfaRecoveryCodes)
        .set({ usedAt: now })
        .where(eq(mfaRecoveryCodes.id, rows[0].id));
      return true;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const match = store.recoveryCodes.find(
    (r) => r.userId === userId && r.codeHash === candidate && !r.usedAt
  );
  if (!match) return false;
  match.usedAt = now.toISOString();
  writeLocalStore(store);
  return true;
}

export async function recordAuthSession(params: {
  userId: string;
  tokenId: string;
  provider: string;
}) {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const db = getDb();
  if (db) {
    try {
      await db.insert(authSessions).values({
        userId: params.userId,
        tokenId: params.tokenId,
        provider: params.provider,
        expiresAt,
      });
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.sessions.unshift({
    tokenId: params.tokenId,
    userId: params.userId,
    provider: params.provider,
    expiresAt: expiresAt.toISOString(),
    revokedAt: null,
  });
  store.sessions = store.sessions.slice(0, 100);
  writeLocalStore(store);
}

export async function revokeSession(tokenId: string) {
  if (!tokenId) return;
  const now = new Date();
  const db = getDb();
  if (db) {
    try {
      await db
        .update(authSessions)
        .set({ revokedAt: now })
        .where(eq(authSessions.tokenId, tokenId));
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.sessions = store.sessions.map((s) =>
    s.tokenId === tokenId ? { ...s, revokedAt: now.toISOString() } : s
  );
  writeLocalStore(store);
}

export async function isSessionRevoked(tokenId: string): Promise<boolean> {
  if (!tokenId) return false;
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select({ revokedAt: authSessions.revokedAt })
        .from(authSessions)
        .where(eq(authSessions.tokenId, tokenId))
        .limit(1);
      return Boolean(rows[0]?.revokedAt);
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const match = store.sessions.find((s) => s.tokenId === tokenId);
  return Boolean(match?.revokedAt);
}

export async function listSamlConnections(): Promise<SamlConnectionRecord[]> {
  const db = getDb();
  if (db) {
    try {
      const rows = await db
        .select()
        .from(samlConnections)
        .orderBy(desc(samlConnections.createdAt));
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        domain: r.domain,
        idpEntityId: r.idpEntityId,
        ssoUrl: r.ssoUrl,
        certificatePem: r.certificatePem,
        defaultRole: normalizeRole(r.defaultRole),
        active: r.active,
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      // Fallback
    }
  }

  return readLocalStore().samlConnections;
}

export async function createSamlConnection(input: {
  name: string;
  domain: string;
  idpEntityId: string;
  ssoUrl: string;
  certificatePem: string;
  defaultRole: UserRole;
}): Promise<SamlConnectionRecord> {
  const db = getDb();
  if (db) {
    try {
      const [created] = await db
        .insert(samlConnections)
        .values({
          name: input.name.trim(),
          domain: input.domain.trim().toLowerCase(),
          idpEntityId: input.idpEntityId.trim(),
          ssoUrl: input.ssoUrl.trim(),
          certificatePem: input.certificatePem.trim(),
          defaultRole: input.defaultRole,
          active: true,
        })
        .returning();
      return {
        id: created.id,
        name: created.name,
        domain: created.domain,
        idpEntityId: created.idpEntityId,
        ssoUrl: created.ssoUrl,
        certificatePem: created.certificatePem,
        defaultRole: normalizeRole(created.defaultRole),
        active: created.active,
        createdAt: created.createdAt.toISOString(),
      };
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  const record: SamlConnectionRecord = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    domain: input.domain.trim().toLowerCase(),
    idpEntityId: input.idpEntityId.trim(),
    ssoUrl: input.ssoUrl.trim(),
    certificatePem: input.certificatePem.trim(),
    defaultRole: input.defaultRole,
    active: true,
    createdAt: new Date().toISOString(),
  };
  store.samlConnections.unshift(record);
  writeLocalStore(store);
  return record;
}

export async function deleteSamlConnection(id: string) {
  const db = getDb();
  if (db) {
    try {
      await db.delete(samlConnections).where(eq(samlConnections.id, id));
      return;
    } catch {
      // Fallback
    }
  }

  const store = readLocalStore();
  store.samlConnections = store.samlConnections.filter((c) => c.id !== id);
  writeLocalStore(store);
}
