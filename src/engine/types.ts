export const OPS = ['add', 'sub', 'mul', 'div'] as const
export type Op = (typeof OPS)[number]

/** Inclusive integer range. */
export interface Range {
  min: number
  max: number
}

/** Ranges for the two operands of a base operation. */
export interface OperandRanges {
  a: Range
  b: Range
}

/**
 * Sprint settings. Subtraction reuses `addRanges` (as the inverse of addition) and division
 * reuses `mulRanges` (as the inverse of multiplication).
 */
export interface SprintConfig {
  ops: Op[]
  addRanges: OperandRanges
  mulRanges: OperandRanges
  durationSec: number
}

/** A generated sprint problem as displayed: `a <op> b = answer`. */
export interface Problem {
  op: Op
  a: number
  b: number
  answer: number
}

/** One solved problem inside a run. Sprint problems carry `op`; trick problems carry `trickId`. */
export interface ProblemAttempt {
  op?: Op
  trickId?: string
  a: number
  b: number
  answer: number
  ms: number
  hinted: boolean
}

export type RunMode = 'sprint' | 'trick'

export interface Run {
  id: string
  mode: RunMode
  config: SprintConfig
  /** Epoch milliseconds. */
  startedAt: number
  durationMs: number
  problems: ProblemAttempt[]
}

export interface Streak {
  current: number
  best: number
}

export interface Profile {
  themeId: string
  sound: boolean
  zen: boolean
  ranges: SprintConfig
  /** Best score (problems solved) keyed by `configKey(config)`. */
  pbs: Record<string, number>
  streak: Streak
}
