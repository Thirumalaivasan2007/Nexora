"use client";

import React from "react";
import {
  Books,
  ChartLineUp,
  Compass,
  Cube,
  Database,
  FlowArrow,
  GraduationCap,
  Graph,
  LockKey,
  PlugsConnected,
  Robot,
  ShieldCheck,
  SquaresFour,
  TerminalWindow,
} from "@phosphor-icons/react";
import { getDivisionAccent } from "@/lib/divisions";

interface DivisionIconProps {
  id: string;
  size?: number;
  className?: string;
  weight?: "regular" | "bold" | "fill" | "duotone";
  colored?: boolean;
}

export function DivisionIcon({
  id,
  size = 18,
  className = "",
  weight = "duotone",
  colored = false,
}: DivisionIconProps) {
  const accent = getDivisionAccent(id);
  const style = colored ? { color: accent.cssVar } : undefined;
  const props = { size, className, weight, style, "aria-hidden": true as const };

  switch (id) {
    case "overview":
    case "hub":
      return <Compass {...props} />;
    case "context":
      return <Graph {...props} />;
    case "developer":
      return <TerminalWindow {...props} />;
    case "verify":
      return <ShieldCheck {...props} />;
    case "agents":
      return <Robot {...props} />;
    case "workflows":
      return <FlowArrow {...props} />;
    case "twin":
      return <Cube {...props} />;
    case "security":
      return <LockKey {...props} />;
    case "learning":
      return <GraduationCap {...props} />;
    case "business":
      return <ChartLineUp {...props} />;
    case "data":
      return <Database {...props} />;
    case "research":
      return <Books {...props} />;
    case "operations":
      return <PlugsConnected {...props} />;
    case "platform":
    default:
      return <SquaresFour {...props} />;
  }
}

export function DivisionBadge({
  id,
  size = 18,
  boxSize = "md",
  className = "",
}: {
  id: string;
  size?: number;
  boxSize?: "sm" | "md" | "lg";
  className?: string;
}) {
  const accent = getDivisionAccent(id);
  const boxDim =
    boxSize === "sm"
      ? "h-7 w-7 rounded-lg"
      : boxSize === "lg"
      ? "h-11 w-11 rounded-xl"
      : "h-9 w-9 rounded-xl";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center border backdrop-blur-sm transition-transform duration-150 ease-[var(--ease-out)] ${boxDim} ${className}`}
      style={{
        backgroundColor: `color-mix(in srgb, ${accent.cssVar} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${accent.cssVar} 34%, transparent)`,
        color: accent.cssVar,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.22), 0 4px 12px color-mix(in srgb, ${accent.cssVar} 16%, transparent)`,
      }}
    >
      <DivisionIcon id={id} size={size} weight="duotone" />
    </span>
  );
}
