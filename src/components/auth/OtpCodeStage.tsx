"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle,
  Clock,
  EnvelopeOpen,
  LockKey,
  ShieldCheck,
} from "@phosphor-icons/react";
import { Button, StatusBadge } from "@/components/ui/Primitives";

interface OtpCodeStageProps {
  email: string;
  value: string;
  onChange: (nextCode: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onResend: () => Promise<void> | void;
  onEditAction: () => void;
  editLabel: string;
  submitLabel: string;
  submitting: boolean;
  previewCode: string | null;
  infoMsg: string | null;
  hasError?: boolean;
  verifiedSuccess?: boolean;
  shakeTick?: number;
  stageLabel?: string;
}

export function OtpCodeStage({
  email,
  value,
  onChange,
  onSubmit,
  onResend,
  onEditAction,
  editLabel,
  submitLabel,
  submitting,
  previewCode,
  infoMsg,
  hasError = false,
  verifiedSuccess = false,
  shakeTick = 0,
  stageLabel = "6-Digit Verification Code",
}: OtpCodeStageProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(600);
  const [resendCooldown, setResendCooldown] = useState<number>(25);

  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
  const filledCount = digits.filter(Boolean).length;
  const isComplete = filledCount === 6;

  useEffect(() => {
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (shakeTick <= 0 || !gridRef.current) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    gridRef.current.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-7px)" },
        { transform: "translateX(7px)" },
        { transform: "translateX(-5px)" },
        { transform: "translateX(5px)" },
        { transform: "translateX(-2px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 360, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
    );
  }, [shakeTick]);

  const applyMultiDigits = (startIndex: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) return;
    const next = [...digits];
    const start = cleaned.length >= 6 ? 0 : startIndex;
    for (let i = 0; i < 6 && start + i < 6; i++) {
      if (cleaned[i]) next[start + i] = cleaned[i];
    }
    onChange(next.join("").slice(0, 6));
    const targetFocus = Math.min(5, start + cleaned.length - 1);
    inputRefs.current[targetFocus]?.focus();
  };

  const setDigitAt = (index: number, rawChar: string) => {
    const cleaned = rawChar.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      onChange(next.join(""));
      return;
    }

    if (cleaned.length >= 6 || cleaned.length > 2) {
      applyMultiDigits(index, cleaned);
      return;
    }

    const existing = digits[index];
    const single =
      cleaned.length === 2 && existing
        ? cleaned[0] === existing
          ? cleaned[1]
          : cleaned[0]
        : cleaned.slice(-1);

    const next = [...digits];
    next[index] = single;
    onChange(next.join(""));
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace") {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        const next = [...digits];
        next[index - 1] = "";
        onChange(next.join(""));
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (
    index: number,
    e: React.ClipboardEvent<HTMLInputElement>
  ) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    applyMultiDigits(pasted.length >= 6 ? 0 : index, pasted);
  };

  const handleResendClick = async () => {
    setSecondsLeft(600);
    setResendCooldown(25);
    await onResend();
    inputRefs.current[0]?.focus();
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const radialCircumference = 2 * Math.PI * 16;
  const radialOffset = radialCircumference * (1 - secondsLeft / 600);

  return (
    <form onSubmit={onSubmit} className="space-y-4 otp-stage-enter">
      {/* Architectural Glassmorphic Telemetry Header */}
      <div className="relative overflow-hidden rounded-lg border border-line-strong bg-surface/85 backdrop-blur-md p-3.5 space-y-3 shadow-[var(--shadow-md)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-[var(--accent-text)]">
              <EnvelopeOpen size={16} weight="duotone" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-ink-muted">
                Verification dispatched to
              </div>
              <div className="truncate font-mono text-xs font-semibold text-ink">
                {email}
              </div>
            </div>
          </div>

          <StatusBadge
            tone={isComplete ? "verified" : hasError ? "danger" : "info"}
            label={
              isComplete
                ? "6/6 Locked"
                : hasError
                ? "Check Code"
                : `${filledCount}/6 Digits`
            }
            className="shrink-0 whitespace-nowrap"
          />
        </div>

        {/* Live Signal Bridge SVG + Countdown Ring */}
        <div className="flex items-center justify-between gap-3 rounded-md border border-line-subtle bg-canvas px-3 py-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span
              className={`inline-block h-2 w-2 shrink-0 rounded-full transition-colors ${
                isComplete
                  ? "bg-[var(--status-verified)]"
                  : "bg-[var(--accent-primary)]"
              }`}
            />
            <svg
              viewBox="0 0 120 12"
              preserveAspectRatio="none"
              className="h-3 w-full min-w-[40px] flex-1 overflow-visible"
              aria-hidden="true"
            >
              <line
                x1="0"
                y1="6"
                x2="120"
                y2="6"
                stroke="var(--border-default)"
                strokeWidth="1.5"
              />
              <line
                x1="0"
                y1="6"
                x2="120"
                y2="6"
                stroke={
                  isComplete ? "var(--status-verified)" : "var(--accent-primary)"
                }
                strokeWidth="2"
                strokeLinecap="round"
                className={isComplete ? "" : "otp-beam-flow"}
              />
            </svg>
            {isComplete ? (
              <CheckCircle
                size={16}
                weight="fill"
                className="text-[var(--status-verified)] shrink-0 otp-digit-pop"
                aria-hidden="true"
              />
            ) : (
              <ShieldCheck
                size={16}
                weight="duotone"
                className="text-[var(--accent-text)] shrink-0"
                aria-hidden="true"
              />
            )}
          </div>

          {/* Radial Expiry Timer */}
          <div className="flex items-center gap-1.5 pl-2 border-l border-line-subtle shrink-0">
            <svg viewBox="0 0 38 38" className="h-6 w-6 -rotate-90" aria-hidden="true">
              <circle
                cx="19"
                cy="19"
                r="16"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="3"
              />
              <circle
                cx="19"
                cy="19"
                r="16"
                fill="none"
                stroke={
                  secondsLeft < 60
                    ? "var(--status-danger)"
                    : isComplete
                    ? "var(--status-verified)"
                    : "var(--accent-primary)"
                }
                strokeWidth="3"
                strokeDasharray={radialCircumference}
                strokeDashoffset={radialOffset}
                strokeLinecap="round"
                className="transition-[stroke-dashoffset] duration-700 ease-linear"
              />
            </svg>
            <div className="font-mono text-[11px] font-medium text-ink-secondary tabular-nums flex items-center gap-1">
              <Clock size={11} aria-hidden="true" />
              <span>
                {mins}:{secs}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Preview Code or Confirmation Notice */}
      {previewCode ? (
        <div className="rounded-md border border-[color-mix(in_srgb,var(--status-warning)_35%,transparent)] bg-[var(--status-warning-soft)] p-3 text-xs text-ink flex flex-wrap items-center justify-between gap-2">
          <span>
            Preview verification code for <strong>{email}</strong>
          </span>
          <button
            type="button"
            onClick={() => setDigitAt(0, previewCode)}
            className="rounded border border-line bg-canvas px-2 py-1 font-mono font-bold tracking-widest text-ink hover:bg-hover transition-colors cursor-pointer"
            title="Click to auto-fill OTP"
          >
            {previewCode}
          </button>
        </div>
      ) : (
        <div className="rounded-md border border-[color-mix(in_srgb,var(--status-verified)_35%,transparent)] bg-[var(--status-verified-soft)] px-3 py-2.5 text-xs text-ink">
          {infoMsg ||
            `6-digit code sent to ${email}. Paste or type the digits below.`}
        </div>
      )}

      {/* 6 Optical Digit Slots */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="otp-slot-0"
            className="block text-xs font-medium text-ink"
          >
            {stageLabel}
          </label>
          <span className="text-[11px] text-ink-muted">
            Paste 6 digits anywhere
          </span>
        </div>

        <div
          ref={gridRef}
          className="grid grid-cols-6 gap-2 sm:gap-2.5"
          role="group"
          aria-label="6-digit verification code"
        >
          {digits.map((digit, idx) => {
            const isFocused = focusedIndex === idx;
            return (
              <div
                key={idx}
                style={{ animationDelay: `${idx * 20}ms` }}
                className={`otp-tile-enter relative h-12 sm:h-13 rounded-md border backdrop-blur-sm transition-[transform,border-color,background-color,box-shadow] duration-150 ease-[var(--ease-out)] ${
                  hasError
                    ? "border-[var(--status-danger)] bg-[var(--status-danger-soft)]"
                    : isFocused
                    ? "border-[var(--accent-primary)] bg-surface/95 ring-2 ring-[color-mix(in_srgb,var(--accent-primary)_26%,transparent)] -translate-y-0.5 shadow-[var(--shadow-md)]"
                    : digit
                    ? "border-[color-mix(in_srgb,var(--status-verified)_65%,transparent)] bg-surface/90"
                    : "border-line bg-canvas/90 hover:border-line-strong"
                }`}
              >
                <input
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  id={`otp-slot-${idx}`}
                  type="text"
                  inputMode="numeric"
                  spellCheck={false}
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  maxLength={6}
                  autoFocus={idx === 0}
                  aria-label={`Verification digit ${idx + 1} of 6`}
                  value={digit}
                  onFocus={() => setFocusedIndex(idx)}
                  onChange={(e) => setDigitAt(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  onPaste={(e) => handlePaste(idx, e)}
                  className="absolute inset-0 h-full w-full bg-transparent text-center font-mono text-base sm:text-lg font-semibold text-transparent caret-transparent focus:outline-none"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex h-full w-full items-center justify-center font-mono text-lg font-semibold text-ink tabular-nums"
                >
                  {digit ? (
                    <span
                      key={`${idx}-${digit}`}
                      className="otp-digit-pop inline-block"
                    >
                      {digit}
                    </span>
                  ) : isFocused ? (
                    <span className="otp-caret-blink h-5 w-0.5 rounded-full bg-[var(--accent-primary)]" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-line-strong" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Completion progress track */}
        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-subtle">
          <div
            className={`h-full transition-all duration-200 ease-out ${
              hasError
                ? "bg-[var(--status-danger)]"
                : isComplete
                ? "bg-[var(--status-verified)]"
                : "bg-[var(--accent-primary)]"
            }`}
            style={{ width: `${(filledCount / 6) * 100}%` }}
          />
        </div>
      </div>

      {verifiedSuccess ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[var(--status-verified)]/45 bg-[var(--status-verified-soft)] py-7 px-4 text-center space-y-3 otp-stage-enter">
          <div className="relative flex h-14 w-14 items-center justify-center">
            <span
              aria-hidden="true"
              className="verified-ring-pulse absolute inset-0 rounded-full border-2 border-[var(--status-verified)]"
            />
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--status-verified)] bg-canvas text-[var(--status-verified)] shadow-[var(--shadow-md)]">
              <CheckCircle size={28} weight="fill" aria-hidden="true" />
            </div>
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--status-verified)]">
              Verified &amp; Secured
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              Identity confirmed cleanly. Launching workspace...
            </p>
          </div>
        </div>
      ) : (
        <>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            disabled={value.length !== 6}
            className="w-full btn-ripple"
          >
            <LockKey size={15} aria-hidden="true" />
            <span>{submitting ? "Verifying Code…" : submitLabel}</span>
          </Button>
        </>
      )}

      <div className="flex items-center justify-between text-xs pt-0.5">
        <button
          type="button"
          onClick={onEditAction}
          className="text-ink-muted hover:text-ink cursor-pointer"
        >
          {editLabel}
        </button>
        <button
          type="button"
          disabled={submitting || resendCooldown > 0}
          onClick={handleResendClick}
          className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-50 disabled:no-underline"
        >
          {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
        </button>
      </div>
    </form>
  );
}
