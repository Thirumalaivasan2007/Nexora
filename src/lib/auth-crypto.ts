import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { SignJWT, jwtVerify } from "jose";

export type UserRole = "admin" | "developer" | "viewer";

export const SESSION_COOKIE = "nexora_session";
export const MFA_PENDING_COOKIE = "nexora_mfa_pending";
export const OAUTH_STATE_COOKIE = "nexora_oauth_state";

export interface SessionTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  provider: string;
  mfaVerified: boolean;
  tid: string;
}

export interface MfaPendingPayload {
  sub: string;
  email: string;
  provider: string;
}

let cachedDevSecret: Uint8Array | null = null;

function getJwtSecret(): Uint8Array {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return new TextEncoder().encode(envSecret);
  }

  if (cachedDevSecret) return cachedDevSecret;

  const dataDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
  const secretFile = path.join(dataDir, ".nexora-auth-secret");
  try {
    if (fs.existsSync(secretFile)) {
      const stored = fs.readFileSync(secretFile, "utf8").trim();
      if (stored.length >= 32) {
        cachedDevSecret = new TextEncoder().encode(stored);
        return cachedDevSecret;
      }
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretFile, generated, "utf8");
    cachedDevSecret = new TextEncoder().encode(generated);
    return cachedDevSecret;
  } catch {
    cachedDevSecret = new TextEncoder().encode(
      "nexora-ephemeral-dev-fallback-key-change-in-env"
    );
    return cachedDevSecret;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function generateNumericOtp(digits = 6): string {
  const max = 10 ** digits;
  const num = crypto.randomInt(0, max);
  return String(num).padStart(digits, "0");
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const partA = crypto.randomBytes(2).toString("hex").toUpperCase();
    const partB = crypto.randomBytes(2).toString("hex").toUpperCase();
    codes.push(`${partA}-${partB}`);
  }
  return codes;
}

export async function signSessionJwt(
  payload: SessionTokenPayload
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionJwt(
  token: string
): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "admin" &&
        payload.role !== "developer" &&
        payload.role !== "viewer")
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      provider:
        typeof payload.provider === "string" ? payload.provider : "password",
      mfaVerified: Boolean(payload.mfaVerified),
      tid: typeof payload.tid === "string" ? payload.tid : "",
    };
  } catch {
    return null;
  }
}

export async function signMfaPendingJwt(
  payload: MfaPendingPayload
): Promise<string> {
  return new SignJWT({ ...payload, stage: "mfa_pending" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getJwtSecret());
}

export async function verifyMfaPendingJwt(
  token: string
): Promise<MfaPendingPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      payload.stage !== "mfa_pending" ||
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string"
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      provider:
        typeof payload.provider === "string" ? payload.provider : "password",
    };
  } catch {
    return null;
  }
}
