# Arithma Carry Protocol — Design Specification

**Date:** 2026-12-20
**Status:** Draft — Awaiting User Approval

---

## 1. Intent & Why

Right-to-left school column addition (`37 + 83`: compute `7 + 3 = 10`, park `0`, hold a floating `1` in working memory, add `3 + 8 = 11`, tack on the parked `1` to get `12`, then reverse the digits to type `120`) overloads working memory and causes mental blanking.

Crucially, adding a clean multiple of ten (`37 + 80 = 117`) is **already effortless** for the user because `80` is treated as `8` tens with `0` ones—no column spills into another. The freeze happens specifically when **non-zero digits cross 10** and trigger a carry into the next place value.

The **Carry Protocol** (`#/carry`) isolates and rewires this exact bottleneck by:
1. Guaranteeing **100% genuine carries** (zero trailing-zero or no-carry filler problems).
2. Breaking carries into **two effortless micro-beats** at first (leveraging the user's existing `37 + 80 = 117` reflex or a direct look-ahead tens bump) so working memory never holds two steps simultaneously.
3. **Automatically fading** the scaffolding away (from Split-Beat → Ghost `+1` Cue → Raw Recall) as speed and clean accuracy climb.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Dedicated **`Carry`** Protocol tab (`#/carry`) matching Arithma's Sprint/Practice/Factoring/AMC visual studio shell.
- **5-Rung Addition Carry Ladder** progressing from clean-10 2-digit carries (`37 + 83`) to 9-ripple chain carries (`197 + 286`).
- **3-Stage Scaffolding Fade** (`Auto-Fade` by mastery threshold, plus manual override pills `Split-Beat`, `Ghost +1`, `Raw`).
- Instant zero-`Enter` digit auto-submit on every micro-beat and final answer, desktop keyboard + mobile `NumericKeypad` (`375×667` zero-scroll).
- Per-rung mastery tracking (`0–100%`), `H` hint steps, `R` full breakdown reveal, and persisted `arithma.v1.carryMastery` history.

### Non-Goals
- Multiplication carries or subtraction borrows in v1 *(Our Call: keep the trainer laser-focused on addition carrying first so every rung builds one unified reflex).*

### Anti-Goals (Failure Conditions Even If Code Compiles)
- **NEVER generate fake/no-carry problems:** Problems like `37 + 80`, `40 + 90`, or `32 + 54` where `onesA === 0`, `onesB === 0`, or the targeted place column sums to `< 10` are strictly forbidden.
- **NEVER force right-to-left digit entry:** Users must never be asked to type the ones digit first and tens digit backward; inputs always flow naturally toward the final left-to-right number.

---

## 3. Approaches Considered

1. **Approach 1 — Dedicated `Carry` Protocol with 3-Stage Scaffolding Fade (Selected)**
   - Dedicated Top-Bar tab (`#/carry`), 5-rung carry ladder, interactive 2-beat micro-inputs that fade into a Ghost `+1` visual cue and then into Raw single-box recall as mastery increases.
   - *Trade-off:* Adds a new screen (`CarryScreen.tsx`), pure engine module (`src/engine/carry/`), and `arithma.v1.carryMastery` storage key, in exchange for directly training and fading the cognitive micro-steps.
2. **Approach 2 — Embed Carry Tricks Inside `Practice` & `Tricks` (Rejected)**
   - Adds static carry cards to the 42-trick library and `Practice` mode.
   - *Why rejected:* `Practice` only supports a single final-answer input with text hints; it cannot provide split-beat micro-inputs or progressive visual scaffolding fade.

---

## 4. Detailed Design

### 4.1 The 5-Rung Carry Ladder (`src/engine/carry/`)

Every generator enforces non-zero operands in the active carry column(s) and strict column overflow (`≥ 10`):

| Rung ID | Title | Pattern & Strict Invariants | Example | Target Clean Time |
| :--- | :--- | :--- | :--- | :--- |
| `carry-clean-10` | **1. Clean-10 Carries** | 2-digit `AB + CD` where `B, D ∈ [1..9]` and `B + D === 10` (`A + C ∈ [4..17]`). | `37 + 83 = 120` | `3,200 ms` |
| `carry-overshoot-2d` | **2. 2-Digit Overshoots** | 2-digit `AB + CD` where `B, D ∈ [2..9]` and `B + D ∈ [11..18]` (never `10`). | `37 + 86 = 123` | `3,800 ms` |
| `carry-tens-3d` | **3. Tens-to-Hundreds Carry** | 3-digit + 2/3-digit where **tens** cross 10 (`T₁ + T₂ ≥ 10`, `T₁, T₂ ≥ 1`) while ones stay `< 10` (`U₁ + U₂ ≤ 9`, `U₁, U₂ ≥ 1`), isolating mid-number carries. | `174 + 283 = 457` | `4,500 ms` |
| `carry-double-chain` | **4. Double Carries** | Both ones **and** tens cross 10 (`U₁ + U₂ ≥ 10` and `T₁ + T₂ + 1 ≥ 11` with `T₁ + T₂ ≥ 10`). | `267 + 185 = 452` | `5,200 ms` |
| `carry-ripple-nine` | **5. 9-Ripple Carries** | Ones cross 10 (`U₁ + U₂ ≥ 10`), and tens digits sum to **exactly `9`** (`T₁ + T₂ === 9`), so the carried `+1` tips `9 → 10` and ripples into the hundreds! | `147 + 256 = 403` | `5,000 ms` |

*(In `Mixed` scope, adaptive mastery weighting samples across all 5 rungs, prioritizing low-mastery rungs.)*

### 4.2 The 3-Stage Scaffolding Fade & Mental Strategies

Users can leave scaffolding on **`Auto`** (driven by the active rung's mastery %) or lock any stage manually in the top bar:

1. **Stage 1 — `Split-Beat` (Wheels On · Auto at `0–34%` mastery)**
   Breaks the problem into **two rapid auto-submit beats** (each beat auto-advances on exact digit match with zero `Enter` key). Users can switch between two mental strategies *(Our Call: default to **Anchor + Bump** since `37 + 80` is already natural for the user)*:
   - **Strategy A: Anchor + Bump (Default)**
     - *Beat 1:* Strip the second ones digit (`83 → 80`) and do the easy tens jump: `37 + 80 = [ 117 ]`
     - *Beat 2:* Add the remaining ones across the ten boundary: `117 + 3 = [ 120 ]` *(For 3-digit problems like `267 + 185`, Beat 1 adds hundreds+tens `267 + 180 = [ 447 ]`, Beat 2 adds ones `447 + 5 = [ 452 ]`.)*
   - **Strategy B: Look-Ahead Bump**
     - *Beat 1:* Glance right (`7 + 3 ≥ 10`, carry happens!) and type the **bumped front** immediately: `3 + 8 + 1 = [ 12 ]`
     - *Beat 2:* Type the full sum with the ones remainder (`0`) snapped on: `[ 120 ]`

2. **Stage 2 — `Ghost +1` (Half-Fade · Auto at `35–69%` mastery)**
   Single final-answer slot (`?`), but the prompt displays a subtle accent **`+1`** carry pill directly above each column that receives a carry:
   ```text
        +1
        37 + 83
          ?
   ```
   Reminds the brain *upfront* that the tens sum gets `+1`, while practicing single-shot full-number entry (`120`).

3. **Stage 3 — `Raw Recall` (Wheels Off · Auto at `70–100%` mastery)**
   Pure unassisted prompt (`37 + 83`) and single underlined `?` input—identical to Sprint conditions. Clean solves in `Raw` and `Ghost +1` push mastery toward `100%` *(Our Call: `Split-Beat` clean solves build mastery up to `45%` so `Auto` naturally graduates you to `Ghost +1`, and `Ghost +1` builds mastery up to `75%` so `Auto` graduates you to `Raw Recall` to earn `80–100%` mastery!).*

### 4.3 Cockpit & Protocol UI Sketch (`CarryScreen.tsx`)

```text
┌──────────────────────────────────────────────────────────────────────┐
│  [Untimed | 60s | 120s | 180s]  │  [Auto | Split | Ghost +1 | Raw]  │
│                                 │  [Strategy: Anchor+Bump] [Rung ▾] │
├──────────────────────────────────────────────────────────────────────┤
│  Elapsed: 0:14        [Rung 1 · Split-Beat 1/2]          Solved: 6  │
│                                                                      │
│                             37 + 83                                  │
│                                                                      │
│      Step 1/2: Easy tens jump →  37 + 80 =  __117__                  │
│      Step 2/2: Cross the ten  → 117 +  3 =  ___?___                  │
│                                                                      │
│                H hint · R reveal · Esc end session                   │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 5. Constraints & Persistence

- **Pure Engine Boundary:** `src/engine/carry/` has zero React, DOM, or storage imports (enforced by `eslint.config.js`).
- **Backward-Compatible Storage:** Adds `arithma.v1.carryMastery` (`Record<CarryRungId, TopicMasteryRecord<CarryRungId>>`) and `prefs.lastCarrySetup`, hydrating safely when loading older `arithma.v1.*` profiles or JSON backups. Session mode extends `SessionMode` with `'carry'`.
- **Navigation & Accessibility:** Adds `Carry` to `TopBar.tsx` (`1–7` shortcuts), `HomeScreen.tsx`, and `StatsScreen.tsx`, maintaining zero Axe WCAG 2.1 AA violations in light/dark themes and zero vertical/horizontal overflow with `NumericKeypad` on `375×667` mobile viewports.

---

## 6. Summary of Builder Calls (Override Any If You Prefer)

1. **Addition-only v1:** All 5 rungs focus strictly on addition carries (no multiplication carries yet).
2. **Default Split-Beat Strategy:** Defaults to **Anchor + Bump** (`37 + 80 = 117` → `117 + 3 = 120`) with a 1-click toggle to **Look-Ahead Bump** (`3 + 8 + 1 = 12` → `120`).
3. **Mastery Graduation Caps:** `Auto` mode automatically graduates you from `Split-Beat` → `Ghost +1` at `35%` mastery and `Ghost +1` → `Raw Recall` at `70%` mastery (with Split-Beat capped so true `80%+` mastery requires Wheels-Off `Raw` solves).
