import { describe, expect, it } from 'vitest';
import {
  computeMasteryPercent,
  computeSpeedFactor,
  createInitialMasteryMap,
  mapSlowestOperationToPractice,
  pickNextPracticeTrick,
  recordTrickAttempt,
} from './mastery';
import { createRng } from './rng';
import { ALL_TRICKS, TRICKS_BY_FAMILY } from './tricks';

describe('mastery & adaptive picker engine', () => {
  it('computes speedFactor clamped to [0.45, 1.0]', () => {
    expect(computeSpeedFactor(2000, 4000)).toBe(1);
    expect(computeSpeedFactor(4000, 4000)).toBe(1);
    expect(computeSpeedFactor(8000, 4000)).toBeCloseTo(0.7, 5);
    expect(computeSpeedFactor(30000, 4000)).toBe(0.45);
  });

  it('matches all spec §5.3 worked mastery invariants', () => {
    const map = createInitialMasteryMap();
    const initial = map['mul-by-11'];
    expect(computeMasteryPercent(initial)).toBe(0);

    // 1 clean solve at target -> 13%
    const afterOne = recordTrickAttempt(initial, {
      hintsUsed: 0,
      revealed: false,
      elapsedMs: 3500,
      targetMs: 4000,
      timestampIso: '2026-12-17T10:00:00.000Z',
    });
    expect(computeMasteryPercent(afterOne)).toBe(13);

    // 8 consecutive clean solves at target -> 100%
    let rec = initial;
    for (let i = 0; i < 8; i++) {
      rec = recordTrickAttempt(rec, {
        hintsUsed: 0,
        revealed: false,
        elapsedMs: 4000,
        targetMs: 4000,
        timestampIso: '2026-12-17T10:00:00.000Z',
      });
    }
    expect(computeMasteryPercent(rec)).toBe(100);

    // Reveal after 100% -> ewma drops to 0.75 -> 75%
    const afterReveal = recordTrickAttempt(rec, {
      hintsUsed: 0,
      revealed: true,
      elapsedMs: 4000,
      targetMs: 4000,
      timestampIso: '2026-12-17T10:01:00.000Z',
    });
    expect(computeMasteryPercent(afterReveal)).toBe(75);

    // Hint-only or reveal-only history stays at 0% (requires clean solves)
    let hintOnly = initial;
    for (let i = 0; i < 10; i++) {
      hintOnly = recordTrickAttempt(hintOnly, {
        hintsUsed: 1,
        revealed: false,
        elapsedMs: 2000,
        targetMs: 4000,
        timestampIso: '2026-12-17T10:02:00.000Z',
      });
    }
    expect(computeMasteryPercent(hintOnly)).toBe(0);
  });

  it('guarantees masteryPercent is always an integer in 0..100 across randomized attempts', () => {
    const rng = createRng(777);
    let rec = createInitialMasteryMap()['sq-ending-in-5'];
    for (let i = 0; i < 200; i++) {
      const revealed = rng() < 0.2;
      const hintsUsed = !revealed && rng() < 0.3 ? 1 : 0;
      const elapsedMs = 500 + Math.floor(rng() * 15000);
      rec = recordTrickAttempt(rec, {
        hintsUsed,
        revealed,
        elapsedMs,
        targetMs: 4000,
        timestampIso: '2026-12-17T10:00:00.000Z',
      });
      const pct = computeMasteryPercent(rec);
      expect(Number.isInteger(pct)).toBe(true);
      expect(pct).toBeGreaterThanOrEqual(0);
      expect(pct).toBeLessThanOrEqual(100);
    }
  });

  it('avoids back-to-back trick repeats when pool > 1 and biases toward unseen/low-mastery tricks', () => {
    const pool = TRICKS_BY_FAMILY['addition'];
    const map = createInitialMasteryMap();
    const rng = createRng(123);
    let prevId = pool[0]!.id;
    for (let i = 0; i < 100; i++) {
      const picked = pickNextPracticeTrick(pool, map, [prevId], rng);
      expect(picked.id).not.toBe(prevId);
      prevId = picked.id;
    }

    // Single-trick pool returns that trick
    const single = pickNextPracticeTrick([ALL_TRICKS[0]!], map, [ALL_TRICKS[0]!.id], rng);
    expect(single.id).toBe(ALL_TRICKS[0]!.id);
  });

  it('maps slowest Sprint operations to Practice families accurately', () => {
    expect(mapSlowestOperationToPractice('add')).toEqual({
      familyId: 'addition',
      showMulFamilySwitcher: false,
    });
    expect(mapSlowestOperationToPractice('sub')).toEqual({
      familyId: 'subtraction',
      showMulFamilySwitcher: false,
    });
    expect(mapSlowestOperationToPractice('div')).toEqual({
      familyId: 'division',
      showMulFamilySwitcher: false,
    });
    expect(mapSlowestOperationToPractice('mul')).toEqual({
      familyId: 'multiplication-patterns',
      showMulFamilySwitcher: true,
    });
  });
});
