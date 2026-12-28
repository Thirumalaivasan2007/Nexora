import React from "react";

interface NexoraLogoProps {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}

/**
 * Luminous Liquid Glass prism emblem representing NEXORA's interconnected nodes
 * converging across the execution spine.
 */
export function NexoraLogo({
  size = 24,
  withWordmark = true,
  className = "",
}: NexoraLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_4px_10px_rgba(37,99,235,0.28)]"
      >
        <defs>
          <linearGradient id="nexora-prism-grad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="55%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="7"
          fill="url(#nexora-prism-grad)"
        />
        <rect
          x="2"
          y="2"
          width="24"
          height="24"
          rx="6.5"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="1"
        />
        <path
          d="M8.5 19.5V8.5L19.5 19.5V8.5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8.5" cy="8.5" r="1.85" fill="#FFFFFF" />
        <circle cx="19.5" cy="19.5" r="1.85" fill="#67E8F9" />
      </svg>
      {withWordmark && (
        <span className="font-semibold tracking-tight text-base text-ink">
          NEXORA
        </span>
      )}
    </span>
  );
}
