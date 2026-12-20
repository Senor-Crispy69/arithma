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

          // Verify every Anchor+Bump beat adds a single place value (at most one non-zero digit in added chunk)
          let prevRunning = p.left;
          for (const beat of p.anchorBeats) {
            const delta = beat.answer - prevRunning;
            expect(delta).toBeGreaterThan(0);
            const nonZeroDigits = String(delta).replace(/0/g, '');
            expect(nonZeroDigits.length).toBe(1);
            prevRunning = beat.answer;
          }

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
            expect(u1).toBeGreaterThan(0);
            expect(u2).toBeGreaterThan(0);
            expect(u1 + u2).toBeGreaterThanOrEqual(10);
            expect(t1).toBeGreaterThan(0);
            expect(t2).toBeGreaterThan(0);
            expect(t1 + t2).toBeGreaterThanOrEqual(10);
            expect(p.carryTargets).toEqual(['tens', 'hundreds']);
          } else if (rungId === 'carry-ripple-nine') {
            expect(u1).toBeGreaterThan(0);
            expect(u2).toBeGreaterThan(0);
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

  it('never spoils the final sum in hintSteps and zero-pads two-digit tails in carry-tens-3d hints', () => {
    const rng = createRng(909);
    let sawZeroPaddedTens3d = false;

    for (const rungId of ALL_CARRY_RUNG_IDS) {
      for (let i = 0; i < 300; i++) {
        const p = generateRungCarryProblem(rungId, rng);
        const answerRegex = new RegExp(`\\b${p.answer}\\b`);
        for (const hint of p.hintSteps) {
          expect(
            answerRegex.test(hint),
            `Hint "${hint}" spoiled final answer ${p.answer} for ${p.display}`,
          ).toBe(false);
        }

        if (rungId === 'carry-tens-3d' && p.answer % 100 < 10) {
          sawZeroPaddedTens3d = true;
          const padded = String(p.answer % 100).padStart(2, '0');
          const lookAheadHint = p.hintSteps.at(-1) ?? '';
          expect(lookAheadHint).toContain(padded);
        }
      }
    }

    expect(sawZeroPaddedTens3d).toBe(true);
  });
});
