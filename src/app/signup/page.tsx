import { Suspense } from "react";
import { AuthPortal } from "@/components/auth/AuthPortal";

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <AuthPortal initialMode="signup" />
    </Suspense>
  );
}
