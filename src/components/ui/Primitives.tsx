"use client";

import React from "react";
import {
  CheckCircle,
  Info,
  Moon,
  Prohibit,
  Sun,
  Warning,
} from "@phosphor-icons/react";
import { useTheme } from "./ThemeProvider";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] border border-transparent shadow-[var(--shadow-sm)]",
  secondary:
    "bg-surface text-ink border border-line hover:bg-hover hover:border-line-strong",
  ghost:
    "bg-transparent text-ink-secondary border border-transparent hover:bg-hover hover:text-ink",
  danger:
    "bg-[var(--status-danger)] text-white border border-transparent hover:opacity-90",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-9 px-3.5 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
};

export function buttonClassName(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  className = ""
) {
  return `inline-flex items-center justify-center rounded-md font-medium transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-[var(--ease-out)] cursor-pointer select-none touch-manipulation active:scale-[0.97] ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;
}

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${buttonClassName(variant, size, className)} disabled:opacity-50 disabled:cursor-not-allowed`}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      )}
      {children}
    </button>
  );
}

export type StatusTone = "verified" | "warning" | "danger" | "info" | "neutral";

interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  className?: string;
}

const badgeStyles: Record<StatusTone, string> = {
  verified:
    "bg-[var(--status-verified-soft)] text-[var(--status-verified)] border-[color-mix(in_srgb,var(--status-verified)_25%,transparent)]",
  warning:
    "bg-[var(--status-warning-soft)] text-[var(--status-warning)] border-[color-mix(in_srgb,var(--status-warning)_25%,transparent)]",
  danger:
    "bg-[var(--status-danger-soft)] text-[var(--status-danger)] border-[color-mix(in_srgb,var(--status-danger)_25%,transparent)]",
  info:
    "bg-[var(--status-info-soft)] text-[var(--status-info)] border-[color-mix(in_srgb,var(--status-info)_25%,transparent)]",
  neutral: "bg-subtle text-ink-secondary border-line",
};

export function StatusBadge({
  tone,
  label,
  className = "",
}: StatusBadgeProps) {
  const iconProps = { size: 13, weight: "bold" as const, "aria-hidden": true as const };

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium tabular-nums sm:whitespace-nowrap ${badgeStyles[tone]} ${className}`}
    >
      {tone === "verified" && <CheckCircle {...iconProps} className="shrink-0" />}
      {tone === "warning" && <Warning {...iconProps} className="shrink-0" />}
      {tone === "danger" && <Prohibit {...iconProps} className="shrink-0" />}
      {tone === "info" && <Info {...iconProps} className="shrink-0" />}
      {tone === "neutral" && (
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
        />
      )}
      <span className="min-w-0 break-words">{label}</span>
    </span>
  );
}

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Panel({
  padded = false,
  className = "",
  children,
  ...rest
}: PanelProps) {
  return (
    <div
      className={`rounded-lg border border-line bg-surface ${padded ? "p-5" : ""} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

interface PanelHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export function PanelHeader({
  title,
  description,
  actions,
}: PanelHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {description && (
          <p className="mt-0.5 text-xs text-ink-muted">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {actions}
        </div>
      )}
    </div>
  );
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={`inline-flex items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:bg-hover hover:text-ink transition-colors duration-150 cursor-pointer ${
        compact ? "h-9 w-9" : "h-9 px-3 gap-2 text-xs font-medium"
      }`}
    >
      {isDark ? (
        <Sun size={16} aria-hidden="true" />
      ) : (
        <Moon size={16} aria-hidden="true" />
      )}
      {!compact && <span>{isDark ? "Light" : "Dark"}</span>}
    </button>
  );
}

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export function TabStrip<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap items-center gap-1 border-b border-line pb-px"
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              active
                ? "text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[var(--accent-primary)]"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" && (
              <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary tabular-nums">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
