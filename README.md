# Arithma — Tactile Mental-Math Studio

> *Precision arithmetic at keystroke speed.*

Arithma is an offline-first mental-math studio built with React 19, Vite, TypeScript and Tailwind CSS v4. After the production app loads and caches its assets, all five protocols work offline without an account.

## Start a run

Pick a protocol, duration and preset, then press Enter or select Start. Answers submit automatically. Sprint supports 30, 60, 120, 180 and 300 seconds. Practice covers 49 tricks in six families. Carry, Factoring and AMC add step-by-step arithmetic, equivalent symbolic answers and word problems.

- Open the command palette with Ctrl/Cmd + K or Esc outside a run. Press ? for shortcuts. During a run, Tab then Enter restarts by default. Swap this with Esc in Behavior.
- Search Settings for the timer, live HUD, error cues, confidence mode, thresholds, touch keypads, self-hosted fonts or audio packs. Appearance includes the compact launcher and the animated Showcase layout.
- Preview 126 built-in themes by hovering or focusing a tile. Star favorites or import a custom JSON palette with six hex colors. The editor checks foreground contrast against both backgrounds.
- Use Stats to explore solve latency, raw and net PPM, accuracy and consistency. Net PPM weights solves per minute by answer-key accuracy. Consistency uses the population standard deviation divided by mean solve time. Select a weakness to launch a targeted drill.
- Replay recordings from a summary or run history. Use the timeline, speed controls and left/right arrows to inspect individual events. Only answer edits enter the recording. Turn off **Save keystroke replays** in Data to retain summary metrics alone on future runs.
- XP includes solves, accuracy, consistency, a daily streak bonus and targeted drills. Local boards use daily, weekly and all-time filters. A local handle adds a friend entry. Exchange invite codes to update self-reported score snapshots.

## Storage and backup

Existing `arithma.v1.*` profiles and schema 1 JSON backups load with defaults for missing preferences. An older solve contributes five XP when its original run lacks an award. Older runs without events retain their summaries. The browser stores up to 500 summaries and 400 activity dates. Each replay holds at most 4,096 events. The oldest recordings expire first under a shared storage budget. Stats exports CSV and a validated JSON backup. Store backups privately because they can include answer edits. The separate local friend list uses invite codes.

## Optional Supabase setup

Leave both environment variables unset for local-only use. For cloud sync, copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the project URL and public client key. Never include a service role key in the client. Enable Google and GitHub sign-in and allow the application origin with a trailing slash as the return URL.

Apply `supabase/migrations/` in numeric order. Migration 0001 creates the tables, run validation triggers, row policies and leaderboard/activity functions. Migration 0002 grants API access.

Signing in syncs history, settings and mastery. Private recordings are stored separately. Claiming a cloud handle publishes completed eligible scores. A local handle remains independent. Pending uploads retry on reconnect and can be retried in Data. Server checks bound duration, timestamps and speed. They do not verify that a human solved each problem.

## Architecture
- `src/engine/` — Pure TypeScript math, RNG, scoring, 49 tricks, mastery, and export modules (isolated from React/DOM via ESLint `no-restricted-imports` & `no-restricted-globals`).
- `src/state/` — React Context/Reducer store synced to versioned `localStorage` (`arithma.v1.*`).
- `src/screens/` & `src/components/` — Accessible, zero-layout-shift studio UI and custom SVG visualizations.

## Commands
- `npm run dev` — Start local Vite dev server
- `npm run lint` — Run ESLint (including pure-engine boundary enforcement)
- `npm test` — Run Vitest unit & component tests
- `npm run build` — TypeScript check + production build + Workbox service worker
- `npm run test:e2e` — Build production bundle and run Playwright E2E + Axe a11y + offline PWA suite
