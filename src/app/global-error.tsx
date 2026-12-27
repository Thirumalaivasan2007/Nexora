"use client";

import React from "react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh flex flex-col items-center justify-center bg-[#0d0f12] text-[#f2f4f7] px-4 text-center font-sans">
        <h1 className="text-xl font-semibold">Application recovery needed</h1>
        <p className="mt-2 max-w-md text-sm text-[#9ca3af]">
          NEXORA caught an unexpected application error. Reload to resume your session cleanly.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-5 inline-flex h-10 items-center rounded-md bg-[#2563eb] px-5 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
        >
          Reload application
        </button>
      </body>
    </html>
  );
}
