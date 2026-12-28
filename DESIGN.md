# NEXORA Design System

## Design Direction

**Luminous Liquid Glass & Chromatic Bento** — inspired by Apple Liquid Glass refractive depth paired with Raycast/Linear command clarity and division-wide chromatic organization across all 13 enterprise intelligence engines.

- **Light Mode (Frosted Daylight Pearl):** Luminous pearl canvas (`#F3F6FC`), subtle indigo/cyan/emerald atmospheric aurora wash, frosted translucent white panels (`rgba(255, 255, 255, 0.80)` with `backdrop-filter: blur(20px) saturate(165%)`), top specular rim highlights, and high-contrast slate ink (`#0F172A`).
- **Dark Mode (Obsidian Liquid Glass):** Deep space obsidian canvas (`#080B12`), soft indigo/cyan/violet atmospheric mesh orbs, deep translucent smoked-glass surfaces (`rgba(17, 23, 38, 0.72)` with `backdrop-filter: blur(22px) saturate(175%)`), crisp hairline specular edges, and crisp off-white typography (`#F8FAFC`).
- **Chromatic Multi-Division System:** Each of the 13 divisions carries an intentional semantic hue (Cobalt, Cyan, Emerald, Violet, Amber, Indigo, Rose, Teal, Fuchsia, Coral) across frosted icon badges, active selection pills, and trace nodes while keeping primary body copy strictly high contrast (`>= 4.5:1`).

## Semantic Color Tokens (`src/app/globals.css`)

| Role | Light Value | Dark Value | Usage |
| --- | --- | --- | --- |
| `--bg-canvas` | `#F3F6FC` | `#080B12` | Application backdrop beneath atmospheric mesh |
| `--bg-rail` | `#EBF0FA` | `#0E1320` | Collapsible frosted sidebar rail |
| `--bg-surface` | `#FFFFFF` | `#121928` | Base opaque/mix surface for frosted panels |
| `--bg-subtle` | `#EEF3FC` | `#182133` | Nested controls & segmented pill tracks |
| `--text-primary` | `#0F172A` | `#F8FAFC` | Headings, body, active labels |
| `--text-secondary` | `#334155` | `#CBD5E1` | Supporting copy, descriptions |
| `--text-muted` | `#475569` | `#94A3B8` | Timestamps, secondary metadata |
| `--border-default` | `#D7E0F0` | `#243047` | Panel & input boundaries |
| `--accent-primary` | `#2563EB` | `#3B82F6` | Primary liquid gradient CTA & focus indicator |
| `--status-verified` | `#059669` | `#34D399` | Verified evidence & emerald checks |
| `--status-warning` | `#B45309` | `#FBBF24` | Attention & drift warnings |
| `--status-danger` | `#BE123C` | `#FB7185` | Blocked gates & security alerts |
| `--status-info` | `#0284C7` | `#38BDF8` | Delegated agent & trace states |

## Typography & Layout Architecture

- **Primary Sans (`--font-sans`):** `Schibsted Grotesk` (self-hosted `.woff2` via `next/font/local`).
- **Technical Mono (`--font-mono`):** `JetBrains Mono` (self-hosted `.woff2` via `next/font/local`) for OTP tiles, telemetry metrics, API routes, code diffs, and tabular numerals.
- **Anti-Slop Craft Rules:** Full hairline specular borders on rounded containers (no single-side border stripes), solid accessible text ink without gradient text clipping, and `@supports not (backdrop-filter)` opaque fallbacks.
