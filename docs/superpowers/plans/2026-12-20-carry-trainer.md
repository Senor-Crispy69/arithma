# Carry Protocol Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the dedicated `Carry` Protocol (`#/carry`) with a 5-rung addition-carry ladder, interactive Split-Beat micro-step scaffolding (`Anchor + Bump` and `Look-Ahead Bump`), Ghost `+1` visual column cues, automatic mastery-driven scaffolding fade into Raw Recall, and persisted `arithma.v1.carryMastery` telemetry.

**Architecture:** All carry generation, column-carry detection, place-value beat decomposition, and stage-capped mastery math live as pure, deterministic TypeScript in `src/engine/carry/` (zero React/DOM imports). `src/state/storage.ts`, `src/engine/export.ts`, and `src/state/store.tsx` persist `arithma.v1.carryMastery` and `lastCarrySetup` backward-compatibly. `src/screens/CarryScreen.tsx` renders the Protocol setup, multi-beat/ghost/raw active cockpit (paired with `NumericKeypad` on mobile), and mastery delta summary.

**Tech Stack:** React 19, TypeScript 5.8 (`strict` + `noUncheckedIndexedAccess`), Tailwind CSS v4, Vitest + Testing Library, Playwright + `@axe-core/playwright`.

**Spec:** `docs/superpowers/specs/2026-12-20-carry-trainer-design.md`

## Global Constraints

- Strict pure-engine lint boundary: `src/engine/carry/**` must import zero React, DOM, state, hook, or theme modules (`npm run lint` enforces `eslint.config.js`).
- Anti-goal invariant: zero trailing-zero or non-carrying filler problems (`37 + 80`, `40 + 90`, `32 + 54` are forbidden; every problem must strictly trigger the rung's target column carry `>= 10` with non-zero digits in the carrying column).
- Anti-goal invariant: never ask for right-to-left reversed digit entry; every beat and final answer types naturally left-to-right and auto-submits on exact match with no `Enter` key.
- Auto-fade thresholds: `Auto` scaffolding selects `split` at `0–34%` rung mastery, `ghost` at `35–69%`, and `raw` at `70–100%`.
- Stage quality caps: `split` caps attempt quality `q <= 0.42` (graduates across `35%` into `ghost`), `ghost` caps `q <= 0.76` (graduates across `70%` into `raw`), and `raw` allows `q <= 1.0` so `80%+` mastery requires unassisted `raw` solves.
- Preserve all existing Arithma features, tests, storage keys (`arithma.v1.*`), WCAG 2.1 AA compliance across light/dark themes, and `375×667` zero-overflow mobile layout.

## Review Focus

1. **Trailing-zero or no-carry leakage across 5 rungs:** Any generated problem where an active carry column has a `0` digit (e.g. `37 + 80`) or sums to `< 10` violates the core user requirement; pinned by a 2,500-draw property test in Task 1.
2. **Compound multi-column jumps inside Split-Beat on 3-digit problems:** In `Anchor + Bump`, decomposing `267 + 185` into `267 + 180` would still leave two simultaneous carries (`100` + `80` carry); decomposing by each non-zero place value of the second addend (`267 + 100 = 367` → `367 + 80 = 447` → `447 + 5 = 452`) guarantees every beat is a single-place jump; pinned in Task 1.
3. **Split-Beat mastery inflation past 80% without Wheels-Off solves:** Repeated fast solves in `split` or `ghost` mode must graduate the user to the next fade stage but never cross `80%` ("Mastered") until solved in `raw`; pinned by mastery-cap unit test in Task 1.
4. **In-flight stage or strategy switching mid-problem:** Toggling `Split-Beat` ↔ `Ghost +1` ↔ `Raw` or `Anchor + Bump` ↔ `Look-Ahead Bump` while on Beat 2 of a problem must reset `beatIndex` to `0` and clear `buffer` without out-of-bounds beat reads; pinned in Task 3.
5. **Legacy v1 backup import & `375×667` mobile touch fit:** Restoring a v1 JSON backup lacking `carryMastery` must hydrate all 5 rungs cleanly, and mobile `CarryScreen` in `Split-Beat` mode with `NumericKeypad` must fit inside `375×667` with zero scroll and zero Axe violations; pinned in Tasks 2 and 4.

---

### Task 1: Domain Types & Pure Carry Engine (`src/engine/carry/`)

**Files:**
- Modify: `src/engine/types.ts`
- Create: `src/engine/carry/rungs.ts`
- Create: `src/engine/carry/index.ts`
- Test: `src/engine/carry/carry.test.ts`

**Interfaces:**
- Produces in `src/engine/types.ts`:
  ```ts
  export type CarryRungId =
    | 'carry-clean-10'
    | 'carry-overshoot-2d'
    | 'carry-tens-3d'
    | 'carry-double-chain'
    | 'carry-ripple-nine';

  export type CarryScaffoldMode = 'auto' | 'split' | 'ghost' | 'raw';
  export type CarryActiveStage = 'split' | 'ghost' | 'raw';
  export type CarrySplitStrategy = 'anchor-bump' | 'look-ahead';
  export type CarryDurationSeconds = 60 | 120 | 180 | 300;

  export type CarryScope =
    | { kind: 'all' }
    | { kind: 'rung'; rungId: CarryRungId };

  export interface CarrySetup {
    scope: CarryScope;
    scaffoldMode: CarryScaffoldMode;
    strategy: CarrySplitStrategy;
    timed: boolean;
    durationSeconds: CarryDurationSeconds;
  }

  export interface CarryRungMeta {
    id: CarryRungId;
    order: 1 | 2 | 3 | 4 | 5;
    title: string;
    shortRule: string;
    description: string;
    example: string;
    targetMs: number;
  }

  export interface CarryBeat {
    label: string;
    promptEquation: string;
    answer: number;
  }

  export interface CarryProblem {
    id: string;
    rungId: CarryRungId;
    rungTitle: string;
    left: number;
    right: number;
    display: string;
    answer: number;
    /** Which place columns receive an incoming +1 carry ('tens' for ones>=10, 'hundreds' for tens+carry>=10) */
    carryTargets: readonly ('tens' | 'hundreds')[];
    anchorBeats: readonly CarryBeat[];
    lookAheadBeats: readonly CarryBeat[];
    hintSteps: readonly string[];
    workedSteps: readonly string[];
  }
  ```
  Also extend `SessionMode` in `src/engine/types.ts` to `'sprint' | 'practice' | 'factoring' | 'amc' | 'carry'`.
- Produces in `src/engine/carry/index.ts`:
  - `ALL_CARRY_RUNG_IDS: readonly CarryRungId[]`
  - `CARRY_RUNGS: readonly CarryRungMeta[]`
  - `CARRY_RUNGS_BY_ID: Record<CarryRungId, CarryRungMeta>`
  - `MARQUEE_CARRY_SHOWCASE: readonly { rungId: CarryRungId; display: string; breakdown: string }[]`
  - `DEFAULT_CARRY_SETUP: CarrySetup`
  - `isCarryRungId(v: unknown): v is CarryRungId`
  - `isCarryDurationSeconds(v: unknown): v is CarryDurationSeconds`
  - `createInitialCarryMasteryMap(): Record<CarryRungId, TopicMasteryRecord<CarryRungId>>`
  - `resolveCarryStage(scaffoldMode: CarryScaffoldMode, masteryPercent: number): CarryActiveStage`
  - `recordCarryAttempt(prev: TopicMasteryRecord<CarryRungId>, attempt: { stage: CarryActiveStage; hintsUsed: number; revealed: boolean; elapsedMs: number; targetMs: number; timestampIso: string }): TopicMasteryRecord<CarryRungId>`
  - `getCarryRungsForScope(scope: CarryScope): readonly CarryRungMeta[]`
  - `generateRungCarryProblem(rungId: CarryRungId, rng: Rng): CarryProblem`
  - `generateCarryProblem(scope: CarryScope, masteryMap: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>, sessionRecentIds: readonly CarryRungId[], rng: Rng, prevDisplay?: string | null): CarryProblem`

- [ ] **Step 1: Write the failing unit & property tests in `src/engine/carry/carry.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { computeMasteryPercent } from '../mastery';
import { createRng } from '../rng';
import {
  ALL_CARRY_RUNG_IDS,
  CARRY_RUNGS_BY_ID,
  createInitialCarryMasteryMap,
  generateCarryProblem,
  generateRungCarryProblem,
  recordCarryAttempt,
  resolveCarryStage,
} from './index';

describe('Carry Protocol Pure Engine', () => {
  it(
    'enforces strict non-zero carry invariants and single-place Anchor+Bump beats across 2,500 draws',
    () => {
      const rng = createRng(20261220);
      for (const rungId of ALL_CARRY_RUNG_IDS) {
        for (let i = 0; i < 500; i++) {
          const p = generateRungCarryProblem(rungId, rng);
          expect(p.left + p.right).toBe(p.answer);
          expect(p.anchorBeats.at(-1)?.answer).toBe(p.answer);
          expect(p.lookAheadBeats.at(-1)?.answer).toBe(p.answer);
          expect(p.anchorBeats.length).toBeGreaterThanOrEqual(2);
          expect(p.lookAheadBeats.length).toBe(2);

          const u1 = p.left % 10;
          const u2 = p.right % 10;
          const t1 = Math.floor(p.left / 10) % 10;
          const t2 = Math.floor(p.right / 10) % 10;

          if (rungId === 'carry-clean-10') {
            expect(u1).toBeGreaterThan(0);
            expect(u2).toBeGreaterThan(0);
            expect(u1 + u2).toBe(10);
            expect(p.carryTargets).toContain('tens');
          } else if (rungId === 'carry-overshoot-2d') {
            expect(u1).toBeGreaterThan(1);
            expect(u2).toBeGreaterThan(1);
            expect(u1 + u2).toBeGreaterThanOrEqual(11);
            expect(p.carryTargets).toContain('tens');
          } else if (rungId === 'carry-tens-3d') {
            expect(u1).toBeGreaterThan(0);
            expect(u2).toBeGreaterThan(0);
            expect(u1 + u2).toBeLessThan(10);
            expect(t1).toBeGreaterThan(0);
            expect(t2).toBeGreaterThan(0);
            expect(t1 + t2).toBeGreaterThanOrEqual(10);
            expect(p.carryTargets).toEqual(['hundreds']);
          } else if (rungId === 'carry-double-chain') {
            expect(u1 + u2).toBeGreaterThanOrEqual(10);
            expect(t1).toBeGreaterThan(0);
            expect(t2).toBeGreaterThan(0);
            expect(t1 + t2).toBeGreaterThanOrEqual(10);
            expect(p.carryTargets).toEqual(['tens', 'hundreds']);
          } else if (rungId === 'carry-ripple-nine') {
            expect(u1 + u2).toBeGreaterThanOrEqual(10);
            expect(t1 + t2).toBe(9);
            expect(p.carryTargets).toEqual(['tens', 'hundreds']);
          }
        }
      }
    },
    15_000,
  );

  it('graduates Auto stage at 35% and 70% while capping Split-Beat and Ghost mastery below 80%', () => {
    expect(resolveCarryStage('auto', 0)).toBe('split');
    expect(resolveCarryStage('auto', 34)).toBe('split');
    expect(resolveCarryStage('auto', 35)).toBe('ghost');
    expect(resolveCarryStage('auto', 69)).toBe('ghost');
    expect(resolveCarryStage('auto', 70)).toBe('raw');
    expect(resolveCarryStage('raw', 10)).toBe('raw');

    const map = createInitialCarryMasteryMap();
    let rec = map['carry-clean-10'];
    const targetMs = CARRY_RUNGS_BY_ID['carry-clean-10'].targetMs;

    for (let i = 0; i < 20; i++) {
      rec = recordCarryAttempt(rec, {
        stage: 'split',
        hintsUsed: 0,
        revealed: false,
        elapsedMs: 1500,
        targetMs,
        timestampIso: '2026-12-20T00:00:00.000Z',
      });
    }
    const splitPct = computeMasteryPercent(rec);
    expect(splitPct).toBeGreaterThanOrEqual(35);
    expect(splitPct).toBeLessThanOrEqual(45);

    for (let i = 0; i < 20; i++) {
      rec = recordCarryAttempt(rec, {
        stage: 'ghost',
        hintsUsed: 0,
        revealed: false,
        elapsedMs: 1500,
        targetMs,
        timestampIso: '2026-12-20T00:00:00.000Z',
      });
    }
    const ghostPct = computeMasteryPercent(rec);
    expect(ghostPct).toBeGreaterThanOrEqual(70);
    expect(ghostPct).toBeLessThan(80);

    for (let i = 0; i < 20; i++) {
      rec = recordCarryAttempt(rec, {
        stage: 'raw',
        hintsUsed: 0,
        revealed: false,
        elapsedMs: 1500,
        targetMs,
        timestampIso: '2026-12-20T00:00:00.000Z',
      });
    }
    expect(computeMasteryPercent(rec)).toBeGreaterThanOrEqual(85);
  });

  it('cycles rungs adaptively without back-to-back rung repeats', () => {
    const rng = createRng(77);
    const map = createInitialCarryMasteryMap();
    let recent: typeof ALL_CARRY_RUNG_IDS[number][] = [];
    let prev: string | null = null;
    for (let i = 0; i < 25; i++) {
      const p = generateCarryProblem({ kind: 'all' }, map, recent, rng, prev);
      if (recent.length > 0) expect(p.rungId).not.toBe(recent[0]);
      recent = [p.rungId, ...recent.slice(0, 3)];
      prev = p.display;
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/carry/carry.test.ts`
Expected: FAIL (`Cannot find module './index'`)

- [ ] **Step 3: Add Carry types to `src/engine/types.ts` and implement `src/engine/carry/rungs.ts` & `src/engine/carry/index.ts`**

- Decompose `anchorBeats` by each non-zero place value of `right` from largest place to smallest (e.g. `right = 185` → `+ 100`, `+ 80`, `+ 5`; `right = 83` → `+ 80`, `+ 3`) so every beat adds a single place value.
- Build `lookAheadBeats` as 2 beats: Beat 1 computes the bumped leading prefix (`Math.floor(answer / 10)` for 2-digit carries or `Math.floor(answer / 100)` when only hundreds carry in `carry-tens-3d`, e.g. for `37 + 83`: `3 + 8 + 1 = 12`; for `267 + 185`: `26 + 18 + 1 = 45`; for `174 + 283`: `1 + 2 + 1 = 4`), and Beat 2 types the complete `answer`.
- In `recordCarryAttempt`, apply stage cap to `speedFactor`: `stage === 'split' ? Math.min(0.42, speedFactor) : stage === 'ghost' ? Math.min(0.76, speedFactor) : speedFactor`.

- [ ] **Step 4: Run test and lint to verify purity and pass**

Run: `npx vitest run src/engine/carry/carry.test.ts && npm run lint`
Expected: PASS (3 tests passing, 0 lint errors)

---

### Task 2: Persistence, Backup Export/Import & Store Actions

**Files:**
- Modify: `src/engine/export.ts`
- Modify: `src/state/storage.ts`
- Modify: `src/state/store.tsx`
- Modify: `src/state/storage.test.ts`
- Modify: `src/engine/export.test.ts`

**Interfaces:**
- Consumes: `CarryRungId`, `CarrySetup`, `TopicMasteryRecord` from `src/engine/types.ts`; `createInitialCarryMasteryMap`, `DEFAULT_CARRY_SETUP`, `isCarryDurationSeconds`, `isCarryRungId` from `src/engine/carry`.
- Produces:
  - `STORAGE_KEYS.carryMastery = 'arithma.v1.carryMastery'`
  - `PersistedState.carryMastery: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>`
  - `UserPrefs.lastCarrySetup: CarrySetup` (optional in legacy stored JSON & `ExportablePrefs`, hydrated with `DEFAULT_CARRY_SETUP`)
  - `isValidCarrySetup(value: unknown): value is CarrySetup` in `src/engine/export.ts`
  - `useArithmaStore().updateCarryMastery(rungId: CarryRungId, nextRecord: TopicMasteryRecord<CarryRungId>): void`

- [ ] **Step 1: Add failing persistence and legacy-backup tests in `src/state/storage.test.ts` and `src/engine/export.test.ts`**

Assert `Object.keys(state.carryMastery)` has length `5`, `state.prefs.lastCarrySetup.scaffoldMode === 'auto'`, and `parseAndValidateBackupJson` on legacy `SAMPLE_STATE` (without `carryMastery`) returns `ok: true` with all 5 `carryMastery` rungs hydrated.

- [ ] **Step 2: Run storage & export tests to verify failure**

Run: `npx vitest run src/state/storage.test.ts src/engine/export.test.ts`
Expected: FAIL (`carryMastery` undefined)

- [ ] **Step 3: Implement `carryMastery` and `lastCarrySetup` across `export.ts`, `storage.ts`, and `store.tsx`**

Include `'carry'` in valid `SessionRecord.mode` checks in both `export.ts` and `storage.ts`, and include `carryMastery` in `store.tsx`'s immediate-flush `lastCriticalRef`.

- [ ] **Step 4: Run storage & export tests to verify pass**

Run: `npx vitest run src/state/storage.test.ts src/engine/export.test.ts`
Expected: PASS

---

### Task 3: Carry Protocol Screen (`src/screens/CarryScreen.tsx`)

**Files:**
- Create: `src/screens/CarryScreen.tsx`
- Test: `src/screens/CarryScreen.test.tsx`

**Interfaces:**
- Consumes: `useArithmaStore()`, `NumericKeypad`, `useKeypadVisible`, `evaluateAnswerBuffer`, and `src/engine/carry` exports.
- Produces: `export function CarryScreen(props: { zen: boolean; onExitZen: () => void; onRunActiveChange: (active: boolean) => void }): JSX.Element`

- [ ] **Step 1: Write component tests in `src/screens/CarryScreen.test.tsx`**

Test cases:
1. Starts `Carry` session at `0%` mastery (`Auto` → `Split-Beat`), displays Beat `1/2` (`Anchor + Bump`), auto-advances to Beat `2/2` on exact Beat 1 digits without `Enter`, auto-submits Beat 2 to increment `carry-solved-count` to `1` and show `carry-post-solve-flash`, supports `H` hint and `R` reveal card, and renders `Carry Summary` with `carry-mastery-deltas`.
2. Switching in-flight from `Split-Beat` to `Ghost +1` or toggling `Anchor + Bump` ↔ `Look-Ahead` mid-problem resets the beat state cleanly and renders `carry-ghost-badges` in `Ghost +1` mode.

- [ ] **Step 2: Run test to verify failure**

Run: `npx vitest run src/screens/CarryScreen.test.tsx`
Expected: FAIL (`Cannot find module './CarryScreen'`)

- [ ] **Step 3: Implement `CarryScreen.tsx`**

- **Protocol Control Bar:** Timing pills (`Untimed`, `60s`, `120s`, `180s`, `300s`), Scaffolding pills (`Auto`, `Split-Beat`, `Ghost +1`, `Raw`), Strategy toggle (`Anchor + Bump` / `Look-Ahead`), and `Rung` drawer (All 5 Mixed + 5 individual rungs with order badges `01`–`05` and live mastery %).
- **Setup Hero (`00 · Carry Protocol`):** Headline *"Stop holding the floating one. / Bump left-to-right. Let it fade."*, `Start Carry Drill` dual-arrow CTA (`Enter`), and dual counter-scrolling marquees.
- **Active Cockpit:**
  - Allows live switching of Scaffolding (`Auto / Split-Beat / Ghost +1 / Raw`) and Strategy (`Anchor + Bump / Look-Ahead`) via compact pills above the problem; any mode/strategy change resets `beatIndex = 0` and `buffer = ''`.
  - In `split` stage: renders completed beats with checkmarks, highlights the active beat equation (e.g. `37 + 80 =`), and auto-advances `beatIndex` on digit match; final beat commits the solve.
  - In `ghost` stage: renders `data-testid="carry-ghost-badges"` showing accent `+1` badge(s) (`+1 ten`, `+1 hundred`) directly above the prompt and takes the full sum in one `?` input.
  - In `raw` stage: renders clean prompt + single `?` input.
  - Mobile touch viewports render `NumericKeypad` with `inputMode="none"` and compact spacing fitting `375×667`.

- [ ] **Step 4: Run test after wiring route in Task 4 (or direct render) to verify pass**

Run: `npx vitest run src/screens/CarryScreen.test.tsx`
Expected: PASS

---

### Task 4: Shell Navigation, Stats Integration & E2E / Accessibility Verification

**Files:**
- Modify: `src/hooks/useHashRoute.ts`
- Modify: `src/components/TopBar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/components/ShortcutModal.tsx`
- Modify: `src/components/FooterBar.tsx`
- Modify: `src/screens/HomeScreen.tsx`
- Modify: `src/screens/StatsScreen.tsx`
- Modify: `e2e/arithma.spec.ts`

**Interfaces:**
- Extends `ScreenId` with `'carry'` (`#/carry`).
- TopBar order & shortcuts `1–7`: `1` Sprint, `2` Tricks, `3` Practice, `4` Carry, `5` Factoring, `6` AMC, `7` Stats.
- `StatsScreen.tsx`: Restores `carryMastery` & `lastCarrySetup` on JSON backup import, displays the 5-rung Carry Ladder mastery panel in Section `05`, and adds `'carry'` filter/badge in Section `06` Session Archive.

- [ ] **Step 1: Wire `CarryScreen` into `useHashRoute.ts`, `TopBar.tsx`, `App.tsx`, `ShortcutModal.tsx`, `FooterBar.tsx`, `HomeScreen.tsx`, and `StatsScreen.tsx`**

Ensure TopBar tabs use compact padding so all 7 tabs fit cleanly on desktop and scroll smoothly on mobile without WCAG 2.5.3 `aria-label` mismatches.

- [ ] **Step 2: Extend `e2e/arithma.spec.ts` with Carry E2E, Axe WCAG AA audit (`/#/carry`), and `375×667` mobile touch zero-scroll test**

Add `/#/carry` to the light/dark Axe WCAG AA route list, add an E2E test solving a `Split-Beat` Carry problem beat-by-beat without `Enter` and finishing to `Carry Summary`, and verify `375×667` mobile viewport zero-overflow on `/#/carry`.

- [ ] **Step 3: Run full verification pipeline**

Run: `npm run lint && npm test && npm run test:e2e`
Expected: 0 lint errors, all Vitest suites pass, production PWA build succeeds, and all Playwright E2E + Axe WCAG AA + `375×667` mobile checks pass.
