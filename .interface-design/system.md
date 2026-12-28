# NEXORA Interface Design System

Committed interface specification derived from `DESIGN.md` and `src/app/globals.css`.

## Liquid Glass Materials & Fallbacks
- `.liquid-glass`: `color-mix(in srgb, var(--bg-surface) 78%, transparent)` + `backdrop-filter: blur(20px) saturate(165%)`, full `1px` specular border, soft top rim `inset 0 1px 0 var(--glass-highlight)`, with opaque `--bg-surface` fallback under `@supports not (backdrop-filter: blur(1px))`.
- `.liquid-glass-elevated`: Richer frost (`84%` surface + `blur(24px) saturate(180%)`) for sticky headers, Auth/OTP stages, Landing proof frame, Command Palette, and Floating Mobile Dock.
- `.nexora-mesh-bg`: Multi-hue indigo/cyan/emerald atmospheric glow layer fixed behind content (`pointer-events: none`) with reduced-motion gating.

## Interactive Geometry & Button Microinteractions
- Button sizes (`Primitives.tsx`):
  - `sm`: `32px` height (`h-8`), `12px` text
  - `md`: `36px` height (`h-9`), `14px` text
  - `lg`: `44px` height (`h-11`), `14px` text
- Microinteraction behaviors:
  - `primary`: Vibrant liquid cobalt-indigo gradient fill + specular top rim + `.btn-ripple` radial click pulse + `-translate-y-px` hover glow + `active:scale-[0.97]`.
  - `secondary`: Frosted glass surface + `.btn-fill-center` radial sweep on hover + `active:scale-[0.97]`.
  - Interactive pills/cards: `.btn-scale-lift`, `.btn-neon-glow`, `.btn-border-spin` (hero Launch CTA), `.ring-dashed-orbit` & liquid `scaleY` (Cumulo upload cloud), Reel 2 orbital emerald check ripple (`.verified-ring-pulse`).
- Mobile polish: `env(safe-area-inset-bottom)`, `touch-manipulation`, `-webkit-tap-highlight-color: transparent`, minimum `16px` mobile input typography.
