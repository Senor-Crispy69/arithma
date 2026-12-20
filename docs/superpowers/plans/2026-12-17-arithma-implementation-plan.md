# Arithma — Tactile Mental-Math Studio Implementation Plan

> **For agentic workers:** Execute this plan stage-by-stage, running `npm run lint && npm test && npm run build` after every stage before committing.

**Goal:** Build Arithma, a local-only, offline-capable PWA mental-math training studio (React 19 + Vite + TypeScript + Tailwind CSS v4 + Vitest + Playwright) implementing all features in `docs/superpowers/specs/2026-12-17-arithma-mental-math-design.md`.

**Architecture:** Strictly isolated pure TypeScript math engine (`src/engine/*`, enforced via ESLint boundary rules) paired with a typed React Context/Reducer persistence store (`src/state/*`, versioned `arithma.v1.*` `localStorage`), CSS custom-property theme tokens (6 themes: 3 light, 3 dark), custom zero-dependency SVG visualizations, Web Audio API synth sound effects, and `vite-plugin-pwa` offline precaching.

**Spec:** `docs/superpowers/specs/2026-12-17-arithma-mental-math-design.md`

---

## Global Constraints
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, zero implicit `any`, zero placeholders or `TODO`s.
- Pure `src/engine/**` files must have zero React/DOM/browser global imports or references.
- Offline-first: bundle local variable fonts (`@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono`) with zero external network requests.
- macOS 12.7.6 host constraint: install packages with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` and run Playwright against installed Chrome (`channel: 'chrome'`).

---

## Stages & Checklists

- [ ] **Pre-Stage:** Commit spec (`docs/superpowers/specs/2026-12-17-arithma-mental-math-design.md`) and implementation plan (`docs/superpowers/plans/2026-12-17-arithma-implementation-plan.md`).
- [ ] **Stage 0 (Scaffold):** Initialize `package.json`, TypeScript configs, Vite + Tailwind v4 + `vite-plugin-pwa` + Vitest (`vite.config.ts`), ESLint engine boundary (`eslint.config.js`), Playwright config (`playwright.config.ts`), `vercel.json`, PNG/SVG icon generator (`scripts/generate-icons.mjs`), 6 themes + WCAG AA contrast tests (`src/themes/themes.ts`, `src/themes/themes.test.ts`), CSS tokens + reduced motion (`src/index.css`), and initial shell (`src/main.tsx`, `src/App.tsx`). Verify `lint && test && build`.
- [ ] **Stage 1 (Sprint Engine):** TDD implementation of `src/engine/types.ts`, `src/engine/rng.ts` (`rng.test.ts`), `src/engine/sprint.ts` (`sprint.test.ts` — Zetamac-style ranges, 10,000-draw property test, buffer auto-submit evaluator), and `src/engine/scoring.ts` (`scoring.test.ts` — canonical config fingerprint, slowest-op tie-breaks, PBs, DST-safe streaks). Verify `lint && test && build`.
- [ ] **Stage 2 (Storage & Sprint UI):** Implement `src/state/storage.ts` (`storage.test.ts` — versioned `arithma.v1.*`, corrupt-key recovery, quota half-trim, bounded 500 runs / 400 days), `src/state/store.tsx`, `src/utils/sound.ts`, `src/utils/seed.ts`, hooks (`useReducedMotion`, `useKeypadVisible`, `useHashRoute`), chrome (`TopBar`, `FooterBar`, `NumericKeypad`, `SettingsSheet`, `ShortcutModal`, `PwaUpdateToast`), and `src/screens/SprintScreen.tsx` (`SprintScreen.test.tsx`). Verify `lint && test && build`.
- [ ] **Stage 3 (42 Tricks & Mastery Engine):** TDD implementation of all 42 tricks across 6 families (`addition.ts`, `subtraction.ts`, `specialMultipliers.ts`, `multiplicationPatterns.ts`, `squaring.ts`, `division.ts`, `index.ts`) + `tricks.test.ts` (21,000+ generated checks verifying integer answers, arithmetic equivalence, cue predicates, and 2–4 dynamic number-specific hint steps), plus `src/engine/mastery.ts` (`mastery.test.ts`). Verify `lint && test && build`.
- [ ] **Stage 4 (Library & Practice UI):** Implement `src/components/MasteryRing.tsx`, `src/screens/LibraryScreen.tsx` (`LibraryScreen.test.tsx`), `src/screens/PracticeScreen.tsx` (`PracticeScreen.test.tsx`), and slowest-op routing from Sprint Summary. Verify `lint && test && build`.
- [ ] **Stage 5 (Stats & Portability):** TDD implementation of `src/engine/export.ts` (`export.test.ts`), `src/components/ProgressChart.tsx`, `src/components/CalendarHeatmap.tsx`, and `src/screens/StatsScreen.tsx` (`StatsScreen.test.tsx` — KPIs, PB spotlights, breakdowns, last 25 runs, CSV/JSON export, validated JSON import, two-step reset). Verify `lint && test && build`.
- [ ] **Stage 6 (Polish, A11y, Offline PWA & E2E):** Create `e2e/arithma.spec.ts` covering seeded 30s Sprint + PB + slowest-op handoff, Library & Practice loop, Stats heatmap & JSON Export/Reset/Import round-trip, 375×667 mobile keypad zero-scroll, reduced-motion + `@axe-core/playwright` across light & dark themes, and offline Service Worker reload with zero external requests. Verify `lint && test && build && test:e2e`.
