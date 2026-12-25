import { Suspense } from "react";
import { InviteAcceptPortal } from "@/components/auth/InviteAcceptPortal";

async function InviteLoader({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <InviteAcceptPortal token={token} />;
}

export default function InviteAcceptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-canvas" />}>
      <InviteLoader params={params} />
    </Suspense>
  );
}
