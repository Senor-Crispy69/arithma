# Arithma — Tactile Mental-Math Studio: Design Specification

**Date:** 2026-12-17  
**Brand Name:** **Arithma** (from Greek *arithmos*, "number"; tagline: *"Precision arithmetic at keystroke speed."*)  
**Target Stack:** React 19 + Vite + TypeScript (strict) + Tailwind CSS v4 + Vitest + `vite-plugin-pwa`, local-only (`localStorage`), offline-capable PWA, Vercel-ready.

---

## 1. Intent & Why

Arithma is a precision mental-math training studio built for speed-arithmetic practitioners, students, engineers, and puzzle enthusiasts who want two complementary skills in one distraction-free workspace:
1. **Raw reflexive speed** on core arithmetic (`+`, `−`, `×`, `÷`) via high-cadence timed Sprints with instant auto-submission and bottleneck diagnostics.
2. **Pattern recognition & algorithmic shortcuts** via a curated 42-trick Mental-Math Library and an adaptive Practice drill mode that hides the trick name until solved, offers progressive step hints (`H`), and tracks continuous `0–100%` mastery per trick.

The experience follows a **Kinetic Monochrome Studio** persona: strictly **black and white only** (no hue anywhere, no grays used as color: state is shown through inversion, weight, outline vs. fill, stripes/dither patterns, and motion). It has crisp tabular-monospace numerals, razor-thin hairlines and explicit keyboard keycap affordances, and an **edge-to-edge layout that uses the entire viewport** on every screen size. It is **maximally animated**: every keystroke, solve, hint, screen change, number and chart moves, and every input gets an instant, unmistakable animated acknowledgement. All of this stays compositor-only, never blocks input, and can be dialed down (see §5.9). It also keeps optional synthesized mechanical/chime audio, a distraction-free Zen mode, full reduced-motion support, and a dedicated mobile on-screen keypad so mobile OS keyboards never squash the viewport.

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
- Heavy UI component libraries or charting packages (all UI primitives and SVG charts/heatmaps are purpose-built and lightweight). The single exception is the `motion` animation library (§5.9).

### Anti-Goals (What Would Make This Fail Even If It Technically Works)
- **Stalling typing flow:** Blocking keystrokes during post-solve transitions, requiring `Enter` on right answers, or losing input focus after a solve.
- **Trivial or bogus trick generators:** Generating problems that don't actually match the trick's recognition cue (e.g., generating `43 × 27` for a "Same tens digit, ones sum to 10" trick) or producing non-integer divisions.
- **Mobile viewport breakage:** Letting the iOS/Android virtual keyboard cover the prompt or cause scroll-jumping during a timed run.
- **Janky motion:** Ignoring `prefers-reduced-motion`, animating layout properties (`width`/`height`/`top`) instead of compositor-friendly transforms/opacity/clip-path, dropping below 60 fps during a run, or letting any animation delay input acceptance by even one frame.
- **Wasted screen:** A narrow centered column floating in empty margins on large monitors, or content that overflows/scrolls on small ones.
- **Color creep:** Any hue (green for correct, red for wrong, colored charts). Meaning must survive in pure black and white.

---

## 3. Constraints

- **Tech Stack:** React + Vite + TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) + Tailwind CSS v4.
- **Persistence:** Versioned `localStorage` under namespace `arithma.v1.*` with safe JSON parsing, schema validation, and graceful fallback if storage is full or corrupted.
- **Offline-First Fonts & Assets:** Bundle variable fonts locally via `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono` (or local `.woff2` assets) so offline PWA loads have identical typography with zero Google Fonts network dependency.
- **Repository Handling:** Start completely clean on disk in `/Users/gillianbaldwin/arithma`, committing fresh staged milestones without restoring prior deleted files.
- **Staged Delivery:** Build in discrete stages and run `npm test` (Vitest) + `npm run build` (`tsc -b && vite build`) after every stage before advancing.

---

## 4. Architectural Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **A. Pure Engine + React Context/Reducer Store + CSS-Var Tailwind v4** | Strictly isolated `src/engine/*` pure TS modules; thin `src/state/*` reducer/context synced to versioned `localStorage`; CSS custom properties driving 2 monochrome themes (ink / paper). | Zero state-library bloat; clearest boundary between pure math logic and React state; requires writing a clean ~120-line typed storage/reducer layer. | **Selected** (user-approved) |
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
  - Typing the exact integer answer auto-submits immediately with zero input blocking: the next problem appears immediately and accepts keystrokes right away, while a non-blocking **~800ms post-solve flash pill** springs in from the solved prompt's position, then shrinks and flies into the session log rail (shown as a static inverted badge when motion is `Still`, never blocking input), displays the just-solved trick's title, solve time, and compact step summary.
- **Continuous `0–100%` Mastery Formula (`src/engine/mastery.ts`):**
  - Each Practice attempt records `{ hintsUsed: number, revealed: boolean, elapsedMs: number }`. An attempt is **clean** when `!revealed && hintsUsed === 0`.
  - `TrickMasteryRecord` = `{ trickId, totalAttempts, cleanAttempts, ewma, bestMs, meanCleanMs, lastSeenAt }` (`ewma` is `null` before the first attempt).
  - **Speed factor** (linear decay past target, clamped):
    `speedFactor = clamp(1 − 0.3 × (elapsedMs / targetMs − 1), 0.45, 1.0)`
    → at or faster than `targetMs`: `1.0`; at `2 × targetMs`: `0.70`; at `≥ 2.83 × targetMs`: floor `0.45`.
  - **Per-attempt quality** `q ∈ [0, 1]`:
    - `revealed` → `q = 0`.
    - `hintsUsed > 0` (not revealed) → `q = 0.35 × speedFactor` (partial credit only).
    - clean → `q = speedFactor`.
  - **Rolling quality:** `ewma = (ewma === null) ? q : 0.75 × ewma + 0.25 × q` (seeded with the first attempt, so a perfect streak reaches exactly `1.0`).
  - **Confidence ramp:** `conf = min(1, cleanAttempts / 8)`.
  - **Mastery:** `masteryPercent = round(100 × ewma × conf)` (`0` when `ewma === null`).
  - **Worked invariants (unit-tested):**
    - 1 clean solve at target → `round(100 × 1.0 × 1/8) = 13%`.
    - 8 consecutive clean solves at or under target → exactly `100%`.
    - Hint-only or reveal-only history → `conf = 0` → `0%` (mastery requires clean solves).
    - A reveal after 100% → `ewma = 0.75` → `75%`; recovering needs further clean solves.
    - Output always an integer in `0..100`; non-decreasing across consecutive clean at-target solves.
- **Adaptive Mastery-Weighted Picker:**
  - For family or all-tricks scope, each candidate trick gets weight:
    `weight = (1.15 − masteryPercent / 100) × recencyMultiplier` (minimum base `0.15`, so mastered tricks still recur).
  - `recencyMultiplier` is evaluated in this precedence order (first match wins):
    1. `0` — the immediately preceding trick, when pool size > 1 (no back-to-back repeats).
    2. `1.35` — never attempted (`totalAttempts === 0`).
    3. `0.5` — seen within the last 3 problems of this session.
    4. `1.0` — otherwise.
  - Single-trick scope bypasses the picker. The pick uses `weightedPick(rng, …)` so selection is deterministic under a seed.
- **Attempt Lifecycle Details:**
  - A problem's `elapsedMs` runs from when it is shown to the solving keystroke (excluding time on a paused reveal card).
  - Practice answers use the same auto-submit rule as Sprint (see §5.6). Wrong digits are never "submitted"; the user corrects with `Backspace`/`Clear`.
  - Timed Practice that expires mid-problem discards the unfinished problem (it is not recorded as an attempt).
- **Timed vs. Untimed Practice:**
  - **Timed:** `30s`, `60s`, or `120s` countdown. When time expires, transitions to the Practice Run Summary screen and logs the session.
  - **Untimed:** Open-ended elapsed counter with an `End Session` button (`Esc`). Ending a session with `>= 1` attempted problem logs the session and displays the Practice Run Summary; if `0` problems attempted, returns cleanly to Practice setup.

### 5.4 Stats, Charts & Data Portability (`src/screens/StatsScreen.tsx` & `src/engine/export.ts`)
- **Top KPI Row:** Current Daily Streak (days), Longest Streak, Total Problems Solved, Overall Clean/Solve Rate.
- **Personal Bests Showcase:** Spotlight cards for the 3 canonical Standard-preset durations (`30s`, `60s`, `120s`) showing solved count, PPM, and average ms/problem, plus a collapsible/scrollable table of custom-config PBs.
- **Progress Chart (Custom Zero-Dep SVG):** Line/area trend chart over recent sessions (toggleable metric: Sprint Problems/Min vs. Avg Solve Speed ms, filterable by Sprint vs. Practice), with accessible data summary & hover/focus tooltips.
- **52-Week Practice Calendar Heatmap (Custom Zero-Dep SVG):** GitHub-style 7×52 local-date activity grid rendered in pure black/white across 5 intensity buckets (empty outline → sparse dot dither → diagonal hatch → dense crosshatch → solid fill), with a staggered diagonal wave-in on mount, with accessible `<title>` tooltips (`YYYY-MM-DD: N problems`).
- **Speed Breakdown Panels:**
  - Per-Operation Speed (`+`, `−`, `×`, `÷`): horizontal comparative latency bars + total solved count + quick "Drill" button.
  - Per-Trick Mastery & Speed: grouped by the 6 families showing each trick's `0–100%` progress bar/ring, clean solves, and mean speed, clickable to jump straight into drilling that trick.
- **Recent Runs Table:** Last 25 Sprint & Practice runs with timestamp, mode/config label, problems solved, average latency, and PB badge.
- **Portability & Reset:**
  - `Export CSV`: downloads `arithma-runs-YYYY-MM-DD.csv` (one row per completed run with ISO date, mode, duration, config/scope, solved, avgMs, slowestOp/hints).
  - `Export JSON`: downloads `arithma-backup-YYYY-MM-DD.json` containing full versioned state snapshot (`schemaVersion: 1`, preferences, runs, PBs, trickMastery, dailyActivity).
  - `Import JSON`: validates schema before restoring/replacing state with confirmation.
  - `Reset Data`: two-step guarded confirmation ("Click again to permanently clear local history") to prevent accidental wipes.

### 5.5 Monochrome Palette, Audio, Zen Mode, Shortcuts & Mobile Layout
- **Strict Black & White Palette.** There are exactly two colors, `#000000` and `#ffffff`, and two themes that swap them, via `[data-theme="ink" | "paper"]` setting only `--fg` and `--bg`:
  1. `ink` (**Ink** — white on pure black). This is the default, and is also chosen on first visit when the OS prefers dark.
  2. `paper` (**Paper** — black on pure white). Chosen on first visit when the OS prefers light.
  - **No grays, no alpha tints, no hues.** Secondary/muted text uses smaller size, lighter font weight, letter-spacing or a dotted underline instead of gray. Surfaces are separated by 1px hairlines and inversion (an `--fg`-filled block with `--bg` text), not by tinted panels. Blur, shadow and opacity are allowed only *transiently inside animations* (e.g. a fade), never as a resting state.
  - **State vocabulary without color:**
    | Meaning | Monochrome encoding |
    | :--- | :--- |
    | Active / selected | Full inversion (solid block) |
    | Hover / focus | Animated outline draw-on + 2px offset ring |
    | Correct / solved | Inversion flash + burst (see §5.9) |
    | Hint used | Dashed outline + `H` glyph stamp |
    | Revealed | Diagonal-hatch fill behind the answer |
    | PB / record | Marching-ants border + ★ glyph |
    | Disabled | Strike-through label + dotted outline |
    | Danger (reset) | Thick double border + inverted confirm state + shake |
  - Chart series are told apart by **line style** (solid / dashed / dotted) and **fill pattern** (solid / hatch / dots), never by color. Patterns are defined once as SVG `<pattern>` elements bound to `currentColor`, so they flip with the theme automatically.
  - Contrast is always 21:1. Theme swap (`T`) plays a full-screen circular **clip-path wipe** from the pointer or keypress origin (inverting the whole UI).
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
  - Global (only outside an active run and when focus is not in a text/search input, since digits are answer keys during runs): `1` Sprint, `2` Trick Library, `3` Practice, `4` Stats, `T` toggle ink/paper, `?` shortcut cheat-sheet modal. `Z` (Zen) and `M` (sound) also work during active runs, because answers are digits only.
  - Active Run: `0–9` & `Backspace` answer entry (works seamlessly without clicking an `<input>` box via global digit capture + synced input), `H` show next hint step (Practice), `R` or `Space` reveal & pause breakdown (Practice), `Esc` end/abort active run (saves if Untimed Practice with ≥1 problem; returns to setup otherwise), `Enter` start/restart run from setup or summary screen.
- **Accessibility & Reduced Motion:**
  - Honors OS `prefers-reduced-motion: reduce` PLUS an explicit in-app `Reduced Motion` override toggle (`Auto / On / Off`). When active, it forces motion intensity to `Still` (§5.9): all movement, scale, wipes, particles and shakes are replaced by instant state changes, and feedback is kept through static inversion/outline states that hold for the same duration.
  - Full ARIA live announcements (`aria-live="polite"`) for run completion and hint reveals, visible `:focus-visible` outlines (always static and visible, even while their draw-on animation runs), and 21:1 contrast in both themes.
  - Flash-safety: no full-screen inversion strobes faster than 3 per second (WCAG 2.3.1). Rapid solves coalesce full-screen effects into local ones.
- **Phone-Friendly Layout & Custom Numeric Keypad:**
  - On narrow/coarse-pointer viewports (`< 768px` or touch toggle), active Sprint and Practice views suppress the OS virtual keyboard (`inputMode="none"` / read-only display box) and render an ergonomic bottom-docked **3×4 Tactile Numeric Keypad** (`1–9`, `Clear`, `0`, `⌫`, plus compact `Hint` / `Reveal` action row in Practice) so the prompt and keypad fit cleanly inside `100dvh` with zero viewport jumping. Desktop users can also click keypad buttons or type normally on hardware keyboards.

### 5.6 Sprint Run Flow & Answer Input
- **Setup screen:** duration (`30s` / `60s` / `120s`, default `120s`), operation toggles, range preset (`Standard` / `Gentle` / `Heavy` / `Custom`) with an expandable per-operation range editor, current PB for this exact fingerprint, and a `Start (Enter)` button.
- **Start:** the clock starts the instant the first problem is shown (no countdown overlay), so the first keystroke is never wasted.
- **Auto-submit rule (shared by Sprint and Practice):** after every keystroke, `parseInt(buffer) === answer` and `buffer` has no leading zero (unless the answer is `0`) → record the solve, clear the buffer, show the next problem in the same frame. There is no Enter and no wrong-answer penalty. The buffer is capped at `max(6, answerDigits + 2)` characters, and extra digits are ignored so a runaway entry cannot grow without bound.
- **Live HUD:** remaining time (tabular mono), solved count, and a thin progress bar. All are hidden in Zen mode except the hairline bar.
- **End:** at `0s` the current unsolved problem is discarded, the run is summarized (§5.1 metrics), PB and daily activity are updated, and the Sprint Summary shows: solved, PPM, avg ms, fastest, per-operation latency bars, **Slowest Operation** card with a `Drill this →` handoff (§5.3), `New PB` badge when applicable, `Restart (Enter)` and `Change setup`.
- **Abort (`Esc`):** an aborted Sprint is discarded entirely (no run, no PB, no streak credit) and returns to setup.
- **Timing source:** `performance.now()` deltas, computed inside the UI layer and passed into the pure engine as plain numbers. The countdown display is driven by `requestAnimationFrame` but derived from start-time deltas, so it never drifts when the tab is throttled. If the tab is hidden for the whole remaining duration, the run ends on return with the elapsed-correct result.

### 5.7 Screens, Navigation & Layout
- **Single-page app, four top-level screens** switched by in-app state (no router dependency), mirrored to the URL hash (`#/sprint`, `#/library`, `#/practice`, `#/stats`) so reload and back/forward land on the same screen:
  1. **Sprint** — setup → run → summary.
  2. **Trick Library** — 6 family sections × 7 trick cards. Each card shows the title, `shortFormula`, cue, and mastery ring. It opens a detail panel with the explanation, 2 worked examples, a `Generate sample` button (fresh seeded problem with its hint steps), and `Practice this trick`. There is a client-side text filter by title/cue/formula.
  3. **Practice** — setup (scope picker: trick / family / all; timed `30/60/120s` or untimed) → run (hidden trick name, hint steps, reveal card, post-solve flash pill, multiplication family pills when entered from `×` handoff) → summary (attempts, clean count, hints used, reveals, avg ms, per-trick mastery deltas `before → after`).
  4. **Stats** — §5.4.
- **Chrome:** a top bar with the brand mark, screen tabs with keycap hints, and ink/paper, sound, Zen and settings controls. The active tab is an inverted block that **slides** between tabs (shared-layout animation). Footer shortcut hints are hidden in Zen. A **Settings** sheet (slides in from the right edge, full height) holds theme, sound, motion intensity (§5.9), reduced motion (`Auto/On/Off`), keypad mode (`Auto/Always/Never`), and the data actions.
- **Full-Screen Layout (uses the entire viewport):**
  - The app root is a fixed `100dvw × 100dvh` CSS grid (`grid-template-rows: auto 1fr auto` for top bar / stage / footer). The page itself never scrolls; only designated inner panels (Library grid, Stats sections, Recent Runs) scroll, with `overscroll-behavior: contain`. Safe-area insets (`env(safe-area-inset-*)`) pad notched devices.
  - **No max-width container.** Every screen fills the stage edge to edge, using fluid sizing (`clamp()` with `vw`/`vh`/container-query units) so that a 4K monitor gets proportionally larger content, not wider margins:
    - **Run views (Sprint & Practice):** the prompt is the hero. Its numerals scale with `min(18vw, 32vh)` so the equation spans roughly 70–85% of stage width. The answer slot sits directly beneath at the same scale. The HUD (time, solved count) pins to the stage corners. A full-width hairline timer bar runs edge to edge. On wide screens (≥ 1280px), a **live session rail** along the right edge (~22% width) stacks the last solves with their ms times; it collapses below 1280px.
    - **Setup screens:** a split stage. The left ~60% shows the config controls as large tap targets. The right ~40% is a live preview with a sample problem cycling through the current config and the PB for the current fingerprint.
    - **Library:** an auto-fill CSS grid (`repeat(auto-fill, minmax(clamp(220px, 18vw, 360px), 1fr))`) of 42 cards with family section headers that stick to the top. The detail panel opens as a full-height right half-stage on desktop and a full-screen sheet on mobile.
    - **Stats:** a dashboard grid filling the stage (12 columns ≥ 1280px, 6 columns 768–1279px, 1 column below). The KPI row spans full width, and the heatmap stretches to full width with cell size derived from available width (`(width − gaps) / 53`).
  - **Breakpoints:** `< 480` (phone), `480–767` (large phone / portrait tablet), `768–1279` (tablet / small laptop), `1280–1919` (desktop), `≥ 1920` (large / ultrawide: extra columns and the session rail, not wider gutters). Layout is verified at 360×640, 375×667, 768×1024, 1366×768, 1920×1080, 2560×1440 and 3440×1440, with no horizontal overflow and no dead space greater than one gutter.
  - Resizes, rotations and panel collapses animate their grid changes (FLIP layout transitions, §5.9) instead of snapping.
- **Zero layout shift:** prompt, answer slot and HUD use fixed-height boxes and `font-variant-numeric: tabular-nums` so changing digit widths never move layout. Animations move content with transforms only, so they never reflow neighbors.

### 5.8 Persistence Schema (`src/state/storage.ts`)
| Key | Contents | Bound |
| :--- | :--- | :--- |
| `arithma.v1.prefs` | `{ themeId: 'ink' \| 'paper', sound: 'off' \| 'subtle' \| 'on', motion: 'absurd' \| 'full' \| 'calm' \| 'still', reducedMotion: 'auto' \| 'on' \| 'off', keypad: 'auto' \| 'always' \| 'never', lastSprintConfig, lastPracticeSetup }` | 1 record |
| `arithma.v1.runs` | `SessionRecord[]` (`{ id, mode: 'sprint' \| 'practice', startedAt (ISO), durationMs, configLabel, fingerprint?, scope?, solvedCount, avgMs, perOpAvgMs?, slowestOp?, hintsUsed?, reveals?, isPB }`), newest first | last **500** runs (oldest trimmed) |
| `arithma.v1.pbs` | `Record<fingerprint, PersonalBestRecord>` | unbounded (small) |
| `arithma.v1.opStats` | per-operation lifetime `{ solved, totalMs }` for `+ − × ÷` | 4 records |
| `arithma.v1.mastery` | `Record<TrickId, TrickMasteryRecord>` | 42 records |
| `arithma.v1.activity` | `DailyActivityMap` = `Record<'YYYY-MM-DD', { problems, sessions }>` | last **400** days |
| `arithma.v1.meta` | `{ schemaVersion: 1, createdAt }` | 1 record |

- Reads are `safeParse` + structural validators. A corrupt or invalid key is reset to its default on its own (other keys stay intact) and a one-time non-blocking toast says "Some saved data was unreadable and was reset."
- Writes are debounced (≤ 250ms) and wrapped in `try/catch`. On `QuotaExceededError` the runs log is trimmed by half and the write retried once. If it still fails, the app keeps working in memory and shows a persistent "Progress is not being saved" banner.
- Bounded keys keep total footprint well under 1 MB at maximum retention. All derived figures (streaks, KPI totals, chart series) are computed from these keys at render time, not stored.

### 5.9 Motion System & Animated Responsiveness (`src/motion/*`)

The UI is deliberately, excessively animated, with one hard rule: **motion decorates input but never gates it.** Every animation is interruptible and compositor-only (`transform`, `opacity`, `clip-path`, `filter` only while transient). Answer state commits synchronously, and animations play on top.

- **Library decision:** use **`motion`** (Motion for React) for springs, shared-layout (`layoutId`) transitions, `AnimatePresence` exit animations and FLIP layout animation. Use CSS keyframes and the Web Animations API for high-frequency micro-effects (keypress, particles). This is the one deliberate exception to the "no heavy UI library" non-goal. It is lazy-imported per screen and kept under 40 KB gzipped of motion code.
- **Motion tokens** (`src/motion/tokens.ts`):
  - Durations: `instant 60ms`, `snap 120ms`, `quick 200ms`, `base 320ms`, `slow 560ms`, `epic 900ms`.
  - Springs: `press {stiffness: 900, damping: 30}`, `pop {600, 18}` (visible overshoot), `glide {260, 28}`, `wobble {400, 8}` (celebrations only).
  - Easings: `out-expo cubic-bezier(.16,1,.3,1)`, `in-out-quint cubic-bezier(.83,0,.17,1)`.
  - Stagger: `24ms` per item, capped at `400ms` total.
- **Motion intensity setting:** `Absurd` (default), `Full`, `Calm`, `Still`. Each animation declares its minimum tier. `Calm` keeps only feedback animations (press, solve, error) at reduced amplitude. `Still` keeps zero movement and conveys feedback through static state only. `prefers-reduced-motion` or Reduced Motion `On` forces `Still`.

#### Animated responsiveness: every input acknowledged within one frame
| Input | Immediate response (≤ 16ms, starts the same frame) | Follow-through |
| :--- | :--- | :--- |
| Digit keypress | Digit **drops into** the answer slot (translateY −40% → 0, `pop` spring); matching on-screen keycap depresses (scale 0.92, inverts) | Keycap springs back; a 1px ripple ring expands from the key |
| Backspace / Clear | Last digit **flicks out** (rotate + fly left, fade) | Remaining digits slide to close the gap |
| Correct answer | Prompt **inverts** for 120ms and **shatters**: each glyph scatters outward as particles | The next problem **slams in** from the right with motion blur and settles via the `pop` spring; the solved count ticks up with a rolling odometer; the timer bar pulses once; a small "+1" floats up |
| Digits that can no longer match (prefix of the answer is wrong) | Answer slot **shakes** horizontally (3 × 6px, 240ms) and draws a strike-through | Strike fades when corrected (no lockout, no penalty) |
| Hint (`H`) | Hint line **types on** character by character (12ms/char), the `H` key stamps, and a dashed outline draws around the prompt | Previous hints step down and shrink |
| Reveal (`R`/`Space`) | The full-stage card **unfolds** (clip-path from the prompt's rect to full stage) | Worked steps stagger in with lines drawing between them |
| Button / tab / card hover | Outline **draws on** clockwise (stroke-dashoffset), label shifts 2px | Magnetic pull: the element leans ≤ 4px toward the cursor |
| Button / tab press | Press scale 0.94 + inversion | Spring release; ripple from the pointer point |
| Screen change (`1`–`4`, tabs) | The inverted tab block slides to its target | The outgoing screen slides out and scales to 0.96 while the incoming one sweeps in with a staggered child cascade; direction follows tab order |
| Toggle (sound, Zen, settings) | The knob springs across with squash/stretch | Zen: the chrome **retracts** off the edges and the prompt scales up to fill the freed space |
| Theme toggle (`T`) | Circular clip-path wipe from the origin inverts the whole screen (`slow`) | — |
| Window resize / rotate | — | FLIP-animated grid reflow (`glide`) |

#### Ambient & celebratory motion (tier `Absurd`, some `Full`)
- **Idle life:** a slowly drifting 1px dot-grid background (parallax to the pointer on desktop and to device tilt on mobile where permitted). The brand mark breathes (scale 1 ↔ 1.02, 4s). Keycap hints shimmer once every 8s.
- **Numbers never jump:** every displayed number (HUD, KPIs, PBs, mastery %, PPM) animates with a **rolling odometer** per digit. Count-ups on mount run over `slow`.
- **Timer:** the hairline bar shrinks continuously. In the last 10s it thickens to 4px and ticks with a 1-per-second pulse. In the last 3s the remaining-seconds digit **zooms** toward the viewer each second.
- **Streaks within a run:** 5 / 10 / 25 consecutive fast solves (each under the run's running median) trigger escalating effects: a border pulse, then a screen-edge marching-ants frame, then a stage-wide halftone shockwave ring. All are local, non-blocking, and stay under the flash-safety limits.
- **Run end:** the stage **collapses to a point** and **explodes** into the summary. Stat cards fly in staggered from the edges, numbers odometer-roll up, and the per-operation bars grow from zero (`transform: scaleX`). The slowest-operation card does a `wobble`.
- **New PB:** a full-screen halftone burst (B/W dither particles, capped at 160, auto-disposed). "NEW PB" letters drop in one by one with the `pop` spring, ringed by a marching-ants border.
- **Mastery change:** the mastery ring **sweeps** from its old value to its new value. Crossing 25/50/75/100% stamps a tick mark. At 100% the ring inverts and spins once.
- **Library:** cards cascade in on load in a diagonal wave. Hovering tilts a card in 3D (≤ 6°). Opening a card expands it via shared layout into the detail panel, where the formula draws itself in stroke by stroke.
- **Stats:** the chart line **draws on** (path length animation), area hatch fills upward, the heatmap waves in diagonally, and hovering a cell enlarges it with a crosshair through its row and column.
- **Keypad (mobile):** keys bounce up from the bottom on run start (staggered). Every tap has a press, ripple and digit-fly-to-slot trail.

#### Performance & safety budget
- 60 fps sustained on a mid-range phone (Moto G-class) during a Sprint at `Absurd`. If 10 consecutive frames take more than 20ms, the app **automatically downgrades** one intensity tier for the session and shows a one-time toast.
- At most 1 particle system and 12 concurrently animating elements on the run stage. Particles are canvas-free DOM/CSS (or one shared `<canvas>` overlay) and are pooled and recycled.
- `will-change` applies only while animating. No animation runs on hidden tabs (`document.visibilityState`).
- Input path benchmark: keystroke → state commit → next-problem DOM present in **< 4ms** of main-thread time, independent of animation tier (tested).

---

## 6. Error Handling & Edge Cases

- **Invalid Sprint config:** Start is disabled with an inline reason when no operation is enabled or any range fails `1 ≤ min ≤ max ≤ 9999`. Division ranges whose divisor range is only `{0}` are impossible because the minimum bound is `1`.
- **Degenerate ranges:** when range cardinality is 1, anti-repeat is skipped rather than looping forever. Generators use bounded redraw loops (≤ 50 tries) with a deterministic fallback, so they never hang.
- **Import JSON:** rejects files over 2 MB, invalid JSON, a missing or unknown `schemaVersion`, or failed validation, with a specific error message and no state change. A valid file shows a summary (`N runs, M PBs, K tricks`) and requires confirmation before replacing state.
- **Date handling:** local dates are always derived through one `toLocalDateKey(date)` helper. Streaks are computed by stepping calendar days (not by 24h arithmetic), so DST transitions never break or double-count a day.
- **Audio:** the `AudioContext` is created lazily on the first user gesture. If creation fails or the browser blocks it, sound silently stays off, and the toggle shows it is unavailable.
- **Service worker updates:** `registerType: 'prompt'`. A new version shows an "Update available — reload" pill and never reloads mid-run.

---

## 7. Testing Strategy

- **Engine unit tests (Vitest, `src/engine/**/*.test.ts`):**
  - `rng`: same seed → identical sequences; `randInt` bounds inclusive; `weightedPick` never selects a zero-weight item.
  - `sprint`: for each preset and random custom ranges over 10,000 seeded draws, every problem has an integer answer `≥ 0`, operands within range, division has zero remainder and a non-zero divisor, and there are no immediate repeats when cardinality > 1.
  - `scoring`: fingerprint canonicalization (op order independent, irrelevant ranges omitted), PB comparison rules, slowest-op tie-breaks, streak across month/year boundaries and DST dates.
  - **Trick property suite (all 42):** for 500 seeded generations each, `answer` is a non-negative integer; recomputing `display` with plain arithmetic equals `answer`; operands satisfy the trick's cue predicate (e.g. same tens digit with ones summing to 10); `hintSteps.length ∈ [2, 4]` and each step mentions at least one generated operand or intermediate. The registry has exactly 42 unique ids, with 7 per family.
  - `mastery`: all §5.3 worked invariants plus a randomized property test that the result is always an integer in `0..100`.
  - `export`: CSV escaping (commas/quotes), JSON round-trip export → import → deep-equal state.
- **Boundary lint:** ESLint `no-restricted-imports` / `no-restricted-globals` on `src/engine/**` runs in CI with `npm run lint`.
- **Component tests (Vitest + Testing Library, jsdom):** auto-submit on exact answer without Enter, focus kept after solve, hint/reveal sequencing, reset two-step guard, storage corruption recovery.
- **E2E smoke (Playwright):** load the app, complete a seeded 30s Sprint via typed answers (test hook exposes the seed), see the summary and PB; open the Library and generate a sample; run 3 Practice problems; check Stats renders the heatmap; work offline after first load (service worker).
- **Motion & layout tests:**
  - Component test: with motion `Absurd`, keystroke → next problem is in the DOM synchronously (no awaited animation), and 50 rapid-fire correct answers are all recorded.
  - `Still` tier and `prefers-reduced-motion` (emulated) produce zero running `Animation` objects (`document.getAnimations().length === 0` after interactions).
  - Playwright layout matrix at the 7 viewports in §5.7: no horizontal overflow (`scrollWidth <= innerWidth`), no page scroll on run screens, prompt width ≥ 70% of stage width on run screens, and screenshot snapshots per breakpoint.
  - Palette lint: a build-time check scans CSS output and inline SVG for color values; anything other than `#000`/`#fff`/`currentColor`/`transparent`/`var(--fg|--bg)` fails the build.
  - Playwright performance trace of a 30s Sprint at `Absurd` with 4× CPU throttle: p95 frame time ≤ 20ms, and the auto-downgrade path is exercised.
- **Gate:** each delivery stage must pass `npm run lint && npm test && npm run build` before the next one starts.

---

## 8. Delivery Stages

| Stage | Scope | Exit criteria |
| :--- | :--- | :--- |
| **0. Scaffold** | Vite + React 19 + TS strict + Tailwind v4, ESLint engine boundary, Vitest, Playwright, local fonts, ink/paper tokens, palette lint, full-viewport grid shell, `motion` + motion tokens/intensity provider | Full-screen B/W shell with animated tab switching builds; lint/test/build green |
| **1. Sprint engine** | `rng`, `types`, `sprint`, `scoring` + tests | Engine property tests pass |
| **2. Sprint UI** | Setup/run/summary, auto-submit input, HUD, keypad, storage layer for prefs/runs/PBs/activity, full input-response animation table (§5.9), session rail, run-end explosion | Playable, fully animated Sprint persisted across reloads; input-sync and layout-matrix tests pass |
| **3. Trick engine** | 42 trick definitions + property suite, `mastery` + picker | All 42 pass property suite; mastery invariants pass |
| **4. Library & Practice UI** | Library browser/detail, Practice setup/run/summary, hint/reveal, handoff from Sprint | Full Practice loop updates mastery |
| **5. Stats & portability** | KPIs, PBs, SVG chart, heatmap, breakdowns, recent runs, CSV/JSON export/import, reset | Stats reflect seeded fixtures; import/export round-trips |
| **6. Polish & ship** | Ambient/celebration motion pass, perf auto-downgrade, theme wipe, audio, Zen retract, shortcuts modal, reduced motion/`Still`, PWA, `vercel.json`, E2E smoke, a11y pass | Lighthouse PWA installable; axe shows no serious issues; perf trace within budget; E2E green |

---

## 9. Acceptance Criteria

1. A user can complete a 120s Standard Sprint using only number keys (no Enter, no mouse). Every correct answer advances within one frame, and focus is never lost.
2. Every one of the 42 tricks generates problems that match its cue, has integer answers, and has 2–4 number-specific hint steps (proven by the property suite).
3. Mastery follows §5.3 exactly: 13% after one clean on-target solve, 100% after eight consecutive ones.
4. Sprint Summary identifies the slowest operation and routes to the mapped Practice family in one click.
5. Stats shows streaks, PBs, trend chart, 52-week heatmap, per-op and per-trick breakdowns, and the last 25 runs, all derived from local storage only.
6. Export JSON → Reset → Import JSON restores an identical state.
7. After the first visit the app loads and is fully usable offline, with no requests to any external origin.
8. On a 375×667 touch viewport the prompt and custom keypad fit inside `100dvh` with no OS keyboard and no scroll during a run.
9. With reduced motion active (or intensity `Still`) no animations run, yet every input still shows a visible static state change. The UI contains only pure black and white at rest (palette lint passes).
10. Every keystroke, tap, hover, solve, error, hint, reveal, screen change and number change has a visible animation starting in the same frame (§5.9 table), and none of them delays the next problem or drops a keystroke.
11. Every screen fills the whole viewport at all 7 test resolutions (360×640 through 3440×1440), with no horizontal overflow, no page scroll on run screens, and no empty side margins wider than one gutter.
12. A 30s Sprint at `Absurd` holds p95 frame time ≤ 20ms under 4× CPU throttle, or automatically downgrades intensity.
13. `npm run lint && npm test && npm run build` passes on the final commit.

---

## 10. What Is Left to the Builder

- Exact easing/spring fine-tuning within the §5.9 token ranges, and which ambient effects land in `Absurd` vs `Full`, provided the responsiveness table and performance budget hold.
- Exact halftone/dither pattern artwork (must stay pure B/W and `currentColor`-driven).
- Exact visual layout of the brand mark SVG and shortcut cheat-sheet dialog.
- Exact file boundaries within each delivery stage (§8) and test-runner script names, to be detailed in the Implementation Plan via `writing-plans` right after spec approval.
