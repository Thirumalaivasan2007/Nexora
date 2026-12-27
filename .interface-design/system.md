# NEXORA Interface Design System

Committed interface specification derived from `DESIGN.md` and `globals.css`.

## Interactive Geometry & Touch Targets
- Button sizes (`Primitives.tsx`):
  - `sm`: `32px` height (`h-8`), `12px` text
  - `md`: `36px` height (`h-9`), `14px` text
  - `lg`: `44px` height (`h-11`), `14px` text
- Primary mobile dock (`WorkspaceShell.tsx`): fixed bottom capsule with `env(safe-area-inset-bottom)` offset, `touch-action: manipulation`, `-webkit-tap-highlight-color: transparent`, `user-select: none`.
- Auth & mobile inputs: minimum `16px` mobile text (`text-base sm:text-sm` or `sm:text-lg`) to prevent iOS Safari zoom.

## Radii & Surfaces
- Panels & Cards: `8px` (`rounded-lg`), `1px` border (`--border-default`), `--bg-surface`
- Inputs & Action Buttons: `6px` (`rounded-md`)
- Status Pills & Floating Capsule Dock: pill (`9999px`) or `4px` (`rounded`)
- Translucent Overlays (`backdrop-blur-md`): Consent Banner, Floating Mobile Dock, Frosted OTP Header.

## Motion Grammar (Compositor-Only + Reduced-Motion Safe)
- Curves:
  - `--ease-out`: `cubic-bezier(0.23, 1, 0.32, 1)` (entrances, press feedback `150ms–160ms`, active `scale(0.97)`)
  - `--ease-in-out`: `cubic-bezier(0.77, 0, 0.175, 1)`
  - `--ease-drawer`: `cubic-bezier(0.32, 0.72, 0, 1)`
- Keyframes: GPU-composited transforms/opacity + `@property --nexora-spin-angle` conic border spin for hero Launch CTA only. Command palette `Ctrl+K` remains instant with zero delay.
- Every transition honors `@media (prefers-reduced-motion: reduce)`.
