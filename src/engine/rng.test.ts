import { describe, expect, it } from 'vitest';
import { createRng, pick, randInt, shuffle, weightedPick } from './rng';

describe('rng', () => {
  it('produces identical sequences for the same seed', () => {
    const a = createRng(1337);
    const b = createRng(1337);
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = createRng(100);
    const b = createRng(200);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).not.toEqual(seqB);
  });

  it('randInt returns inclusive bounds and hits both endpoints', () => {
    const rng = createRng(42);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const value = randInt(rng, 3, 7);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(7);
      seen.add(value);
    }
    expect(seen).toEqual(new Set([3, 4, 5, 6, 7]));
  });

  it('randInt throws if min > max', () => {
    const rng = createRng(1);
    expect(() => randInt(rng, 10, 5)).toThrow();
  });

  it('pick throws on empty array', () => {
    const rng = createRng(1);
    expect(() => pick(rng, [])).toThrow();
  });

  it('weightedPick never selects zero-weight items when positive weights exist', () => {
    const rng = createRng(99);
    const items = ['a', 'b', 'c', 'd'];
    const weights = [0, 5, 0, 1];
    for (let i = 0; i < 300; i++) {
      const chosen = weightedPick(rng, items, weights);
      expect(chosen === 'b' || chosen === 'd').toBe(true);
    }
  });

  it('weightedPick falls back cleanly when all weights are zero', () => {
    const rng = createRng(7);
    const items = ['x', 'y', 'z'];
    const chosen = weightedPick(rng, items, [0, 0, 0]);
    expect(items).toContain(chosen);
  });

  it('shuffle returns a new permutation without mutating input', () => {
    const rng = createRng(55);
    const original = [1, 2, 3, 4, 5, 6];
    const result = shuffle(rng, original);
    expect(original).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...result].sort((a, b) => a - b)).toEqual(original);
  });
});
