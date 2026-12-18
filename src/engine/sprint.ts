import type { Rng } from './rng'
import {
  OPS,
  type Op,
  type OperandRanges,
  type Problem,
  type Range,
  type SprintConfig,
} from './types'

/** The standard 2-minute preset; it keeps its own personal best. */
export const OFFICIAL_SPRINT_CONFIG: SprintConfig = {
  ops: [...OPS],
  addRanges: { a: { min: 2, max: 100 }, b: { min: 2, max: 100 } },
  mulRanges: { a: { min: 2, max: 12 }, b: { min: 2, max: 100 } },
  durationSec: 120,
}

export const DEFAULT_SPRINT_CONFIG: SprintConfig = OFFICIAL_SPRINT_CONFIG

export class SprintConfigError extends Error {
  override name = 'SprintConfigError'
}

const usesAddRanges = (ops: readonly Op[]): boolean => ops.includes('add') || ops.includes('sub')
const usesMulRanges = (ops: readonly Op[]): boolean => ops.includes('mul') || ops.includes('div')

const validateRange = (label: string, { min, max }: Range): void => {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    throw new SprintConfigError(`${label}: bounds must be whole numbers`)
  }
  if (min < 0) throw new SprintConfigError(`${label}: bounds must not be negative`)
  if (min > max) throw new SprintConfigError(`${label}: min must not exceed max`)
}

const validateOperands = (
  label: string,
  ranges: OperandRanges,
  combine: (a: number, b: number) => number,
): void => {
  validateRange(`${label} A`, ranges.a)
  validateRange(`${label} B`, ranges.b)
  if (!Number.isSafeInteger(combine(ranges.a.max, ranges.b.max))) {
    throw new SprintConfigError(`${label}: ranges are too large to compute exactly`)
  }
}

/** Division picks its divisor from the multiplication A range, skipping 0. */
const divisorRange = (a: Range): Range => {
  if (a.max < 1) throw new SprintConfigError('Division needs a divisor range above 0')
  return { min: Math.max(1, a.min), max: a.max }
}

/** Throws a SprintConfigError describing the first problem found. */
export const validateConfig = (config: SprintConfig): void => {
  if (config.ops.length === 0) throw new SprintConfigError('Enable at least one operation')
  for (const op of config.ops) {
    if (!OPS.includes(op)) throw new SprintConfigError(`Unknown operation: ${String(op)}`)
  }
  if (!Number.isFinite(config.durationSec) || config.durationSec <= 0) {
    throw new SprintConfigError('Duration must be a positive number of seconds')
  }
  if (usesAddRanges(config.ops)) validateOperands('Addition', config.addRanges, (a, b) => a + b)
  if (usesMulRanges(config.ops))
    validateOperands('Multiplication', config.mulRanges, (a, b) => a * b)
  if (config.ops.includes('div')) divisorRange(config.mulRanges.a)
}

const draw = (rng: Rng, range: Range): number => rng.int(range.min, range.max)

const makeAdd = (rng: Rng, r: OperandRanges): Problem => {
  const a = draw(rng, r.a)
  const b = draw(rng, r.b)
  return { op: 'add', a, b, answer: a + b }
}

/** (x + y) − x = y */
const makeSub = (rng: Rng, r: OperandRanges): Problem => {
  const x = draw(rng, r.a)
  const y = draw(rng, r.b)
  return { op: 'sub', a: x + y, b: x, answer: y }
}

const makeMul = (rng: Rng, r: OperandRanges): Problem => {
  const a = draw(rng, r.a)
  const b = draw(rng, r.b)
  return { op: 'mul', a, b, answer: a * b }
}

/** (x × y) ÷ x = y, with x ≠ 0 */
const makeDiv = (rng: Rng, r: OperandRanges): Problem => {
  const x = draw(rng, divisorRange(r.a))
  const y = draw(rng, r.b)
  return { op: 'div', a: x * y, b: x, answer: y }
}

const MAKERS: Record<Op, (rng: Rng, config: SprintConfig) => Problem> = {
  add: (rng, c) => makeAdd(rng, c.addRanges),
  sub: (rng, c) => makeSub(rng, c.addRanges),
  mul: (rng, c) => makeMul(rng, c.mulRanges),
  div: (rng, c) => makeDiv(rng, c.mulRanges),
}

/** One problem from a random enabled operation. Answers are whole numbers ≥ 0. */
export const generateProblem = (config: SprintConfig, rng: Rng): Problem => {
  validateConfig(config)
  return MAKERS[rng.pick(config.ops)](rng, config)
}

export const generateProblems = (config: SprintConfig, rng: Rng, count: number): Problem[] =>
  Array.from({ length: count }, () => generateProblem(config, rng))

const DIGITS_ONLY = /^\d+$/

/** True when the typed input is exactly the answer (whitespace around it is ignored). */
export const checkAnswer = (problem: Problem, input: string): boolean => {
  const trimmed = input.trim()
  return DIGITS_ONLY.test(trimmed) && Number(trimmed) === problem.answer
}
