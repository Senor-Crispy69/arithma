import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import { ALL_TRICK_IDS, TRICK_FAMILY_IDS } from '../trickIds';
import type { TrickId, TrickProblem } from '../types';
import {
  ALL_TRICKS,
  TRICKS_BY_FAMILY,
  TRICK_FAMILIES,
  evaluateDisplayExpression,
} from './index';

const CUE_PREDICATES: Record<TrickId, (p: TrickProblem) => boolean> = {
  // Addition (7)
  'add-left-to-right': (p) => p.operands.length === 2 && p.operands[0]! >= 100 && p.operands[1]! >= 100,
  'add-round-adjust': (p) =>
    p.operands.length === 2 &&
    p.operands.some((n) => n % 10 === 8 || n % 10 === 9 || n % 100 >= 97),
  'add-compatible-pairs': (p) =>
    p.operands.length === 2 && p.operands[0]! < 100 && p.operands[1]! < 100 && p.operands[0]! + p.operands[1]! > 100,
  'add-near-doubles': (p) => {
    if (p.operands.length !== 2) return false;
    const diff = Math.abs(p.operands[0]! - p.operands[1]!);
    return diff >= 1 && diff <= 4;
  },
  'add-mirror-reversal': (p) => {
    if (p.operands.length !== 2) return false;
    const [a, b] = p.operands as [number, number];
    const t1 = Math.floor(a / 10);
    const u1 = a % 10;
    const t2 = Math.floor(b / 10);
    const u2 = b % 10;
    return a >= 12 && a <= 98 && t1 !== u1 && t1 === u2 && u1 === t2;
  },
  'add-triple-cluster': (p) => {
    if (p.operands.length !== 3) return false;
    const [a, b, c] = p.operands as [number, number, number];
    return (a + b) % 100 === 0 || (a + c) % 100 === 0 || (b + c) % 100 === 0;
  },
  'add-arithmetic-series': (p) => {
    if (p.operands.length !== 5) return false;
    const d = p.operands[1]! - p.operands[0]!;
    return d >= 1 && p.operands.every((n, i) => i === 0 || n - p.operands[i - 1]! === d);
  },

  // Subtraction (7)
  'sub-shopkeeper-count-up': (p) => {
    if (p.operands.length !== 2) return false;
    const [a, b] = p.operands as [number, number];
    return a > b && Math.floor(a / 100) === Math.floor(b / 100) + 1 && a - b < 100;
  },
  'sub-from-power-of-ten': (p) => {
    const a = p.operands[0]!;
    return (a === 1000 || a === 10000) && p.operands[1]! < a;
  },
  'sub-round-subtrahend': (p) => {
    const b = p.operands[1]!;
    return p.operands[0]! > b && (b % 10 === 7 || b % 10 === 8 || b % 10 === 9);
  },
  'sub-constant-difference': (p) => {
    const [a, b] = p.operands as [number, number];
    const rem = b % 100;
    return a > b && rem >= 93 && rem <= 98;
  },
  'sub-left-to-right-no-borrow': (p) =>
    p.operands.length === 2 && p.operands[0]! >= 200 && p.operands[1]! >= 100 && p.operands[0]! > p.operands[1]!,
  'sub-mirror-reversal': (p) => {
    const [a, b] = p.operands as [number, number];
    const t1 = Math.floor(a / 10);
    const u1 = a % 10;
    const t2 = Math.floor(b / 10);
    const u2 = b % 10;
    return a > b && a >= 21 && b >= 12 && t1 === u2 && u1 === t2;
  },
  'sub-split-century-bridge': (p) => {
    const [a, b] = p.operands as [number, number];
    const century = Math.floor(a / 100) * 100;
    return a > century && b < century && century - b <= 45 && a - century <= 45;
  },

  // Special Multipliers (7)
  'mul-by-11': (p) => p.operands[1] === 11 && p.operands[0]! >= 12,
  'mul-by-5': (p) => p.operands[1] === 5 && p.operands[0]! >= 14,
  'mul-by-25': (p) => p.operands[1] === 25 && p.operands[0]! % 4 === 0,
  'mul-by-125': (p) => p.operands[1] === 125 && p.operands[0]! % 8 === 0,
  'mul-by-9': (p) => p.operands[1] === 9 && p.operands[0]! >= 12,
  'mul-by-99': (p) => p.operands[1] === 99 && p.operands[0]! >= 12 && p.operands[0]! <= 98,
  'mul-by-15': (p) => p.operands[1] === 15 && p.operands[0]! % 2 === 0 && p.operands[0]! >= 12,

  // Multiplication Patterns (7)
  'mul-double-and-halve': (p) => {
    const [a, b] = p.operands as [number, number];
    return (a % 2 === 0 && b % 5 === 0) || (b % 2 === 0 && a % 5 === 0);
  },
  'mul-difference-of-squares': (p) => {
    const [a, b] = p.operands as [number, number];
    const mid = (a + b) / 2;
    return a < b && Number.isInteger(mid) && mid % 10 === 0;
  },
  'mul-same-tens-ones-sum-10': (p) => {
    const [a, b] = p.operands as [number, number];
    return (
      a >= 21 &&
      b >= 21 &&
      Math.floor(a / 10) === Math.floor(b / 10) &&
      (a % 10) + (b % 10) === 10
    );
  },
  'mul-ones-same-tens-sum-10': (p) => {
    const [a, b] = p.operands as [number, number];
    return (
      a >= 11 &&
      b >= 11 &&
      Math.floor(a / 10) + Math.floor(b / 10) === 10 &&
      a % 10 === b % 10
    );
  },
  'mul-teens-cross': (p) =>
    p.operands[0]! >= 12 && p.operands[0]! <= 19 && p.operands[1]! >= 12 && p.operands[1]! <= 19,
  'mul-above-100': (p) =>
    p.operands[0]! >= 101 && p.operands[0]! <= 115 && p.operands[1]! >= 101 && p.operands[1]! <= 115,
  'mul-below-100': (p) =>
    p.operands[0]! >= 88 && p.operands[0]! <= 99 && p.operands[1]! >= 88 && p.operands[1]! <= 99,

  // Squaring (7)
  'sq-ending-in-5': (p) => p.operands.length === 1 && p.operands[0]! % 10 === 5,
  'sq-ending-in-1': (p) => p.operands.length === 1 && p.operands[0]! % 10 === 1 && p.operands[0]! >= 21,
  'sq-ending-in-9': (p) => p.operands.length === 1 && p.operands[0]! % 10 === 9 && p.operands[0]! >= 19,
  'sq-50s': (p) => p.operands.length === 1 && p.operands[0]! >= 51 && p.operands[0]! <= 59,
  'sq-40s': (p) => p.operands.length === 1 && p.operands[0]! >= 41 && p.operands[0]! <= 49,
  'sq-near-100': (p) => {
    const n = p.operands[0]!;
    return p.operands.length === 1 && ((n >= 88 && n <= 99) || (n >= 101 && n <= 115));
  },
  'sq-anchor-identity': (p) => {
    const n = p.operands[0]!;
    const u = n % 10;
    return p.operands.length === 1 && n >= 22 && n <= 88 && [2, 3, 4, 6, 7, 8].includes(u);
  },

  // Division (14)
  'div-by-5': (p) => p.operands[1] === 5 && p.operands[0]! % 5 === 0,
  'div-by-25': (p) => p.operands[1] === 25 && p.operands[0]! % 25 === 0,
  'div-by-4-and-8': (p) =>
    (p.operands[1] === 4 || p.operands[1] === 8) && p.operands[0]! % p.operands[1]! === 0,
  'div-cancel-zeros-factors': (p) =>
    p.operands[0]! % 10 === 0 && p.operands[1]! % 10 === 0 && p.operands[0]! % p.operands[1]! === 0,
  'div-split-dividend': (p) => {
    const [dividend, divisor] = p.operands as [number, number];
    return divisor >= 3 && divisor <= 9 && dividend % divisor === 0;
  },
  'div-sequential-factors': (p) => {
    const [dividend, divisor] = p.operands as [number, number];
    return [12, 14, 15, 16, 18].includes(divisor) && dividend % divisor === 0;
  },
  'div-by-9-and-11-exact': (p) => {
    const [dividend, divisor] = p.operands as [number, number];
    return (divisor === 9 || divisor === 11) && dividend % divisor === 0;
  },
  'div-by-125': (p) => p.operands[1] === 125 && p.operands[0]! % 125 === 0,
  'div-by-15': (p) => p.operands[1] === 15 && p.operands[0]! % 15 === 0,
  'div-by-50': (p) => p.operands[1] === 50 && p.operands[0]! % 50 === 0,
  'div-by-75': (p) => p.operands[1] === 75 && p.operands[0]! % 75 === 0,
  'div-scale-by-2': (p) => {
    const [dividend, divisor] = p.operands as [number, number];
    return [35, 45, 55].includes(divisor) && dividend % divisor === 0;
  },
  'div-halve-both': (p) => {
    const [dividend, divisor] = p.operands as [number, number];
    return dividend % 2 === 0 && divisor % 2 === 0 && dividend % divisor === 0;
  },
  'div-by-37-repdigit': (p) => {
    const [dividend, divisor] = p.operands as [number, number];
    return divisor === 37 && dividend % 111 === 0;
  },
};

describe('49 mental-math tricks property suite', () => {
  it('registers 49 unique tricks (14 division, 7 in each other family across 6 families)', () => {
    expect(TRICK_FAMILIES).toHaveLength(6);
    expect(ALL_TRICKS).toHaveLength(49);
    expect(new Set(ALL_TRICKS.map((t) => t.id)).size).toBe(49);
    expect(new Set(ALL_TRICKS.map((t) => t.id))).toEqual(new Set(ALL_TRICK_IDS));
    for (const fam of TRICK_FAMILY_IDS) {
      expect(TRICKS_BY_FAMILY[fam]).toHaveLength(fam === 'division' ? 14 : 7);
    }
    for (const trick of ALL_TRICKS) {
      expect(trick.workedExamples).toHaveLength(2);
      for (const ex of trick.workedExamples) {
        expect(evaluateDisplayExpression(ex.display)).toBe(ex.answer);
        expect(ex.steps.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('passes 500 seeded generations per trick (24,500 total): integer answer, expression match, cue predicate, and 2-4 dynamic hints', { timeout: 15_000 }, () => {
    for (const trick of ALL_TRICKS) {
      const rng = createRng(1000 + ALL_TRICKS.indexOf(trick));
      const predicate = CUE_PREDICATES[trick.id];
      for (let i = 0; i < 500; i++) {
        const p = trick.generate(rng);
        expect(Number.isInteger(p.answer), `${trick.id} integer answer`).toBe(true);
        expect(p.answer, `${trick.id} non-negative`).toBeGreaterThanOrEqual(0);
        expect(evaluateDisplayExpression(p.display), `${trick.id} eval(${p.display})`).toBe(
          p.answer,
        );
        expect(predicate(p), `${trick.id} cue predicate failed for ${p.display}`).toBe(true);
        expect(p.hintSteps.length, `${trick.id} hint count`).toBeGreaterThanOrEqual(2);
        expect(p.hintSteps.length, `${trick.id} hint count`).toBeLessThanOrEqual(4);
        for (const step of p.hintSteps) {
          expect(/\d+/.test(step), `${trick.id} step missing concrete number: "${step}"`).toBe(true);
        }
      }
    }
  });
});
