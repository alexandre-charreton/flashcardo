# ADR-002 — Styling: CSS Modules + CSS custom properties

Status: accepted (2026-12-18, Phase 1) · Requirements: US-1.1.3 (now), R22, R51 and dark mode (Phase 4)

## Context
PLAN §2.1 leaves the choice between CSS Modules and Tailwind to the architect. The UI is small (about 10 screens), mobile
first, and needs a dark mode in Phase 4 plus a timer bar whose colour bands are exact (R22). Few dependencies and boring
tooling are preferred.

## Decision
- **CSS Modules** (`*.module.css`, built into Vite, no extra dependency) for component styles, colocated with the component:
  `src/ui/App.module.css`, `src/ui/UpdateBanner.module.css`.
- **One global stylesheet** `src/ui/global.css` (imported once in `main.tsx`) for the reset, the system font stack and the
  **design tokens** as CSS custom properties on `:root` (`--color-bg`, `--color-text`, `--color-accent: #3949ab`,
  `--space-1…4`, `--radius`, `--font-size-…`). Dark mode (Phase 4) overrides the same tokens under
  `@media (prefers-color-scheme: dark)` and `[data-theme="dark"]`.
- Class names are never used as test selectors. Tests use roles, text and `data-testid`.
- Layout rules from Phase 1 on: `box-sizing: border-box` everywhere, `max-width: 100%` on media, no fixed widths over
  320 px, `env(safe-area-inset-*)` padding for fixed bars (the update banner, later the timer bar).

## Alternatives
- **Tailwind CSS 4**: fast to write, but it adds a dependency with a native engine and long class strings in JSX, and the
  agents would have to learn and enforce a second styling vocabulary. Rejected because CSS Modules cover this small UI
  without it.
- **CSS-in-JS (styled-components, emotion)**: runtime cost and React 19 SSR/streaming caveats. Rejected.
- **Plain global CSS**: class-name collisions as screens grow. Rejected.

## Consequences
- No extra packages. Vitest handles `*.module.css` imports without configuration.
- Theme changes go through tokens only. Components must not hard-code colours (the PO can check in review).
