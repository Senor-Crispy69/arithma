import { describe, expect, it } from 'vitest';
import {
  computeStreaks,
  getConfigFingerprint,
  isNewPersonalBest,
  stepCalendarDateKey,
  summarizeSprintRun,
  toLocalDateKey,
} from './scoring';
import { DEFAULT_SPRINT_CONFIG } from './sprint';
import type { DailyActivityMap, SprintConfig } from './types';

describe('scoring engine', () => {
  it('canonicalizes config fingerprints regardless of operation order and omits irrelevant ranges', () => {
    const a: SprintConfig = {
      ...DEFAULT_SPRINT_CONFIG,
      operations: ['mul', 'add'],
      addRange: { minA: 2, maxA: 50, minB: 2, maxB: 50 },
      mulRange: { minA: 2, maxA: 12, minB: 2, maxB: 50 },
    };
    const b: SprintConfig = {
      ...DEFAULT_SPRINT_CONFIG,
      operations: ['add', 'mul'],
      addRange: { minA: 2, maxA: 50, minB: 2, maxB: 50 },
      mulRange: { minA: 2, maxA: 12, minB: 2, maxB: 50 },
    };
    expect(getConfigFingerprint(a)).toBe(getConfigFingerprint(b));

    const addOnlyA: SprintConfig = {
      ...DEFAULT_SPRINT_CONFIG,
      operations: ['add'],
      mulRange: { minA: 2, maxA: 12, minB: 2, maxB: 100 },
    };
    const addOnlyB: SprintConfig = {
      ...DEFAULT_SPRINT_CONFIG,
      operations: ['add'],
      mulRange: { minA: 9, maxA: 99, minB: 9, maxB: 99 },
    };
    expect(getConfigFingerprint(addOnlyA)).toBe(getConfigFingerprint(addOnlyB));
    expect(getConfigFingerprint(addOnlyA)).not.toContain('|mul:');
  });

  it('summarizes sprint metrics and breaks slowestOp ties deterministically', () => {
    const summary = summarizeSprintRun(
      DEFAULT_SPRINT_CONFIG,
      [
        { op: 'add', elapsedMs: 1000 },
        { op: 'add', elapsedMs: 1000 },
        { op: 'mul', elapsedMs: 1000 },
        { op: 'div', elapsedMs: 1000 },
      ],
      60_000,
    );
    expect(summary.solvedCount).toBe(4);
    expect(summary.ppm).toBe(4);
    expect(summary.avgTimeMs).toBe(1000);
    expect(summary.fastestMs).toBe(1000);
    // mul and div both have mean 1000ms and solved=1 (fewer than add's 2); div > mul canonically
    expect(summary.slowestOp).toBe('div');

    const empty = summarizeSprintRun(DEFAULT_SPRINT_CONFIG, [], 30_000);
    expect(empty.slowestOp).toBeNull();
    expect(empty.fastestMs).toBeNull();
    expect(empty.avgTimeMs).toBe(0);
  });

  it('evaluates personal best rules cleanly', () => {
    expect(isNewPersonalBest({ solvedCount: 0, avgTimeMs: 0 }, null)).toBe(false);
    expect(isNewPersonalBest({ solvedCount: 10, avgTimeMs: 3000 }, null)).toBe(true);
    expect(
      isNewPersonalBest({ solvedCount: 11, avgTimeMs: 5000 }, { solvedCount: 10, avgTimeMs: 2000 }),
    ).toBe(true);
    expect(
      isNewPersonalBest({ solvedCount: 10, avgTimeMs: 1900 }, { solvedCount: 10, avgTimeMs: 2000 }),
    ).toBe(true);
    expect(
      isNewPersonalBest({ solvedCount: 10, avgTimeMs: 2000 }, { solvedCount: 10, avgTimeMs: 2000 }),
    ).toBe(false);
  });

  it('steps calendar dates across month, year, leap-year, and DST boundaries without drift', () => {
    expect(stepCalendarDateKey('2026-03-08', 1)).toBe('2026-03-09');
    expect(stepCalendarDateKey('2026-11-01', 1)).toBe('2026-11-02');
    expect(stepCalendarDateKey('2024-02-28', 1)).toBe('2024-02-29');
    expect(stepCalendarDateKey('2026-01-01', -1)).toBe('2025-12-31');
    expect(toLocalDateKey(new Date(2026, 2, 8, 23, 55))).toBe('2026-03-08');
  });

  it('computes current and longest streaks accurately including yesterday grace day', () => {
    const activity: DailyActivityMap = {
      '2026-03-01': { problems: 12, sessions: 1 },
      '2026-03-02': { problems: 15, sessions: 1 },
      '2026-03-03': { problems: 20, sessions: 1 },
      '2026-03-04': { problems: 5, sessions: 1 },
      // gap on 2026-03-05
      '2026-03-06': { problems: 10, sessions: 1 },
      '2026-03-07': { problems: 11, sessions: 1 },
      '2026-03-08': { problems: 9, sessions: 1 },
    };
    expect(computeStreaks(activity, '2026-03-08')).toEqual({
      currentStreak: 3,
      longestStreak: 4,
    });
    // Today (2026-03-09) has no activity yet, yesterday (2026-03-08) is active -> streak stays 3
    expect(computeStreaks(activity, '2026-03-09')).toEqual({
      currentStreak: 3,
      longestStreak: 4,
    });
    // By 2026-03-10 with no activity on 09 or 10 -> currentStreak resets to 0
    expect(computeStreaks(activity, '2026-03-10')).toEqual({
      currentStreak: 0,
      longestStreak: 4,
    });
  });
});
