# Arithma — Tactile Mental-Math Studio

> *Precision arithmetic at keystroke speed.*

Arithma is a local-only, offline-ready mental-math training studio built with React 19, Vite, TypeScript, and Tailwind CSS v4.

## Features
- **Sprint Mode:** Zetamac-style timed arithmetic (`+`, `−`, `×`, `÷`) across `30s`, `60s`, and `120s` with instant keystroke auto-submit, custom range presets (`Standard`, `Gentle`, `Heavy`, `Custom`), config-fingerprinted Personal Bests, per-operation latency breakdown, and one-click slowest-operation Practice routing.
- **42-Trick Library:** 6 balanced families × 7 tricks (`Addition`, `Subtraction`, `Special Multipliers`, `Multiplication Patterns`, `Squaring`, `Division`) with recognition cues, explanations, worked examples, and fresh sample generators.
- **Adaptive Practice Mode:** Drill a single trick, a family, or all 42 tricks mixed (timed or untimed). Trick names stay hidden until solved, `H` reveals progressive number-specific hint steps, `R`/`Space` pauses for full step inspection, and continuous `0–100%` mastery drives adaptive selection.
- **Stats & Portability:** Daily streaks, PB spotlights, custom SVG performance trend chart, 52-week calendar heatmap, per-operation & per-trick breakdowns, last 25 runs log, RFC 4180 CSV export, validated JSON backup export/import, and two-step guarded data reset.
- **Ergonomics:** 3 light & 3 dark WCAG AA themes, Web Audio API synthesized feedback, Zen mode (`Z`), full keyboard shortcuts (`?`), tiered `prefers-reduced-motion` support, touch-friendly `375×667` layout with custom numeric keypad, and PWA offline precaching.

## Architecture
- `src/engine/` — Pure TypeScript math, RNG, scoring, 42 tricks, mastery, and export modules (isolated from React/DOM via ESLint `no-restricted-imports` & `no-restricted-globals`).
- `src/state/` — React Context/Reducer store synced to versioned `localStorage` (`arithma.v1.*`).
- `src/screens/` & `src/components/` — Accessible, zero-layout-shift studio UI and custom SVG visualizations.

## Commands
- `npm run dev` — Start local Vite dev server
- `npm run lint` — Run ESLint (including pure-engine boundary enforcement)
- `npm test` — Run Vitest unit & component tests
- `npm run build` — TypeScript check + production build + Workbox service worker
- `npm run test:e2e` — Build production bundle and run Playwright E2E + Axe a11y + offline PWA suite
