/** A small seeded pseudo-random generator (mulberry32). Same seed → same sequence. */
export interface Rng {
  /** Float in [0, 1). */
  next(): number
  /** Integer in the inclusive range [min, max]. */
  int(min: number, max: number): number
  /** One element of a non-empty list. */
  pick<T>(items: readonly T[]): T
}

const TWO_32 = 2 ** 32
const TWO_21 = 2 ** 21
const TWO_53 = 2 ** 53

const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / TWO_32
  }
}

const assertIntRange = (min: number, max: number): void => {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    throw new RangeError(`Range bounds must be safe integers, got [${min}, ${max}]`)
  }
  if (min > max) throw new RangeError(`Range min ${min} is greater than max ${max}`)
}

export const createRng = (seed: number): Rng => {
  const next = mulberry32(seed)

  /** Uses one 32-bit draw for small spans and a 53-bit draw for larger ones. */
  const unit = (span: number): number =>
    span <= TWO_32
      ? next()
      : (Math.floor(next() * TWO_21) * TWO_32 + Math.floor(next() * TWO_32)) / TWO_53

  const int = (min: number, max: number): number => {
    assertIntRange(min, max)
    const span = max - min + 1
    return min + Math.floor(unit(span) * span)
  }

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) throw new RangeError('Cannot pick from an empty list')
    return items[int(0, items.length - 1)]
  }

  return { next, int, pick }
}
