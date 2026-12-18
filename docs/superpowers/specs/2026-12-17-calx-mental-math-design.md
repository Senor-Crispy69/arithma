# CALX — Tactile Mental-Math Studio: Design Specification

**Date:** 2026-12-17  
**Brand Name:** **CALX** (Latin root of *calculus* — "pebble / counter"; tagline: *"Precision arithmetic at keystroke speed."*)  
**Target Stack:** React 19 + Vite + TypeScript (strict) + Tailwind CSS v4 + Vitest + `vite-plugin-pwa`, local-only (`localStorage`), offline-capable PWA, Vercel-ready.

---

## 1. Intent & Why

CALX is a precision mental-math training studio built for speed-arithmetic practitioners, students, engineers, and puzzle enthusiasts who want two complementary skills in one distraction-free workspace:
1. **Raw reflexive speed** on core arithmetic (`+`, `−`, `×`, `÷`) via high-cadence timed Sprints with instant auto-submission and bottleneck diagnostics.
2. **Pattern recognition & algorithmic shortcuts** via a curated 42-trick Mental-Math Library and an adaptive Practice drill mode that hides the trick name until solved, offers progressive step hints (`H`), and tracks continuous `0–100%` mastery per trick.

The experience follows a **Tactile Precision Studio** persona (inspired by Monkeytype and Linear): crisp tabular-monospace numerals, razor-thin hairlines, explicit keyboard keycap affordances, zero layout shift, optional synthesized mechanical/chime audio, a distraction-free Zen mode, full reduced-motion support, and a dedicated mobile on-screen keypad so mobile OS keyboards never squash the viewport.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Pure, unit-tested math engine (`src/engine/*`):** 100% pure TypeScript with deterministic seeded PRNG support, zero React/DOM/Web-API imports (enforced via ESLint `no-restricted-imports`), and comprehensive Vitest unit coverage executed at every build stage.
- **Zero-friction input flow:** Answers submit the exact millisecond typed digits equal the integer answer, with zero Enter-key overhead.
- **42 authentic mental-math tricks across 6 balanced families (7 per family):** Every trick provides a "When to use" recognition cue, concise algebraic/intuitive explanation, 2 static/seeded worked examples with step-by-step breakdowns, and freshly generated integer-answer sample problems on demand.
- **Actionable telemetry:** Per-operation speed & bottleneck drill routing, per-trick `0–100%` rolling mastery, config-fingerprinted personal bests, timezone-safe daily streak & 52-week calendar heatmap, SVG progress charts, recent runs log, and CSV/JSON export + JSON backup import + guarded data reset.
- **Offline & deployable out of the box:** Service worker precaching all static assets (including bundled fonts, zero external CDN dependencies) via `vite-plugin-pwa`, plus `vercel.json` for zero-config Vercel deployment.

### Non-Goals
- User accounts, cloud databases, leaderboards, or remote telemetry (strictly local-only).
- Fractional, decimal, or negative-number answers (every generated Sprint and Trick problem yields a non-negative or positive exact integer answer).
- Heavy UI component libraries or charting packages (all UI primitives and SVG charts/heatmaps are purpose-built and lightweight).

### Anti-Goals (What Would Make This Fail Even If It Technically Works)
- **Stalling typing flow:** Blocking keystrokes during post-solve transitions, requiring `Enter` on right answers, or losing input focus after a solve.
- **Trivial or bogus trick generators:** Generating problems that don't actually match the trick's recognition cue (e.g., generating `43 × 27` for a "Same tens digit, ones sum to 10" trick) or producing non-integer divisions.
- **Mobile viewport breakage:** Letting the iOS/Android virtual keyboard cover the prompt or cause scroll-jumping during a timed run.
- **Janky motion:** Ignoring `prefers-reduced-motion` or animating layout properties (`width`/`height`/`top`) instead of compositor-friendly transforms/opacity.

---

## 3. Constraints

- **Tech Stack:** React + Vite + TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) + Tailwind CSS v4.
- **Persistence:** Versioned `localStorage` under namespace `calx.v1.*` with safe JSON parsing, schema validation, and graceful fallback if storage is full or corrupted.
- **Offline-First Fonts & Assets:** Bundle variable fonts locally via `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono` (or local `.woff2` assets) so offline PWA loads have identical typography with zero Google Fonts network dependency.
- **Repository Handling:** Start completely clean on disk in `/Users/gillianbaldwin/arithma`, committing fresh staged milestones without restoring prior deleted files.
- **Staged Delivery:** Build in discrete stages and run `npm test` (Vitest) + `npm run build` (`tsc -b && vite build`) after every stage before advancing.

---

## 4. Architectural Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **A. Pure Engine + React Context/Reducer Store + CSS-Var Tailwind v4** | Strictly isolated `src/engine/*` pure TS modules; thin `src/state/*` reducer/context synced to versioned `localStorage`; CSS custom properties driving 6 themes. | Zero state-library bloat; clearest boundary between pure math logic and React state; requires writing a clean ~120-line typed storage/reducer layer. | **Selected** (user-approved) |
| **B. Pure Engine + Zustand Persist Middleware** | Same isolated `src/engine/*`, using `zustand/middleware` for persisted store slices. | Slightly less reducer boilerplate, adds an extra runtime dependency and implicit store singletons in UI tests. | Rejected |
| **C. Event-Sourced Append Log** | Store raw problem-solve events in `localStorage` and recompute PBs, mastery, and streaks dynamically on boot. | Clean audit trail, but unbounded `localStorage` growth over thousands of problems and slower startup hydration. | Rejected |

---

## 5. Detailed Product & Engine Decisions

### 5.1 Core Engine Architecture (`src/engine/`)
Enforced by ESLint so `src/engine/**` cannot import `react`, `react-dom`, or reference `window`/`document`/`localStorage`.
- `rng.ts`: Mulberry32 deterministic seeded PRNG (`createRng(seed?: number)`) with helpers `randInt(rng, min, max)`, `pick(rng, array)`, `weightedPick(rng, items, weights)`, `shuffle(rng, array)`. Defaults to `Math.random`-seeded entropy in live play while enabling 100% deterministic unit tests.
- `types.ts`: Shared pure domain interfaces (`Operation`, `SprintConfig`, `ArithmeticProblem`, `SolvedAttempt`, `SprintSummary`, `TrickId`, `TrickFamilyId`, `TrickDefinition`, `TrickProblem`, `TrickMasteryRecord`, `SessionRecord`, `PersonalBestRecord`, `DailyActivityMap`).
- `sprint.ts`:
  - **Operations:** `add` (`+`), `sub` (`−`), `mul` (`×`), `div` (`÷`). At least 1 operation must be active.
  - **Zetamac-style Per-Operation Ranges:**
    - `addRange`: `{ minA, maxA, minB, maxB }` — generates `a + b`.
    - `sub`: exact inverse of `addRange` — picks `a ∈ [minA..maxA]`, `b ∈ [minB..maxB]`, presents `(a + b) − a = b` (guarantees non-negative integer result).
    - `mulRange`: `{ minA, maxA, minB, maxB }` — generates `a × b`.
    - `div`: exact inverse of `mulRange` — picks `a ∈ [minA..maxA]` (clamped/redrawn so divisor `a ≠ 0`), `b ∈ [minB..maxB]`, presents `(a × b) ÷ a = b` (guarantees zero remainder and no zero divisor).
  - **Quick Range Presets:**
    - `Standard` (default): Add/Sub `[2..100] × [2..100]`, Mul/Div `[2..12] × [2..100]`.
    - `Gentle`: Add/Sub `[2..25] × [2..25]`, Mul/Div `[2..10] × [2..12]`.
    - `Heavy`: Add/Sub `[11..500] × [11..500]`, Mul/Div `[3..25] × [11..200]`.
    - Editing any range input switches preset label to `Custom`. Bounds validated (`1 <= min <= max <= 9999`).
  - **Anti-repeat:** Generator avoids emitting the exact same `(op, left, right)` problem twice in a row when range cardinality > 1.
- `scoring.ts`:
  - **Config Fingerprint:** Canonical deterministic string key `dur:{30|60|120}|ops:{sortedOps}|add:{minA}-{maxA}x{minB}-{maxB}|mul:{minA}-{maxA}x{minB}-{maxB}` (only including range segments relevant to enabled ops, e.g. `addRange` included if `add` or `sub` is active; `mulRange` included if `mul` or `div` is active).
  - **Sprint Summary Metrics:** Total solved, problems per minute (PPM), average solve time (ms) overall and per active operation, fastest solve, and **Slowest Operation** (operation with highest mean solve latency among operations with ≥1 solved problem; ties broken by fewer solved count, then canonical order `div > mul > sub > add`).
  - **Personal Bests:** Keyed by Config Fingerprint. A run sets a new PB if `solvedCount > prev.solvedCount`, or `solvedCount === prev.solvedCount && avgTimeMs < prev.avgTimeMs` (only runs with `solvedCount >= 1` record a PB).
  - **Daily Streak & Calendar Activity:** Keyed by local calendar date `YYYY-MM-DD` (derived from local timezone). Any completed Sprint (`solvedCount >= 1`) or saved Practice session (`solvedCount >= 1`) increments that day's problem & session count. Current streak counts consecutive active days ending today (or yesterday if today has 0 activity yet); longest streak tracks all-time peak.

### 5.2 The 42 Mental-Math Tricks (`src/engine/tricks/`)
Balanced **6 families × 7 tricks = 42 tricks**, every generator strictly producing non-negative integer answers and non-trivial operands tailored to the trick's exact algebraic cue:

1. **Addition (`addition` — 7 tricks)**
   1. `add-left-to-right`: Left-to-Right Place-Value Addition (2- and 3-digit numbers with carry, e.g. `467 + 285`)
   2. `add-round-adjust`: Round & Compensate Near Tens/Hundreds (one addend ends in `8` or `9`, e.g. `346 + 198`)
   3. `add-compatible-pairs`: Make-100 Complement Splits (addends near a shared hundred boundary, e.g. `64 + 87` via `64 + 36 + 51`)
   4. `add-near-doubles`: Near-Doubles Sandwich (two numbers differing by `1–4`, e.g. `76 + 78`)
   5. `add-mirror-reversal`: Reversed Two-Digit Sum `AB + BA = 11 × (A + B)` (e.g. `47 + 74`)
   6. `add-triple-cluster`: Complement-Pair Three-Number Addition (3 addends where two sum to a clean 10/100, e.g. `37 + 84 + 63`)
   7. `add-arithmetic-series`: Consecutive / Equidistant Series Sum (e.g. `18 + 19 + 20 + 21 + 22` = `5 × middle`)

2. **Subtraction (`subtraction` — 7 tricks)**
   8. `sub-shopkeeper-count-up`: Shopkeeper's Count-Up Across 100s (crossing a clean century, e.g. `314 − 287`)
   9. `sub-from-power-of-ten`: All-From-9, Last-From-10 (`1000 − N` or `10000 − N`, e.g. `1000 − 643`)
   10. `sub-round-subtrahend`: Round Subtrahend & Add Back (subtrahend ends in `7`, `8`, or `9`, e.g. `523 − 197`)
   11. `sub-constant-difference`: Equal-Shift Constant Difference (shift both numbers so subtrahend hits a multiple of 100, e.g. `632 − 296 → 636 − 300`)
   12. `sub-left-to-right-no-borrow`: Left-to-Right Decade Subtraction (subtract hundreds, tens, ones sequentially, e.g. `842 − 375`)
   13. `sub-mirror-reversal`: Reversed Two-Digit Difference `AB − BA = 9 × (A − B)` where `A > B` (e.g. `83 − 38`)
   14. `sub-split-century-bridge`: Split Around the Hundred Bridge `(100k + a) − (100k − b) = a + b` across adjacent centuries (e.g. `423 − 375` via `23 + 25` when `k=4`)

3. **Special Multipliers (`special-multipliers` — 7 tricks)**
   15. `mul-by-11`: Multiply by 11 (`×11` neighbor-digit sums, 2- and 3-digit numbers, e.g. `63 × 11`, `247 × 11`)
   16. `mul-by-5`: Multiply by 5 (`×10 ÷ 2`, e.g. `148 × 5`)
   17. `mul-by-25`: Multiply by 25 (`×100 ÷ 4`, e.g. `68 × 25`)
   18. `mul-by-125`: Multiply by 125 (`×1000 ÷ 8`, multiples of 4 or 8 for clean integer mental step, e.g. `56 × 125`)
   19. `mul-by-9`: Multiply by 9 (`×10 − N`, e.g. `74 × 9`)
   20. `mul-by-99`: Multiply by 99 (`×100 − N`, 2-digit numbers, e.g. `47 × 99`)
   21. `mul-by-15`: Multiply by 15 (`×10 + half of ×10`, e.g. `64 × 15`)

4. **Multiplication Patterns (`multiplication-patterns` — 7 tricks)**
   22. `mul-double-and-halve`: Double & Halve (even × multiple of 5 or 15/25/35/45, e.g. `16 × 35 → 8 × 70`)
   23. `mul-difference-of-squares`: Equidistant Product `(m − d)(m + d) = m² − d²` (e.g. `37 × 43 = 40² − 3²`)
   24. `mul-same-tens-ones-sum-10`: Same Tens Digit, Ones Sum to 10 (`T(T+1)` concatenated with `u₁×u₂`, e.g. `63 × 67`)
   25. `mul-ones-same-tens-sum-10`: Tens Sum to 10, Same Ones Digit (`(t₁×t₂ + u)` concatenated with `u²`, e.g. `46 × 66`)
   26. `mul-teens-cross`: Teens Multiplication `1a × 1b = 10(1a + b) + ab` (both in `12..19`, e.g. `14 × 17`)
   27. `mul-above-100`: Just Over 100 (`(100 + a)(100 + b)`, `a,b ∈ 1..15`, e.g. `104 × 109`)
   28. `mul-below-100`: Just Under 100 (`(100 − a)(100 − b)`, `a,b ∈ 1..12`, e.g. `96 × 93`)

5. **Squaring (`squaring` — 7 tricks)**
   29. `sq-ending-in-5`: Square Numbers Ending in 5 (`n5² → n(n+1) | 25`, e.g. `75²`)
   30. `sq-ending-in-1`: Square Numbers Ending in 1 (`(10k + 1)² = (10k)² + 2(10k) + 1`, e.g. `61²`)
   31. `sq-ending-in-9`: Square Numbers Ending in 9 (`(10k − 1)² = (10k)² − 2(10k) + 1`, e.g. `59²`)
   32. `sq-50s`: Square Numbers in the 50s (`(50 + d)² → (25 + d) | d²`, e.g. `57²`)
   33. `sq-40s`: Square Numbers in the 40s (`(50 − d)² → (25 − d) | d²`, e.g. `44²`)
   34. `sq-near-100`: Square Numbers Near 100 (`88..99` and `101..115`, `(100 ± d)² → (100 ± 2d) | d²`, e.g. `94²`, `107²`)
   35. `sq-anchor-identity`: General Two-Digit Square via Nearest-Ten Anchor `n² = (n − d)(n + d) + d²` (`d ∈ {2,3,4}`, e.g. `37² = 34×40 + 9`)

6. **Division (`division` — 7 tricks)**
   36. `div-by-5`: Divide by 5 (Double & Drop Zero — dividends are exact multiples of 5, e.g. `435 ÷ 5`)
   37. `div-by-25`: Divide by 25 (Multiply by 4 & Divide by 100 — dividends are exact multiples of 25, e.g. `1725 ÷ 25`)
   38. `div-by-4-and-8`: Repeated Halving (`÷4` and `÷8` via 2 or 3 halvings on exact multiples, e.g. `648 ÷ 8`)
   39. `div-cancel-zeros-factors`: Common-Factor & Trailing-Zero Cancellation (e.g. `1440 ÷ 160` or `630 ÷ 18`)
   40. `div-split-dividend`: Friendly-Chunk Dividend Split `(100a ± kb) ÷ b` (e.g. `588 ÷ 6 = (600 − 12) ÷ 6`)
   41. `div-sequential-factors`: Factor-Chain Division (`÷12`, `÷14`, `÷15`, `÷16`, `÷18` via two small integer steps, e.g. `504 ÷ 14 = 504 ÷ 2 ÷ 7`)
   42. `div-by-9-and-11-exact`: Exact Multiples of 9 and 11 Recognition (`AB×9` or `AB×11` inverse pattern, e.g. `693 ÷ 11 = 63`, `576 ÷ 9 = 64`)

Each `TrickDefinition` includes:
- `id`, `familyId`, `title`, `shortFormula`, `cue` ("When to use"), `explanation`, `targetMs` (benchmark clean solve speed, e.g. `3500–6000ms` depending on step depth).
- `generate(rng)`: returns `{ display, operands, operatorSymbol, answer, hintSteps: string[] }` where `hintSteps` has 2–4 concrete dynamic steps tailored to those exact generated numbers (not generic text), with the final step stopping just short of or leading directly into the final arithmetic combine so `H` progressively coaches the learner.
- `workedExamples`: 2 deterministic worked examples generated or defined with full step-by-step trace.

### 5.3 Practice Mode, Mastery & Adaptive Selection (`src/engine/mastery.ts`)
- **Scopes:**
  - Single Trick (`scope: { kind: 'trick', trickId }`)
  - Single Family (`scope: { kind: 'family', familyId }`)
  - All 42 Tricks Mixed (`scope: { kind: 'all' }`)
- **Slowest-Operation Handoff from Sprint Results:**
  - `+` → launches Practice on `addition` family
  - `−` → launches Practice on `subtraction` family
  - `÷` → launches Practice on `division` family
  - `×` → launches Practice on `multiplication-patterns` family, AND renders quick-switch family pills at the top of Practice (`Multiplication Patterns` • `Special Multipliers` • `Squaring`) so the user can pivot across all three multiplication families in one click.
- **Hidden Trick Name & Hint / Reveal Flow:**
  - During an unsolved Practice problem, the trick's name and family badge are masked (`Trick hidden until solved`).
  - Pressing `H` (or tapping the Hint button) reveals `hintSteps[0]`, then `hintSteps[1]`, etc. (still keeping the trick title masked until solved or revealed).
  - Pressing `Space` or `R` (or tapping `Reveal & Next`) in Practice reveals the full answer, trick title, and all worked steps in an inspectable card; pressing `Space`/`Enter`/typing or clicking `Next Problem` advances (paused on reveal so the user can actually read the full breakdown).
  - Typing the exact integer answer auto-submits immediately with zero input blocking: the next problem appears immediately and accepts keystrokes right away, while a non-blocking **~800ms post-solve flash pill** (persisting subtly as a static badge if `prefers-reduced-motion` is active, without blocking input) displays the just-solved trick's title, solve time, and compact step summary.
- **Continuous `0–100%` Mastery Formula (`src/engine/mastery.ts`):**
  - Each Practice attempt records `{ solvedClean: boolean, hintsUsed: number, revealed: boolean, elapsedMs: number }`.
  - Per-attempt quality score `q ∈ [0, 1]`:
    - If `revealed`: `q = 0`.
    - If `hintsUsed > 0`: `q = 0.35 × speedFactor` (capped partial credit; cannot push mastery to 100% without clean unhinted solves).
    - If clean (`!revealed && hintsUsed === 0`): `speedFactor = clamp(0.4, 1.0, targetMs / Math.max(elapsedMs, targetMs * 0.5))` normalized so solving at or faster than `targetMs` yields `q = 1.0`, solving at `2 × targetMs` yields `q = 0.70`, and slow clean solves floor at `q = 0.45`.
  - Rolling EWMA quality `ewma = prevEwma * 0.75 + q * 0.25` combined with a confidence ramp `conf = Math.min(1, cleanAttempts / 8)` (so 1 lucky fast solve gives at most `~13%`, reaching `100%` after sustained fast unhinted solves ≥8 reps):
    `masteryPercent = Math.round(100 * ewma * (0.15 + 0.85 * Math.min(1, totalAttempts / 8)) * (cleanAttempts === 0 ? 0.35 : Math.min(1, 0.3 + 0.7 * (cleanAttempts / 8))))` — cleanly bounded `0..100`, monotonic on clean fast solves, decays gently on reveals/hints, and unit-tested for boundary invariants.
- **Adaptive Mastery-Weighted Picker:**
  - For family or all-tricks scope, each candidate trick gets weight:
    `weight = (1.15 - masteryPercent / 100) * recencyMultiplier`
    where `recencyMultiplier` is `0` for the immediately preceding trick (when pool size > 1, preventing back-to-back trick repeats), `0.5` if seen within the last 3 problems, `1.35` if unseen (`totalAttempts === 0`), and `1.0` otherwise.
- **Timed vs. Untimed Practice:**
  - **Timed:** `30s`, `60s`, or `120s` countdown. When time expires, transitions to the Practice Run Summary screen and logs the session.
  - **Untimed:** Open-ended elapsed counter with an `End Session` button (`Esc`). Ending a session with `>= 1` attempted problem logs the session and displays the Practice Run Summary; if `0` problems attempted, returns cleanly to Practice setup.

### 5.4 Stats, Charts & Data Portability (`src/screens/StatsScreen.tsx` & `src/engine/export.ts`)
- **Top KPI Row:** Current Daily Streak (days), Longest Streak, Total Problems Solved, Overall Clean/Solve Rate.
- **Personal Bests Showcase:** Spotlight cards for the 3 canonical Standard-preset durations (`30s`, `60s`, `120s`) showing solved count, PPM, and average ms/problem, plus a collapsible/scrollable table of custom-config PBs.
- **Progress Chart (Custom Zero-Dep SVG):** Line/area trend chart over recent sessions (toggleable metric: Sprint Problems/Min vs. Avg Solve Speed ms, filterable by Sprint vs. Practice), with accessible data summary & hover/focus tooltips.
- **52-Week Practice Calendar Heatmap (Custom Zero-Dep SVG):** GitHub-style 7×52 local-date activity grid colored across 5 intensity buckets using current theme tokens, with accessible `<title>` tooltips (`YYYY-MM-DD: N problems`).
- **Speed Breakdown Panels:**
  - Per-Operation Speed (`+`, `−`, `×`, `÷`): horizontal comparative latency bars + total solved count + quick "Drill" button.
  - Per-Trick Mastery & Speed: grouped by the 6 families showing each trick's `0–100%` progress bar/ring, clean solves, and mean speed, clickable to jump straight into drilling that trick.
- **Recent Runs Table:** Last 25 Sprint & Practice runs with timestamp, mode/config label, problems solved, average latency, and PB badge.
- **Portability & Reset:**
  - `Export CSV`: downloads `calx-runs-YYYY-MM-DD.csv` (one row per completed run with ISO date, mode, duration, config/scope, solved, avgMs, slowestOp/hints).
  - `Export JSON`: downloads `calx-backup-YYYY-MM-DD.json` containing full versioned state snapshot (`schemaVersion: 1`, preferences, runs, PBs, trickMastery, dailyActivity).
  - `Import JSON`: validates schema before restoring/replacing state with confirmation.
  - `Reset Data`: two-step guarded confirmation ("Click again to permanently clear local history") to prevent accidental wipes.

### 5.5 Themes, Audio, Zen Mode, Shortcuts & Mobile Layout
- **6 Curated Themes (3 Light + 3 Dark)** implemented via `[data-theme="<id>"]` CSS custom properties (`--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--muted`, `--accent`, `--accent-fg`, `--success`, `--warn`, `--danger`):
  - *Light:*
    1. `paper-slate` (**Studio Paper** — crisp warm-white `#fafafa`, graphite ink, cobalt accent — default light)
    2. `architect-linen` (**Drafting Linen** — soft alabaster `#f4f1ea`, charcoal ink, terracotta/amber accent)
    3. `polar-mint` (**Polar Lab** — cool clinical `#f3f7f9`, deep slate ink, emerald-teal accent)
  - *Dark:*
    4. `obsidian-amber` (**Obsidian Cockpit** — carbon `#0d0f12`, crisp silver text, phosphor amber accent — default dark, auto-selected if OS prefers dark on first visit)
    5. `midnight-cyan` (**Midnight Telemetry** — deep navy `#090d16`, ice-white text, electric cyan accent)
    6. `graphite-lime` (**Terminal Matrix** — matte `#121314`, bone-white text, signal lime accent)
- **Optional Synthesized Audio (`src/utils/sound.ts`):**
  - Pure Web Audio API synthesizer (zero MP3/WAV files), off or subtle by default (user toggle persisted in top bar & settings, shortcut `M` outside active text or toolbar toggle):
    - Keypress: ultra-short filtered noise/sine tactile click (~12ms)
    - Solve: crisp two-note harmonic fifth chime (~70ms)
    - Hint / Reveal: soft muted woodblock tone
    - Session Finish / New PB: ascending 3-note triad fanfare
- **Distraction-Free Zen Mode (`Z`):**
  - Hides header navigation, footer hints, live score digits, and numerical countdown clock.
  - Retains only a **1px–2px hairline progress bar** across the very top edge (for timed sessions), the centered arithmetic prompt + answer slot, and a subtle corner `Exit Zen (Z)` pill on pointer move/tap.
- **Keyboard Shortcuts:**
  - Global (when not typing in a text/search input): `1` Sprint, `2` Trick Library, `3` Practice, `4` Stats, `T` cycle theme, `Z` toggle Zen mode, `M` toggle sound, `?` shortcut cheat-sheet modal.
  - Active Run: `0–9` & `Backspace` answer entry (works seamlessly without clicking an `<input>` box via global digit capture + synced input), `H` show next hint step (Practice), `R` or `Space` reveal & pause breakdown (Practice), `Esc` end/abort active run (saves if Untimed Practice with ≥1 problem; returns to setup otherwise), `Enter` start/restart run from setup or summary screen.
- **Accessibility & Reduced Motion:**
  - Honors OS `prefers-reduced-motion: reduce` PLUS an explicit in-app `Reduced Motion` override toggle (`Auto / On / Off`). When active, disables timer bar smooth interpolation/pulses, slide/scale transitions, and animated flashes in favor of instant state updates.
  - Full ARIA live announcements (`aria-live="polite"`) for run completion and hint reveals, visible `:focus-visible` outlines, and WCAG AA contrast across all 6 themes.
- **Phone-Friendly Layout & Custom Numeric Keypad:**
  - On narrow/coarse-pointer viewports (`< 768px` or touch toggle), active Sprint and Practice views suppress the OS virtual keyboard (`inputMode="none"` / read-only display box) and render an ergonomic bottom-docked **3×4 Tactile Numeric Keypad** (`1–9`, `Clear`, `0`, `⌫`, plus compact `Hint` / `Reveal` action row in Practice) so the prompt and keypad fit cleanly inside `100dvh` with zero viewport jumping. Desktop users can also click keypad buttons or type normally on hardware keyboards.

---

## 6. What Is Left to the Builder

- Exact CSS variable hex tuning within the 6 named theme palettes (provided all meet WCAG AA contrast).
- Exact visual layout of the brand mark SVG and shortcut cheat-sheet dialog.
- Exact staged file boundaries and test-runner scripts (to be detailed in the Implementation Plan via `writing-plans` right after spec approval).
