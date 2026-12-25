import { NextRequest, NextResponse } from "next/server";
import {
  MFA_PENDING_COOKIE,
  SESSION_COOKIE,
  verifyMfaPendingJwt,
  verifySessionJwt,
} from "@/lib/auth-crypto";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;

  if (sessionToken) {
    const verified = await verifySessionJwt(sessionToken);
    if (verified) {
      return NextResponse.next();
    }
  }

  const nextParam = encodeURIComponent(`${pathname}${search}`);
  const mfaPendingToken = request.cookies.get(MFA_PENDING_COOKIE)?.value;

  if (mfaPendingToken) {
    const pending = await verifyMfaPendingJwt(mfaPendingToken);
    if (pending) {
      return NextResponse.redirect(
        new URL(`/login?step=mfa&next=${nextParam}`, request.url)
      );
    }
  }

  return NextResponse.redirect(
    new URL(`/login?next=${nextParam}`, request.url)
  );
}

export const config = {
  matcher: ["/workspace", "/workspace/:path*", "/onboarding"],
};
