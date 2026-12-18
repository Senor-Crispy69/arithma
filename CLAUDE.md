# Swiftsum

Swiftsum is a mental-math trainer: timed arithmetic sprints, a library of calculation tricks
(Academy), trick practice modes (Arena) and progress stats. It is a Vite + React + TypeScript
SPA styled with Tailwind v4.

`ARITHMA_REBUILD_PLAN.md` is the full spec and build plan. Work one phase at a time, exactly as
listed in its "Build phases" table. Copy the _features_ of the reference site only: use our own
name (Swiftsum), colors, trick names and wording, never its branding or text.

## Folder rules

```
src/
  engine/      pure TypeScript, no React, no DOM, no storage; 100% unit-tested
    rng.ts       seeded RNG
    sprint.ts    problem generator + answer check
    scoring.ts   per-op latency, bottleneck, PBs, streaks
    types.ts     Run, Problem, SprintConfig, Profile
    tricks/      one file per trick family (Phase 4)
  state/       Zustand store + localStorage persistence and migrations
  sync/        Firebase adapter (optional phase)
  screens/     one component per screen
  components/  reusable UI pieces
  themes/      CSS variables per theme
e2e/           Playwright specs
```

- `src/engine/` must not import React, react-dom, or anything from `state/`, `screens/`,
  `components/` or `sync/` (ESLint enforces this). UI code calls engine functions, never
  the other way round.
- Engine functions take their inputs explicitly: randomness comes from an `Rng` argument and
  "now" or the time zone come from parameters, never `Math.random()` or `Date.now()` inside.
- No `any`. Keep functions small and typed. Tests sit next to the code as `*.test.ts`.
- Engine changes are written test-first.

## Commands

| Command              | What it does                             |
| -------------------- | ---------------------------------------- |
| `npm run dev`        | Vite dev server on http://localhost:5173 |
| `npm test`           | Vitest unit tests (run once)             |
| `npm run test:watch` | Vitest in watch mode                     |
| `npm run e2e`        | Playwright end-to-end tests (`e2e/`)     |
| `npm run build`      | Type-check (`tsc -b`) and build          |
| `npm run lint`       | ESLint                                   |
| `npm run format`     | Prettier                                 |

Playwright runs on the locally installed Google Chrome (`channel: 'chrome'` in
`playwright.config.ts`), because its bundled Chromium does not support macOS 12. On CI or a newer
OS you can drop the channel and run `npx playwright install chromium`.

## Finishing a phase

Always run `npm test`, `npm run lint` and `npm run build` (plus `npm run e2e` once UI exists)
before declaring a phase done, and fix any failures.
