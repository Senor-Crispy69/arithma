import { describe, expect, it } from 'vitest'
import {
  averageSolveMs,
  bottleneck,
  configKey,
  dayKey,
  isOfficialConfig,
  opLatencies,
  personalBest,
  personalBests,
  runScore,
  streakFromRuns,
} from './scoring'
import { DEFAULT_SPRINT_CONFIG, OFFICIAL_SPRINT_CONFIG } from './sprint'
import type { Op, ProblemAttempt, Run, SprintConfig } from './types'

const attempt = (op: Op, ms: number): ProblemAttempt => ({
  op,
  a: 1,
  b: 1,
  answer: 1,
  ms,
  hinted: false,
})

let nextId = 0
const run = (overrides: Partial<Run> = {}): Run => ({
  id: `run-${nextId++}`,
  mode: 'sprint',
  config: DEFAULT_SPRINT_CONFIG,
  startedAt: Date.UTC(2026, 0, 1),
  durationMs: 120_000,
  problems: [],
  ...overrides,
})

describe('opLatencies', () => {
  it('averages ms per operation and counts problems', () => {
    const stats = opLatencies([
      attempt('add', 1000),
      attempt('add', 2000),
      attempt('mul', 3000),
      attempt('div', 4500),
    ])
    expect(stats).toEqual({
      add: { count: 2, avgMs: 1500 },
      mul: { count: 1, avgMs: 3000 },
      div: { count: 1, avgMs: 4500 },
    })
  })

  it('returns an empty object for no problems and skips trick attempts', () => {
    expect(opLatencies([])).toEqual({})
    const trick: ProblemAttempt = {
      trickId: 'x11',
      a: 23,
      b: 11,
      answer: 253,
      ms: 900,
      hinted: false,
    }
    expect(opLatencies([trick])).toEqual({})
  })
})

describe('bottleneck', () => {
  it('returns the slowest operation', () => {
    expect(
      bottleneck(opLatencies([attempt('add', 900), attempt('div', 3000), attempt('mul', 2000)])),
    ).toBe('div')
  })

  it('breaks ties by fixed op order and returns null with no data', () => {
    expect(bottleneck(opLatencies([attempt('mul', 2000), attempt('sub', 2000)]))).toBe('sub')
    expect(bottleneck({})).toBeNull()
  })
})

describe('averageSolveMs / runScore', () => {
  it('averages all problems; 0 when there are none', () => {
    expect(averageSolveMs([attempt('add', 1000), attempt('mul', 2000)])).toBe(1500)
    expect(averageSolveMs([])).toBe(0)
  })

  it('scores a run by problems solved', () => {
    expect(runScore(run({ problems: [attempt('add', 1), attempt('add', 1)] }))).toBe(2)
  })
})

describe('configKey', () => {
  it('ignores op order and is stable', () => {
    const a: SprintConfig = { ...DEFAULT_SPRINT_CONFIG, ops: ['mul', 'add'] }
    const b: SprintConfig = { ...DEFAULT_SPRINT_CONFIG, ops: ['add', 'mul'] }
    expect(configKey(a)).toBe(configKey(b))
  })

  it('changes when ranges or duration change', () => {
    const base = configKey(DEFAULT_SPRINT_CONFIG)
    expect(configKey({ ...DEFAULT_SPRINT_CONFIG, durationSec: 60 })).not.toBe(base)
    expect(
      configKey({
        ...DEFAULT_SPRINT_CONFIG,
        addRanges: { a: { min: 2, max: 99 }, b: { min: 2, max: 100 } },
      }),
    ).not.toBe(base)
  })

  it('ignores ranges of disabled operations', () => {
    const addOnly: SprintConfig = { ...DEFAULT_SPRINT_CONFIG, ops: ['add'] }
    const changedMul: SprintConfig = {
      ...addOnly,
      mulRanges: { a: { min: 1, max: 1 }, b: { min: 1, max: 1 } },
    }
    expect(configKey(addOnly)).toBe(configKey(changedMul))
  })

  it('recognises the official 120 s preset', () => {
    expect(isOfficialConfig(OFFICIAL_SPRINT_CONFIG)).toBe(true)
    expect(isOfficialConfig({ ...OFFICIAL_SPRINT_CONFIG, ops: ['div', 'mul', 'sub', 'add'] })).toBe(
      true,
    )
    expect(isOfficialConfig({ ...OFFICIAL_SPRINT_CONFIG, durationSec: 60 })).toBe(false)
  })
})

describe('personalBests', () => {
  const short: SprintConfig = { ...DEFAULT_SPRINT_CONFIG, durationSec: 30 }
  const runs = [
    run({ problems: Array.from({ length: 40 }, () => attempt('add', 1)) }),
    run({ problems: Array.from({ length: 55 }, () => attempt('add', 1)) }),
    run({ config: short, problems: Array.from({ length: 12 }, () => attempt('add', 1)) }),
    run({ mode: 'trick', problems: Array.from({ length: 99 }, () => attempt('add', 1)) }),
  ]

  it('keeps the best sprint score per config', () => {
    expect(personalBests(runs)).toEqual({
      [configKey(DEFAULT_SPRINT_CONFIG)]: 55,
      [configKey(short)]: 12,
    })
  })

  it('looks up one config, null when never played', () => {
    expect(personalBest(runs, DEFAULT_SPRINT_CONFIG)).toBe(55)
    expect(personalBest(runs, { ...DEFAULT_SPRINT_CONFIG, durationSec: 10 })).toBeNull()
    expect(personalBest([], DEFAULT_SPRINT_CONFIG)).toBeNull()
  })
})

describe('dayKey', () => {
  it('uses the calendar day in the given time zone', () => {
    const t = Date.UTC(2026, 5, 1, 2, 30) // 02:30 UTC on 1 June
    expect(dayKey(t, 'UTC')).toBe('2026-06-01')
    expect(dayKey(t, 'America/Los_Angeles')).toBe('2026-05-31')
    expect(dayKey(t, 'Asia/Tokyo')).toBe('2026-06-01')
  })
})

describe('streakFromRuns', () => {
  const NY = 'America/New_York'
  // Local New York time helper (EST = UTC-5 in winter).
  const nyWinter = (day: number, hour: number, minute = 0): number =>
    Date.UTC(2026, 0, day, hour + 5, minute)

  it('is zero with no runs', () => {
    expect(streakFromRuns([], Date.UTC(2026, 0, 10), 'UTC')).toEqual({ current: 0, best: 0 })
  })

  it('counts consecutive days ending today', () => {
    const ts = [Date.UTC(2026, 0, 8, 12), Date.UTC(2026, 0, 9, 12), Date.UTC(2026, 0, 10, 8)]
    expect(streakFromRuns(ts, Date.UTC(2026, 0, 10, 20), 'UTC')).toEqual({ current: 3, best: 3 })
  })

  it('keeps the streak alive until the end of the day after the last run', () => {
    const ts = [Date.UTC(2026, 0, 8, 12), Date.UTC(2026, 0, 9, 12)]
    expect(streakFromRuns(ts, Date.UTC(2026, 0, 10, 23, 59), 'UTC').current).toBe(2)
    expect(streakFromRuns(ts, Date.UTC(2026, 0, 11, 0, 1), 'UTC')).toEqual({ current: 0, best: 2 })
  })

  it('counts several runs on one day once', () => {
    const ts = [Date.UTC(2026, 0, 9, 1), Date.UTC(2026, 0, 9, 13), Date.UTC(2026, 0, 9, 23)]
    expect(streakFromRuns(ts, Date.UTC(2026, 0, 9, 23, 30), 'UTC')).toEqual({ current: 1, best: 1 })
  })

  it('treats 23:59 and 00:01 local as two different days', () => {
    const ts = [nyWinter(9, 23, 59), nyWinter(10, 0, 1)]
    expect(streakFromRuns(ts, nyWinter(10, 12), NY)).toEqual({ current: 2, best: 2 })
  })

  it('treats 00:01 and 23:59 on the same local day as one day', () => {
    const ts = [nyWinter(10, 0, 1), nyWinter(10, 23, 59)]
    expect(streakFromRuns(ts, nyWinter(10, 23, 59), NY)).toEqual({ current: 1, best: 1 })
  })

  it('gives different answers for the same instants in different time zones', () => {
    // Two instants that straddle midnight in UTC but share one evening in New York.
    const ts = [Date.UTC(2026, 0, 10, 23), Date.UTC(2026, 0, 11, 3)] // NY: Jan 10 18:00, Jan 10 22:00
    const now = Date.UTC(2026, 0, 11, 4)
    expect(streakFromRuns(ts, now, 'UTC')).toEqual({ current: 2, best: 2 })
    expect(streakFromRuns(ts, now, NY)).toEqual({ current: 1, best: 1 })
  })

  it('counts days correctly across a DST change (23- and 25-hour days)', () => {
    // US DST starts 2026-03-08 and ends 2026-11-01.
    const spring = [Date.UTC(2026, 2, 7, 17), Date.UTC(2026, 2, 8, 16), Date.UTC(2026, 2, 9, 16)]
    expect(streakFromRuns(spring, Date.UTC(2026, 2, 9, 20), NY)).toEqual({ current: 3, best: 3 })
    const fall = [Date.UTC(2026, 9, 31, 16), Date.UTC(2026, 10, 1, 17), Date.UTC(2026, 10, 2, 17)]
    expect(streakFromRuns(fall, Date.UTC(2026, 10, 2, 20), NY)).toEqual({ current: 3, best: 3 })
  })

  it('counts days across month and year boundaries', () => {
    const ts = [Date.UTC(2025, 11, 30, 12), Date.UTC(2025, 11, 31, 12), Date.UTC(2026, 0, 1, 12)]
    expect(streakFromRuns(ts, Date.UTC(2026, 0, 1, 13), 'UTC')).toEqual({ current: 3, best: 3 })
  })

  it('tracks the best streak separately from the current one, in any input order', () => {
    const days = [20, 1, 2, 3, 4, 10, 11, 21]
    const ts = days.map((d) => Date.UTC(2026, 0, d, 12))
    expect(streakFromRuns(ts, Date.UTC(2026, 0, 21, 18), 'UTC')).toEqual({ current: 2, best: 4 })
  })

  it('ignores runs in the future relative to now', () => {
    const ts = [Date.UTC(2026, 0, 9, 12), Date.UTC(2026, 0, 12, 12)]
    expect(streakFromRuns(ts, Date.UTC(2026, 0, 9, 13), 'UTC')).toEqual({ current: 1, best: 1 })
  })
})
