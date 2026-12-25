import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import {
  MFA_PENDING_COOKIE,
  SESSION_COOKIE,
  signMfaPendingJwt,
  signSessionJwt,
  UserRole,
  verifyMfaPendingJwt,
  verifySessionJwt,
} from "./auth-crypto";
import {
  AuthUserRecord,
  isSessionRevoked,
  findUserById,
  listSamlConnections,
  recordAuthSession,
  updateUserRecord,
} from "./auth-store";

export interface ActiveSession {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  provider: string;
  tokenId: string;
}

export async function getServerSession(): Promise<ActiveSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE)?.value;
  if (!raw) return null;

  const payload = await verifySessionJwt(raw);
  if (!payload) return null;

  if (payload.tid && (await isSessionRevoked(payload.tid))) {
    return null;
  }

  const liveUser = await findUserById(payload.sub);
  if (!liveUser || liveUser.status === "pending") return null;

  return {
    userId: liveUser.id,
    email: liveUser.email,
    name: liveUser.name,
    role: liveUser.role,
    mfaEnabled: liveUser.mfaEnabled,
    mfaVerified: payload.mfaVerified,
    provider: payload.provider,
    tokenId: payload.tid,
  };
}

export async function getPendingMfaSession() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(MFA_PENDING_COOKIE)?.value;
  if (!raw) return null;
  return verifyMfaPendingJwt(raw);
}

export async function issueFullSessionResponse(
  user: AuthUserRecord,
  provider: string,
  mfaVerified: boolean,
  body: Record<string, unknown> = {}
) {
  const tid = crypto.randomUUID();
  const jwt = await signSessionJwt({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    provider,
    mfaVerified,
    tid,
  });

  await recordAuthSession({ userId: user.id, tokenId: tid, provider });
  await updateUserRecord(user.id, { lastLoginAt: new Date() });

  const response = NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mfaEnabled: user.mfaEnabled,
      provider,
    },
    ...body,
  });

  setCookieOnResponse(response, SESSION_COOKIE, jwt, 60 * 60 * 24 * 7);
  response.cookies.delete(MFA_PENDING_COOKIE);
  return response;
}

export async function issueMfaChallengeResponse(
  user: AuthUserRecord,
  provider: string
) {
  const pendingJwt = await signMfaPendingJwt({
    sub: user.id,
    email: user.email,
    provider,
  });

  const response = NextResponse.json({
    ok: true,
    requiresMfa: true,
    email: user.email,
  });

  setCookieOnResponse(response, MFA_PENDING_COOKIE, pendingJwt, 60 * 10);
  return response;
}

export function setCookieOnResponse(
  response: NextResponse,
  name: string,
  value: string,
  maxAgeSeconds: number
) {
  response.cookies.set(name, value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production" && getAppBaseUrl().startsWith("https://"),
    maxAge: maxAgeSeconds,
  });
}

export async function requireApiSession(allowedRoles?: UserRole[]): Promise<
  | { session: ActiveSession; errorResponse?: never }
  | { session?: never; errorResponse: NextResponse }
> {
  const session = await getServerSession();
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required. Sign in to access this workspace endpoint." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Permission denied. Role "${session.role}" cannot perform this action (requires ${allowedRoles.join(" or ")}).`,
        },
        { status: 403 }
      ),
    };
  }

  return { session };
}

export function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
    "http://localhost:3000"
  );
}

export async function getProviderCatalog() {
  const samlList = await listSamlConnections();
  return {
    password: true,
    emailOtp: true,
    totpMfa: true,
    smtpConfigured: Boolean(
      process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
    ),
    oauth: {
      google: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      github: Boolean(
        process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
      ),
      microsoft: Boolean(
        process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET
      ),
      oidc: Boolean(
        process.env.OIDC_CLIENT_ID &&
          process.env.OIDC_CLIENT_SECRET &&
          process.env.OIDC_ISSUER_URL
      ),
      oidcName: process.env.OIDC_DISPLAY_NAME?.trim() || "Enterprise OIDC",
    },
    samlConnections: samlList
      .filter((s) => s.active)
      .map((s) => ({
        id: s.id,
        name: s.name,
        domain: s.domain,
        defaultRole: s.defaultRole,
      })),
  };
}

function createSmtpTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || "587");
  const from = process.env.SMTP_FROM?.trim() || "no-reply@nexora.example";

  if (!host || !user || !pass) return null;

  return {
    from,
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    }),
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendOtpEmail(
  toEmail: string,
  code: string,
  contextLabel = "sign-in"
): Promise<{ deliveredVia: "smtp" | "local_preview"; previewCode?: string }> {
  const smtp = createSmtpTransporter();
  if (smtp) {
    await smtp.transporter.sendMail({
      from: smtp.from,
      to: toEmail,
      subject: `Your NEXORA ${contextLabel} code: ${code}`,
      text: `Your one-time NEXORA ${contextLabel} verification code is ${code}. It expires in 10 minutes.`,
    });

    return { deliveredVia: "smtp" };
  }

  return {
    deliveredVia: "local_preview",
    previewCode: code,
  };
}

export async function sendInviteEmail(params: {
  toEmail: string;
  inviteeName: string;
  fromAdmin: string;
  role: UserRole;
  acceptUrl: string;
}): Promise<{ deliveredVia: "smtp" | "local_preview" }> {
  const smtp = createSmtpTransporter();
  if (smtp) {
    const safeAdmin = escapeHtml(params.fromAdmin);
    const safeName = escapeHtml(params.inviteeName || params.toEmail);
    const safeRole = escapeHtml(params.role);
    const safeUrl = escapeHtml(params.acceptUrl);

    await smtp.transporter.sendMail({
      from: smtp.from,
      to: params.toEmail,
      subject: `${params.fromAdmin} invited you to join NEXORA`,
      text: `Hi ${params.inviteeName || params.toEmail},\n\n${params.fromAdmin} has invited you to join NEXORA as ${params.role}.\n\nConfirm and accept your invite here:\n${params.acceptUrl}\n\nYour account stays Pending until you confirm OK.\nThis link expires in 7 days.`,
      html: `
        <div style="font-family:sans-serif;max-width:500px;margin:0 auto">
          <h2 style="color:#111">Workspace Invitation — NEXORA</h2>
          <p>Hi ${safeName},</p>
          <p><strong>${safeAdmin}</strong> has invited you to join the NEXORA Enterprise Intelligence Platform with role <strong>${safeRole}</strong>.</p>
          <p>Your account will remain <strong>Pending</strong> until you open the link below and confirm.</p>
          <p style="margin:24px 0">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600">Review &amp; Confirm Invite</a>
          </p>
          <p style="color:#666;font-size:12px">This invitation expires in 7 days. If you do not recognize this request, you can decline it from the link.</p>
        </div>
      `,
    });

    return { deliveredVia: "smtp" };
  }

  return { deliveredVia: "local_preview" };
}
