import React from "react";

interface NexoraLogoProps {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}

/**
 * Architectural geometric emblem representing NEXORA's interconnected nodes
 * converging onto a verified execution spine.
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
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="5"
          fill="var(--accent-primary)"
        />
        <path
          d="M8.5 19.5V8.5L19.5 19.5V8.5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <circle cx="8.5" cy="8.5" r="1.75" fill="#FFFFFF" />
        <circle cx="19.5" cy="19.5" r="1.75" fill="#FFFFFF" />
      </svg>
      {withWordmark && (
        <span className="font-semibold tracking-tight text-base text-ink">
          NEXORA
        </span>
      )}
    </span>
  );
}
