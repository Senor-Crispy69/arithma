# Mental-math trainer: rebuild plan (based on analysis of arithma.web.app)

## 1. What the site is (findings)

**Stack** (from the bundle and HTML): Vite + React SPA, Tailwind v4, Firebase (Auth: email/password + Google; Firestore cloud sync with an offline cache), Framer-Motion-style animation, Lucide icons. Fonts are Inter (UI) and JetBrains Mono (numbers). State is kept in `localStorage` under the key `arithma_v1_state`.

**Four main areas**
1. **Sprint** (Zetamac-style timed arithmetic)
   - Operations: addition, subtraction, multiplication and division, each toggled on or off.
   - Custom operand ranges (A/B min/max for add and multiply; subtract and divide are derived as inverses).
   - Configurable duration, with an "Official 120s" preset that tracks its own personal best.
   - Answers auto-submit when correct, with no Enter key needed. Enter restarts.
   - Results screen: problems solved, average solve time, per-operation latency, "bottleneck" (slowest operation) and a "Drill Slowest" button.
2. **Mental Math Academy / Tricks**: 42 named tricks in 6 families (for example, ×11, ×25, ×99, squaring numbers ending in 5, near-100 multiplication, difference of squares, chunked division, left-to-right addition).
   - Each trick has a "When to use" recognition cue, a core mechanism, worked examples, a live generated sample and step hints.
   - Searchable trick list ("Filter 42 tricks…").
3. **Trick Practice Arena**, with modes:
   - Category Drill (one family)
   - Deep repetition on one trick
   - Mixed Gauntlet (all 42 tricks)
   - Focused 1-minute speed recall
   - Endurance 2-minute sprint
   - Untimed Mastery with step hints

   The trick name stays hidden until you solve it or press H for a hint. The app tracks hints used and mastery.
4. **Stats**
   - Progression curve per filter
   - Personal-bests matrix
   - Daily and best streaks, a consistency heatmap, time practiced
   - Weighted per-operation telemetry and recent runs
   - Export as CSV (sprint history) or a full JSON backup; wipe history

**Global features**
- 6 themes (Obsidian, Alabaster, Nordic Slate, Midnight Amber, Matcha Paper, Carbon Rose) set via `data-theme`
- Sound toggle, Zen mode, reduced-motion support
- A GPU check that switches to a "Lite" mode on weak hardware
- Guest mode (local only) or an account with cross-device sync
- Offline queue ("Queued Offline" → "Syncing…" → "Cloud Synced")

> Use your own name, branding, colors and trick-explanation wording. Copy the *feature set*, not the assets or text.

## 2. Architecture

```
src/
  engine/        pure TS, no React; 100% unit-tested
    rng.ts             seeded RNG
    sprint.ts          problem generator from ranges/ops, answer check
    tricks/            one file per family; each trick = {id, family, cue, mechanism, generate(), steps(problem)}
    scoring.ts         latency per op, bottleneck, PBs, streaks
  state/         Zustand store + persistence (localStorage v1 schema, migrations)
  sync/          Firebase adapter: auth, Firestore runs/profile, offline queue
  screens/       Home, Sprint, SprintResults, Academy, TrickDetail, Arena, Stats, Settings
  components/    NumberPad, AnswerInput (auto-submit), Timer, ThemePicker, Charts, Modal, Toast
  themes/        CSS variables per theme
```

Data model: `Run {id, mode, config, startedAt, durationMs, problems:[{op|trickId, a, b, answer, ms, hinted}]}`, `Profile {themeId, sound, zen, ranges, pbs, streak}`. Firestore path: `users/{uid}/runs/{runId}` plus `users/{uid}` for the profile.

## 3. Build phases (one Claude Code session each; commit after each)

| # | Phase | Deliverable | Done when |
|---|---|---|---|
| 0 | Scaffold | Vite+React+TS+Tailwind, Vitest, Playwright, `CLAUDE.md` with this plan | `npm test` and `npm run dev` work |
| 1 | Sprint engine | generator, ranges, inverse sub/div, timing, scoring | unit tests cover all ops and edge ranges |
| 2 | Sprint UI | config screen, game screen with auto-submit input, results + per-op telemetry | Playwright plays a 10 s sprint |
| 3 | Persistence | store, localStorage schema + migration, PBs, streaks | reload keeps history |
| 4 | Trick library | 42 tricks across 6 families with generators + step explainers | each trick: test that generated problems match its cue, and its steps reach the right answer |
| 5 | Academy + Arena | trick list/search/detail, 6 practice modes, hidden name + H hint | all modes playable |
| 6 | Stats | progression chart, PB matrix, heatmap, recent runs, CSV/JSON export, wipe | charts render from seeded data |
| 7 | Themes & polish | 6 themes, no-flash theme script in `index.html`, sound, zen, reduced motion, Lite mode | Lighthouse a11y ≥ 95 |
| 8 | Accounts & sync (optional) | Firebase Auth (email + Google), Firestore sync, offline queue + status badge | two browsers sync a run |
| 9 | PWA & deploy | service worker, manifest, Firebase Hosting | installable, works offline |

## 4. Tips for working in Claude Code
- Start each session with: "Read CLAUDE.md and ARITHMA_REBUILD_PLAN.md; do Phase N only."
- Write the engine first, with tests first. The UI should only call engine functions.
- For Phase 4, generate tricks in batches of about 7 (one family per prompt) to keep quality high.
- Keep Firebase config in `.env` (`VITE_FIREBASE_*`), never committed. The original ships its public web API key in the bundle, which is normal for Firebase but relies on security rules: write Firestore rules that only let a user read and write `users/{their uid}`.
