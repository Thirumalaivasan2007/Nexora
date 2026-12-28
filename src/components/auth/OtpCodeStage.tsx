"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle,
  Clock,
  Key,
  LockKey,
  ShieldCheck,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/Primitives";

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
  continueHref?: string;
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
  continueHref = "/workspace",
  shakeTick = 0,
  stageLabel = "Verify Security Code",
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
        { transform: "translateX(-8px)" },
        { transform: "translateX(8px)" },
        { transform: "translateX(-5px)" },
        { transform: "translateX(5px)" },
        { transform: "translateX(-2px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 360, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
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

  return (
    <form onSubmit={onSubmit} className="space-y-5 otp-stage-enter">
      {/* Reel 2 Glassy Key Emblem & Dispatch Header */}
      <div className="flex flex-col items-center text-center space-y-2.5 pt-1">
        <div
          className={`relative flex h-14 w-14 items-center justify-center rounded-2xl border backdrop-blur-xl transition-all duration-300 ${
            verifiedSuccess
              ? "border-[var(--status-verified)]/60 bg-[var(--status-verified-soft)] text-[var(--status-verified)] shadow-[0_0_28px_rgba(16,185,129,0.34)]"
              : hasError
              ? "border-[var(--status-danger)]/60 bg-[var(--status-danger-soft)] text-[var(--status-danger)] shadow-[0_0_24px_rgba(244,63,94,0.28)]"
              : "border-[color-mix(in_srgb,var(--accent-primary)_45%,var(--glass-border))] bg-[var(--accent-soft)] text-[var(--accent-text)] shadow-[0_0_26px_rgba(59,130,246,0.28)]"
          }`}
        >
          {verifiedSuccess ? (
            <CheckCircle size={28} weight="fill" aria-hidden="true" />
          ) : (
            <Key size={26} weight="duotone" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            {verifiedSuccess ? "Verified Successfully" : stageLabel}
          </h2>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {verifiedSuccess
              ? "Identity verified cleanly. Opening your workspace..."
              : "Enter the 6-digit security code dispatched to"}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full liquid-glass px-3 py-1 font-mono text-xs font-medium text-ink">
            <ShieldCheck size={13} className="text-[var(--status-verified)] shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[230px]">{email}</span>
          </span>
          {!verifiedSuccess && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums backdrop-blur-sm ${
                secondsLeft < 60
                  ? "border-[var(--status-danger)]/45 bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                  : "border-line bg-subtle/80 text-ink-secondary"
              }`}
            >
              <Clock size={12} aria-hidden="true" />
              <span>
                {mins}:{secs}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Preview Code or Confirmation Notice */}
      {!verifiedSuccess && previewCode && (
        <div className="rounded-xl border border-[color-mix(in_srgb,var(--status-warning)_38%,transparent)] bg-[var(--status-warning-soft)] p-3 text-xs text-ink flex flex-wrap items-center justify-between gap-2 backdrop-blur-md">
          <span>
            Preview code for <strong>{email}</strong>
          </span>
          <button
            type="button"
            onClick={() => setDigitAt(0, previewCode)}
            className="btn-scale-lift rounded-lg border border-line bg-surface px-2.5 py-1 font-mono font-bold tracking-widest text-ink hover:bg-hover cursor-pointer"
            title="Click to auto-fill OTP"
          >
            {previewCode}
          </button>
        </div>
      )}

      {!verifiedSuccess && !previewCode && infoMsg && (
        <div className="rounded-xl border border-[color-mix(in_srgb,var(--status-info)_35%,transparent)] bg-[var(--status-info-soft)] px-3.5 py-2.5 text-center text-xs text-ink backdrop-blur-md">
          {infoMsg}
        </div>
      )}

      {/* Reel 2 Animated Collapse into Double Emerald Ripple Shield OR 6 Glass Digit Slots */}
      {verifiedSuccess ? (
        <div className="space-y-4 otp-stage-enter">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--status-verified)]/45 bg-[var(--status-verified-soft)] py-7 px-4 text-center space-y-3 backdrop-blur-xl shadow-[0_0_32px_rgba(16,185,129,0.2)]">
            <div className="relative flex h-16 w-16 items-center justify-center">
              <span
                aria-hidden="true"
                className="verified-ring-pulse absolute inset-0 rounded-full border-2 border-[var(--status-verified)]"
              />
              <span
                aria-hidden="true"
                className="verified-ring-pulse-delayed absolute inset-0 rounded-full border border-[var(--status-verified)]/80"
              />
              <div className="flex h-13 w-13 items-center justify-center rounded-full border border-[var(--status-verified)] bg-surface text-[var(--status-verified)] shadow-[var(--shadow-md)]">
                <CheckCircle size={30} weight="fill" aria-hidden="true" />
              </div>
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--status-verified)]">
                Verified &amp; Secured
              </div>
              <p className="text-xs text-ink-secondary mt-0.5">
                Redirecting you to your workspace now...
              </p>
            </div>
          </div>

          <a
            href={continueHref}
            className="btn-ripple inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--status-verified)] px-5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(5,150,105,0.34)] hover:brightness-110 transition-all"
          >
            <span>Verified &amp; Secured — Enter Workspace</span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="otp-slot-0"
                className="block text-xs font-medium text-ink-secondary"
              >
                {filledCount}/6 digits entered
              </label>
              <span className="text-[11px] text-ink-muted">
                Paste code anytime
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
                    style={{
                      animationDelay: `${idx * (submitting ? 70 : 25)}ms`,
                    }}
                    className={`${
                      submitting ? "otp-tile-verifying" : "otp-tile-enter"
                    } relative h-13 sm:h-14 rounded-xl border backdrop-blur-xl transition-[transform,border-color,background-color,box-shadow] duration-150 ease-[var(--ease-out)] ${
                      hasError
                        ? "border-[var(--status-danger)] bg-[var(--status-danger-soft)] shadow-[0_0_16px_rgba(244,63,94,0.25)]"
                        : isFocused
                        ? "-translate-y-1 scale-[1.04] border-[var(--accent-primary)] bg-surface/95 shadow-[inset_0_1px_0_var(--glass-highlight),0_0_20px_rgba(59,130,246,0.34)]"
                        : digit
                        ? "border-[color-mix(in_srgb,var(--status-verified)_65%,transparent)] bg-surface/88 shadow-[inset_0_1px_0_var(--glass-highlight),0_4px_12px_rgba(16,185,129,0.16)]"
                        : "border-[var(--glass-border)] bg-canvas/70 hover:border-line-strong shadow-[inset_0_1px_0_var(--glass-highlight)]"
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
                      className="absolute inset-0 h-full w-full bg-transparent text-center font-mono text-base sm:text-xl font-bold text-transparent caret-transparent focus:outline-none"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none flex h-full w-full items-center justify-center font-mono text-xl font-bold text-ink tabular-nums"
                    >
                      {digit ? (
                        <span
                          key={`${idx}-${digit}`}
                          className="otp-digit-pop inline-block"
                        >
                          {digit}
                        </span>
                      ) : isFocused ? (
                        <span className="otp-caret-blink h-6 w-0.5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_10px_var(--accent-primary)]" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-line-strong" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Frosted completion track */}
            <div className="h-1 w-full overflow-hidden rounded-full bg-subtle/80">
              <div
                className={`h-full transition-all duration-200 ease-out rounded-full ${
                  hasError
                    ? "bg-[var(--status-danger)]"
                    : isComplete
                    ? "bg-[var(--status-verified)]"
                    : "bg-[image:var(--accent-gradient)]"
                }`}
                style={{ width: `${(filledCount / 6) * 100}%` }}
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            disabled={value.length !== 6}
            className={`w-full ${isComplete && !submitting ? "btn-border-spin" : ""}`}
          >
            <LockKey size={16} aria-hidden="true" />
            <span>{submitting ? "Verifying Code…" : submitLabel}</span>
            {!submitting && <ArrowRight size={16} aria-hidden="true" />}
          </Button>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
            <button
              type="button"
              onClick={onEditAction}
              className="text-ink-muted hover:text-ink transition-colors cursor-pointer"
            >
              {editLabel}
            </button>
            <div className="text-ink-muted">
              Didn&apos;t receive the code?{" "}
              <button
                type="button"
                disabled={submitting || resendCooldown > 0}
                onClick={handleResendClick}
                className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-55 disabled:no-underline"
              >
                {resendCooldown > 0 ? `Resend in 00:${String(resendCooldown).padStart(2, "0")}` : "Resend OTP"}
              </button>
            </div>
          </div>
        </>
      )}
    </form>
  );
}
