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

interface DivisionIconProps {
  id: string;
  size?: number;
  className?: string;
  weight?: "regular" | "bold" | "fill" | "duotone";
}

export function DivisionIcon({
  id,
  size = 18,
  className = "",
  weight = "regular",
}: DivisionIconProps) {
  const props = { size, className, weight, "aria-hidden": true as const };

  switch (id) {
    case "overview":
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
