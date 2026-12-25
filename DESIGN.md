# NEXORA Design System

## Design Direction

**Architectural Precision & Technical Instrument Grid** — built for serious, sustained enterprise intelligence work rather than decorative AI landing-page styling.

- **Light Mode (Default — Daylight Engineering Room)**: Warm architectural paper ground (`#F7F7F5`), muted rail (`#EFEFEA`), crisp elevated panels (`#FFFFFF`), high-contrast ink (`#111315`), and 1px hairline rules (`#DCDCD4`).
- **Dark Mode (Control Room)**: Deep obsidian graphite (`#0D0F12`), rail (`#12151A`), elevated surface (`#161A20`), primary ink (`#F2F4F7`), and hairline borders (`#272D37`).
- **Committed Functional Accent**: Blueprint Cobalt (`#1D4ED8` light / `#2563EB` fill & `#60A5FA` text dark) reserved strictly for primary actions, active selections, and trace paths.

## Semantic Color Tokens (`src/app/globals.css`)

| Role | Light Value | Dark Value | Usage |
| --- | --- | --- | --- |
| `--bg-canvas` | `#F7F7F5` | `#0D0F12` | Application canvas |
| `--bg-rail` | `#EFEFEA` | `#12151A` | Collapsible sidebar & closing bands |
| `--bg-surface` | `#FFFFFF` | `#161A20` | Primary panels, tables, header |
| `--bg-subtle` | `#F1F1EC` | `#1C2129` | Nested code/excerpt blocks, controls |
| `--text-primary` | `#111315` | `#F2F4F7` | Headings, body, active nav |
| `--text-secondary` | `#3F454D` | `#BCC3CE` | Supporting copy, secondary metadata |
| `--text-muted` | `#585E67` | `#939CA8` | Timestamps, secondary labels |
| `--border-default` | `#DCDCD4` | `#272D37` | Panel & input borders |
| `--accent-primary` | `#1D4ED8` | `#2563EB` | Primary buttons, focus indicators |
| `--status-verified` | `#0F766E` | `#34D399` | Verified evidence & passing checks |
| `--status-warning` | `#B45309` | `#FBBF24` | Drift detected & missing requirements |
| `--status-danger` | `#BE123C` | `#FB7185` | Blocked gates & hallucination risks |
| `--status-info` | `#0369A1` | `#38BDF8` | Delegated agent & trace states |

## Typography

- **Primary Sans (`--font-sans`)**: `Schibsted Grotesk` (self-hosted variable `.woff2` via `next/font/local`) for display headings, navigation, body copy, and dense enterprise tables.
- **Technical Mono (`--font-mono`)**: `JetBrains Mono` (self-hosted variable `.woff2` via `next/font/local`) strictly for file paths, API endpoints, diff blocks, tokens, JWT/JSON/Regex utilities, and `tabular-nums` telemetry.
- **Anti-Slop Typography Rules**: No eyebrow/kicker labels above headings, no gradient text fills, and no decorative `01/02/03` numbering outside genuine sequential wizards.

## Layout & Navigation Architecture

- **Persuade Surfaces (`/`, `/onboarding`)**: Single-row navigation, split-screen thesis with an interactive Ask NEXORA live execution trace in the first viewport, and an interactive 13-division inspector ledger.
- **Operate Shell (`/workspace/*`)**: Collapsible left division rail (256px expanded / 64px collapsed + mobile drawer), sticky 56px top bar with breadcrumb, global `Ctrl+K` Command Palette, and light/dark theme toggle.
- **Iconography**: Vector SVG icons exclusively via `@phosphor-icons/react`, paired with text labels and `aria-hidden="true"` or explicit `aria-label` on icon-only buttons.
