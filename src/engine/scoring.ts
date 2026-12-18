import { OFFICIAL_SPRINT_CONFIG } from './sprint'
import {
  OPS,
  type Op,
  type OperandRanges,
  type ProblemAttempt,
  type Run,
  type SprintConfig,
  type Streak,
} from './types'

export interface OpStat {
  count: number
  avgMs: number
}

export type OpLatencies = Partial<Record<Op, OpStat>>

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, v) => sum + v, 0) / values.length

/** Average solve time per operation. Trick attempts (no `op`) are skipped. */
export const opLatencies = (problems: readonly ProblemAttempt[]): OpLatencies => {
  const stats: OpLatencies = {}
  for (const op of OPS) {
    const times = problems.filter((p) => p.op === op).map((p) => p.ms)
    if (times.length > 0) stats[op] = { count: times.length, avgMs: mean(times) }
  }
  return stats
}

/** The slowest operation on average; ties go to the earlier op in add, sub, mul, div. */
export const bottleneck = (stats: OpLatencies): Op | null => {
  let slowest: Op | null = null
  for (const op of OPS) {
    const stat = stats[op]
    if (stat && (slowest === null || stat.avgMs > (stats[slowest]?.avgMs ?? 0))) slowest = op
  }
  return slowest
}

export const averageSolveMs = (problems: readonly ProblemAttempt[]): number =>
  mean(problems.map((p) => p.ms))

/** A sprint's score is the number of problems solved. */
export const runScore = (run: Run): number => run.problems.length

const formatRanges = ({ a, b }: OperandRanges): string => `${a.min}-${a.max},${b.min}-${b.max}`

/**
 * A canonical key for personal bests. Op order does not matter, and ranges of
 * operations that are switched off are left out.
 */
export const configKey = (config: SprintConfig): string => {
  const ops = OPS.filter((op) => config.ops.includes(op))
  const parts = [`ops=${ops.join(',')}`]
  if (ops.includes('add') || ops.includes('sub'))
    parts.push(`add=${formatRanges(config.addRanges)}`)
  if (ops.includes('mul') || ops.includes('div'))
    parts.push(`mul=${formatRanges(config.mulRanges)}`)
  parts.push(`t=${config.durationSec}`)
  return parts.join(';')
}

export const isOfficialConfig = (config: SprintConfig): boolean =>
  configKey(config) === configKey(OFFICIAL_SPRINT_CONFIG)

/** Best sprint score per config key. */
export const personalBests = (runs: readonly Run[]): Record<string, number> => {
  const bests: Record<string, number> = {}
  for (const run of runs) {
    if (run.mode !== 'sprint') continue
    const key = configKey(run.config)
    bests[key] = Math.max(bests[key] ?? 0, runScore(run))
  }
  return bests
}

export const personalBest = (runs: readonly Run[], config: SprintConfig): number | null =>
  personalBests(runs)[configKey(config)] ?? null

const DAY_MS = 86_400_000
const formatters = new Map<string, Intl.DateTimeFormat>()

const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
  let fmt = formatters.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    formatters.set(timeZone, fmt)
  }
  return fmt
}

/** The calendar day (YYYY-MM-DD) of an instant in an IANA time zone. */
export const dayKey = (timestamp: number, timeZone: string): string => {
  const parts = formatterFor(timeZone).formatToParts(timestamp)
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Days since the epoch for a YYYY-MM-DD key; immune to DST because it works on dates, not instants. */
const dayNumber = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY_MS
}

const longestRun = (days: readonly number[]): number => {
  let best = 0
  let length = 0
  for (let i = 0; i < days.length; i++) {
    length = i > 0 && days[i] === days[i - 1] + 1 ? length + 1 : 1
    best = Math.max(best, length)
  }
  return best
}

const trailingRun = (days: readonly number[]): number => {
  let length = 0
  for (let i = days.length - 1; i >= 0; i--) {
    if (i < days.length - 1 && days[i] !== days[i + 1] - 1) break
    length++
  }
  return length
}

/**
 * Daily streaks from run start times, counted in calendar days of `timeZone`.
 * The current streak survives until the end of the day after the last practice day.
 * Runs after `now` are ignored.
 */
export const streakFromRuns = (
  timestamps: readonly number[],
  now: number,
  timeZone: string,
): Streak => {
  const today = dayNumber(dayKey(now, timeZone))
  const days = [
    ...new Set(timestamps.filter((t) => t <= now).map((t) => dayNumber(dayKey(t, timeZone)))),
  ].sort((a, b) => a - b)
  if (days.length === 0) return { current: 0, best: 0 }
  const isAlive = today - days[days.length - 1] <= 1
  return { current: isAlive ? trailingRun(days) : 0, best: longestRun(days) }
}
