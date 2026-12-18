import { describe, expect, it } from 'vitest'
import { createRng } from './rng'

const draw = (seed: number, n: number): number[] => {
  const rng = createRng(seed)
  return Array.from({ length: n }, () => rng.next())
}

describe('createRng', () => {
  it('is deterministic for the same seed', () => {
    expect(draw(42, 50)).toEqual(draw(42, 50))
  })

  it('differs for different seeds', () => {
    expect(draw(1, 10)).not.toEqual(draw(2, 10))
  })

  it('returns floats in [0, 1)', () => {
    for (const x of draw(7, 10_000)) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })

  it('accepts seed 0 and negative or fractional seeds', () => {
    expect(draw(0, 3)).toEqual(draw(0, 3))
    expect(draw(-5, 3)).toEqual(draw(-5, 3))
    expect(draw(1.5, 3)).toEqual(draw(1.5, 3))
  })

  describe('int', () => {
    it('stays within the inclusive range and hits both ends', () => {
      const rng = createRng(3)
      const seen = new Set<number>()
      for (let i = 0; i < 2_000; i++) {
        const n = rng.int(-2, 2)
        expect(Number.isInteger(n)).toBe(true)
        expect(n).toBeGreaterThanOrEqual(-2)
        expect(n).toBeLessThanOrEqual(2)
        seen.add(n)
      }
      expect([...seen].sort()).toEqual([-1, -2, 0, 1, 2])
    })

    it('returns min when min === max', () => {
      const rng = createRng(9)
      for (let i = 0; i < 20; i++) expect(rng.int(5, 5)).toBe(5)
    })

    it('handles large ranges', () => {
      const rng = createRng(11)
      for (let i = 0; i < 1_000; i++) {
        const n = rng.int(0, 1_000_000_000)
        expect(Number.isInteger(n)).toBe(true)
        expect(n).toBeGreaterThanOrEqual(0)
        expect(n).toBeLessThanOrEqual(1_000_000_000)
      }
    })

    it('throws on min > max or non-integer bounds', () => {
      const rng = createRng(1)
      expect(() => rng.int(3, 2)).toThrow()
      expect(() => rng.int(0.5, 2)).toThrow()
    })
  })

  describe('pick', () => {
    it('picks an element and throws on an empty list', () => {
      const rng = createRng(5)
      const items = ['x', 'y', 'z'] as const
      for (let i = 0; i < 50; i++) expect(items).toContain(rng.pick(items))
      expect(() => rng.pick([])).toThrow()
    })
  })
})
