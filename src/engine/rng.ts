export type Rng = () => number;

/** Mulberry32 deterministic 32-bit PRNG. */
export function createRng(seed?: number): Rng {
  let state = (seed !== undefined ? seed : Math.floor(Math.random() * 0x1_0000_0000)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Inclusive integer in [min, max]. */
export function randInt(rng: Rng, min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
    throw new Error(`Invalid randInt bounds: [${min}, ${max}]`);
  }
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick uniformly from a non-empty readonly array. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) {
    throw new Error('Cannot pick from an empty array');
  }
  const index = Math.floor(rng() * items.length);
  const chosen = items[index];
  if (chosen === undefined) {
    throw new Error('RNG produced out-of-range index');
  }
  return chosen;
}

/** Pick proportional to non-negative weights; never picks zero-weight items if positive weight exists. */
export function weightedPick<T>(
  rng: Rng,
  items: readonly T[],
  weights: readonly number[],
): T {
  if (items.length === 0 || items.length !== weights.length) {
    throw new Error('weightedPick requires matching non-empty arrays');
  }
  let total = 0;
  for (const w of weights) {
    if (w > 0) total += w;
  }
  if (total <= 0) {
    return pick(rng, items);
  }
  let threshold = rng() * total;
  for (let i = 0; i < items.length; i++) {
    const w = weights[i] ?? 0;
    if (w <= 0) continue;
    threshold -= w;
    if (threshold < 0) {
      return items[i]!;
    }
  }
  for (let i = items.length - 1; i >= 0; i--) {
    if ((weights[i] ?? 0) > 0) {
      return items[i]!;
    }
  }
  return pick(rng, items);
}

/** Pure Fisher-Yates shuffle returning a new array. */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}
