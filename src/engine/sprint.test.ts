import { describe, expect, it } from 'vitest'
import { createRng } from './rng'
import {
  DEFAULT_SPRINT_CONFIG,
  checkAnswer,
  generateProblem,
  generateProblems,
  validateConfig,
} from './sprint'
import { OPS, type Op, type Problem, type SprintConfig } from './types'

const configFor = (ops: Op[], overrides: Partial<SprintConfig> = {}): SprintConfig => ({
  ...DEFAULT_SPRINT_CONFIG,
  ops,
  ...overrides,
})

const many = (config: SprintConfig, n = 2_000, seed = 123): Problem[] =>
  generateProblems(config, createRng(seed), n)

const holds = (p: Problem): boolean => {
  switch (p.op) {
    case 'add':
      return p.a + p.b === p.answer
    case 'sub':
      return p.a - p.b === p.answer
    case 'mul':
      return p.a * p.b === p.answer
    case 'div':
      return p.b !== 0 && p.a / p.b === p.answer
  }
}

describe('generateProblem: every operation', () => {
  it.each(OPS)('%s problems are arithmetically correct whole numbers ≥ 0', (op) => {
    for (const p of many(configFor([op]))) {
      expect(p.op).toBe(op)
      expect(holds(p)).toBe(true)
      for (const n of [p.a, p.b, p.answer]) {
        expect(Number.isInteger(n)).toBe(true)
        expect(n).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('addition operands come from the add ranges', () => {
    const config = configFor(['add'], {
      addRanges: { a: { min: 10, max: 20 }, b: { min: 30, max: 40 } },
    })
    for (const p of many(config)) {
      expect(p.a).toBeGreaterThanOrEqual(10)
      expect(p.a).toBeLessThanOrEqual(20)
      expect(p.b).toBeGreaterThanOrEqual(30)
      expect(p.b).toBeLessThanOrEqual(40)
    }
  })

  it('multiplication operands come from the mul ranges', () => {
    const config = configFor(['mul'], {
      mulRanges: { a: { min: 2, max: 5 }, b: { min: 50, max: 60 } },
    })
    for (const p of many(config)) {
      expect(p.a).toBeGreaterThanOrEqual(2)
      expect(p.a).toBeLessThanOrEqual(5)
      expect(p.b).toBeGreaterThanOrEqual(50)
      expect(p.b).toBeLessThanOrEqual(60)
    }
  })

  it('subtraction is the inverse of addition: (x + y) − x = y, never negative', () => {
    const config = configFor(['sub'], {
      addRanges: { a: { min: 10, max: 20 }, b: { min: 30, max: 40 } },
    })
    for (const p of many(config)) {
      expect(p.answer).toBeGreaterThanOrEqual(30)
      expect(p.answer).toBeLessThanOrEqual(40)
      expect(p.b).toBeGreaterThanOrEqual(10)
      expect(p.b).toBeLessThanOrEqual(20)
      expect(p.a).toBe(p.b + p.answer)
      expect(p.a - p.b).toBeGreaterThanOrEqual(0)
    }
  })

  it('division is the inverse of multiplication with no remainder', () => {
    const config = configFor(['div'], {
      mulRanges: { a: { min: 2, max: 12 }, b: { min: 2, max: 100 } },
    })
    for (const p of many(config)) {
      expect(p.a % p.b).toBe(0)
      expect(p.b).toBeGreaterThanOrEqual(2)
      expect(p.b).toBeLessThanOrEqual(12)
      expect(p.answer).toBeGreaterThanOrEqual(2)
      expect(p.answer).toBeLessThanOrEqual(100)
    }
  })

  it('only uses enabled operations and eventually uses all of them', () => {
    const seen = new Set(many(configFor(['add', 'div'])).map((p) => p.op))
    expect([...seen].sort()).toEqual(['add', 'div'])
    expect(new Set(many(DEFAULT_SPRINT_CONFIG).map((p) => p.op)).size).toBe(4)
  })
})

describe('generateProblem: edge ranges', () => {
  it('min === max yields a fixed problem for every op', () => {
    const fixed = { a: { min: 7, max: 7 }, b: { min: 3, max: 3 } }
    const config = configFor([...OPS], { addRanges: fixed, mulRanges: fixed })
    const byOp = new Map(many(config, 200).map((p) => [p.op, p]))
    expect(byOp.get('add')).toEqual({ op: 'add', a: 7, b: 3, answer: 10 })
    expect(byOp.get('sub')).toEqual({ op: 'sub', a: 10, b: 7, answer: 3 })
    expect(byOp.get('mul')).toEqual({ op: 'mul', a: 7, b: 3, answer: 21 })
    expect(byOp.get('div')).toEqual({ op: 'div', a: 21, b: 7, answer: 3 })
  })

  it('allows zero operands for add, sub and mul', () => {
    const zero = { a: { min: 0, max: 0 }, b: { min: 0, max: 0 } }
    const config = configFor(['add', 'sub', 'mul'], { addRanges: zero, mulRanges: zero })
    for (const p of many(config, 100)) {
      expect(p.answer).toBe(0)
      expect(holds(p)).toBe(true)
    }
  })

  it('never divides by zero when the divisor range includes 0', () => {
    const config = configFor(['div'], {
      mulRanges: { a: { min: 0, max: 3 }, b: { min: 0, max: 10 } },
    })
    const problems = many(config)
    for (const p of problems) expect(p.b).not.toBe(0)
    expect(problems.some((p) => p.answer === 0)).toBe(true) // 0 ÷ n = 0 is fine
  })

  it('handles large ranges without losing precision', () => {
    const big = { a: { min: 0, max: 1_000_000 }, b: { min: 1, max: 1_000_000 } }
    const config = configFor([...OPS], { addRanges: big, mulRanges: big })
    for (const p of many(config, 5_000)) {
      expect(holds(p)).toBe(true)
      expect(Number.isSafeInteger(p.a)).toBe(true)
      expect(Number.isSafeInteger(p.answer)).toBe(true)
    }
  })
})

describe('generateProblem: determinism', () => {
  it('produces identical sequences for the same seed', () => {
    expect(many(DEFAULT_SPRINT_CONFIG, 100, 99)).toEqual(many(DEFAULT_SPRINT_CONFIG, 100, 99))
  })

  it('produces different sequences for different seeds', () => {
    expect(many(DEFAULT_SPRINT_CONFIG, 100, 1)).not.toEqual(many(DEFAULT_SPRINT_CONFIG, 100, 2))
  })
})

describe('validateConfig', () => {
  it('accepts the default config', () => {
    expect(() => validateConfig(DEFAULT_SPRINT_CONFIG)).not.toThrow()
  })

  it.each<[string, Partial<SprintConfig>]>([
    ['no operations', { ops: [] }],
    ['min > max', { addRanges: { a: { min: 5, max: 4 }, b: { min: 1, max: 2 } } }],
    ['negative bound', { addRanges: { a: { min: -1, max: 4 }, b: { min: 1, max: 2 } } }],
    ['fractional bound', { mulRanges: { a: { min: 1.5, max: 4 }, b: { min: 1, max: 2 } } }],
    ['non-positive duration', { durationSec: 0 }],
    ['unsafe product', { mulRanges: { a: { min: 1, max: 2 ** 30 }, b: { min: 1, max: 2 ** 30 } } }],
  ])('rejects %s', (_name, overrides) => {
    expect(() => validateConfig(configFor(DEFAULT_SPRINT_CONFIG.ops, overrides))).toThrow()
  })

  it('rejects division when the divisor range is only zero', () => {
    const config = configFor(['div'], {
      mulRanges: { a: { min: 0, max: 0 }, b: { min: 1, max: 5 } },
    })
    expect(() => validateConfig(config)).toThrow(/divisor/i)
    expect(() => generateProblem(config, createRng(1))).toThrow(/divisor/i)
  })

  it('ignores the zero-only divisor range when division is off', () => {
    const config = configFor(['mul'], {
      mulRanges: { a: { min: 0, max: 0 }, b: { min: 1, max: 5 } },
    })
    expect(() => validateConfig(config)).not.toThrow()
  })
})

describe('checkAnswer', () => {
  const p: Problem = { op: 'mul', a: 12, b: 12, answer: 144 }

  it('accepts the exact answer, ignoring surrounding whitespace', () => {
    expect(checkAnswer(p, '144')).toBe(true)
    expect(checkAnswer(p, ' 144 ')).toBe(true)
  })

  it('rejects wrong, partial, empty and malformed input', () => {
    for (const input of ['143', '14', '', '   ', '1 44', '144.0', '+144', '-144', '1e2', 'abc']) {
      expect(checkAnswer(p, input)).toBe(false)
    }
  })

  it('accepts zero and tolerates leading zeros', () => {
    const zero: Problem = { op: 'sub', a: 5, b: 5, answer: 0 }
    expect(checkAnswer(zero, '0')).toBe(true)
    expect(checkAnswer(p, '0144')).toBe(true)
  })
})
