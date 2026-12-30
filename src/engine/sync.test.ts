import { describe, expect, it } from 'vitest';
import { createInitialAmcMasteryMap, DEFAULT_AMC_SETUP } from './amc';
import { createInitialCarryMasteryMap, DEFAULT_CARRY_SETUP } from './carry';
import { createInitialFactoringMasteryMap, DEFAULT_FACTORING_SETUP } from './factoring';
import { createInitialMasteryMap } from './mastery';
import { DEFAULT_STUDIO } from './settings';
import { DEFAULT_SPRINT_CONFIG } from './sprint';
import { isCloudLeaderboardEligible, mergeSyncState, type SyncableState } from './sync';
import type { SessionRecord } from './types';

function makeState(): SyncableState {
  return {
    meta: { schemaVersion: 1, createdAt: '2026-12-01T00:00:00.000Z', xp: 100 },
    prefs: {
      themeId: 'paper-slate',
      studio: DEFAULT_STUDIO,
      sound: 'off',
      reducedMotion: 'auto',
      keypad: 'auto',
      lastSprintConfig: DEFAULT_SPRINT_CONFIG,
      lastPracticeSetup: { scope: { kind: 'all' }, timed: false, durationSeconds: 60 },
      lastFactoringSetup: DEFAULT_FACTORING_SETUP,
      lastAmcSetup: DEFAULT_AMC_SETUP,
      lastCarrySetup: DEFAULT_CARRY_SETUP,
    },
    runs: [],
    pbs: {},
    opStats: {
      add: { solved: 0, totalMs: 0 },
      sub: { solved: 0, totalMs: 0 },
      mul: { solved: 0, totalMs: 0 },
      div: { solved: 0, totalMs: 0 },
    },
    mastery: createInitialMasteryMap(),
    factoringMastery: createInitialFactoringMasteryMap(),
    amcMastery: createInitialAmcMasteryMap(),
    carryMastery: createInitialCarryMasteryMap(),
    activity: {},
  };
}

describe('isCloudLeaderboardEligible', () => {
  const now = Date.parse('2026-12-30T17:00:00.000Z');
  const baseRun: SessionRecord = {
    id: 'run-1',
    mode: 'sprint',
    startedAt: '2026-12-30T16:50:00.000Z',
    durationMs: 30_000,
    configLabel: '30s • + − × ÷ • Standard',
    solvedCount: 15,
    avgMs: 2000,
    isPB: true,
  };

  it('accepts valid timed and untimed runs matching BOARD_DURATIONS', () => {
    expect(isCloudLeaderboardEligible(baseRun, now)).toBe(true);
    expect(
      isCloudLeaderboardEligible(
        {
          ...baseRun,
          mode: 'practice',
          durationMs: 42_500,
          configLabel: 'Practice • All • Untimed',
          solvedCount: 10,
          avgMs: 4250,
        },
        now,
      ),
    ).toBe(true);
  });

  it('rejects incomplete, zero-solve, spoofed speed, invalid duration, and future runs', () => {
    expect(isCloudLeaderboardEligible({ ...baseRun, incomplete: true }, now)).toBe(false);
    expect(isCloudLeaderboardEligible({ ...baseRun, solvedCount: 0 }, now)).toBe(false);
    // 500 solved in 30s = 1000 PPM (> 300) and avgMs 60 (< 150)
    expect(isCloudLeaderboardEligible({ ...baseRun, solvedCount: 500, avgMs: 60 }, now)).toBe(false);
    // Avg latency below human floor even with modest total solved count
    expect(isCloudLeaderboardEligible({ ...baseRun, avgMs: 149 }, now)).toBe(false);
    // Invalid duration for sprint (45s not in BOARD_DURATIONS.sprint)
    expect(isCloudLeaderboardEligible({ ...baseRun, durationMs: 45_000 }, now)).toBe(false);
    // Future timestamp past 5-minute skew window
    expect(
      isCloudLeaderboardEligible(
        { ...baseRun, startedAt: '2026-12-30T17:10:00.000Z' },
        now,
      ),
    ).toBe(false);
    // Pre-2020 timestamp
    expect(
      isCloudLeaderboardEligible(
        { ...baseRun, startedAt: '2019-12-31T23:59:59.000Z' },
        now,
      ),
    ).toBe(false);
  });
});

describe('mergeSyncState', () => {
  it('dedupes runs by id, prefers replay-bearing copies, merges PBs/activity/mastery, and picks newer prefs', () => {
    const local = makeState();
    local.runs = [
      {
        id: 'shared',
        mode: 'sprint',
        startedAt: '2026-12-30T10:00:00.000Z',
        durationMs: 30_000,
        configLabel: '30s • + − × ÷ • Standard',
        solvedCount: 10,
        avgMs: 3000,
        isPB: false,
        xp: 20,
      },
      {
        id: 'local-only',
        mode: 'sprint',
        startedAt: '2026-12-30T11:00:00.000Z',
        durationMs: 30_000,
        configLabel: '30s • + − × ÷ • Standard',
        solvedCount: 12,
        avgMs: 2500,
        isPB: true,
        xp: 30,
      },
    ];
    local.pbs = {
      fp1: {
        fingerprint: 'fp1',
        configLabel: '30s Standard',
        durationSeconds: 30,
        solvedCount: 10,
        ppm: 20,
        avgTimeMs: 3000,
        achievedAt: '2026-12-30T10:00:00.000Z',
      },
    };
    local.activity = { '2026-12-30': { problems: 22, sessions: 2 } };
    local.opStats.add = { solved: 10, totalMs: 12_000 };
    local.mastery['mul-by-11'] = {
      trickId: 'mul-by-11',
      totalAttempts: 4,
      cleanAttempts: 3,
      ewma: 0.7,
      bestMs: 1800,
      meanCleanMs: 2100,
      lastSeenAt: '2026-12-29T10:00:00.000Z',
    };

    const remoteRuns: SessionRecord[] = [
      {
        ...local.runs[0]!,
        replay: [{ dtMs: 100, problemId: 1, type: 'problem', display: '12 + 3' }],
      },
      {
        id: 'remote-only',
        mode: 'sprint',
        startedAt: '2026-12-30T12:00:00.000Z',
        durationMs: 30_000,
        configLabel: '30s • + − × ÷ • Standard',
        solvedCount: 14,
        avgMs: 2142,
        isPB: true,
        xp: 40,
      },
    ];

    const merged = mergeSyncState(local, {
      runs: remoteRuns,
      remoteUpdatedAt: '2026-12-30T12:30:00.000Z',
      localUpdatedAt: '2026-12-30T11:30:00.000Z',
      blob: {
        meta: { schemaVersion: 1, createdAt: '2026-11-15T00:00:00.000Z', xp: 250 },
        prefs: { ...local.prefs, themeId: 'obsidian-amber' },
        pbs: {
          fp1: {
            fingerprint: 'fp1',
            configLabel: '30s Standard',
            durationSeconds: 30,
            solvedCount: 14,
            ppm: 28,
            avgTimeMs: 2142,
            achievedAt: '2026-12-30T12:00:00.000Z',
          },
        },
        activity: {
          '2026-12-30': { problems: 30, sessions: 1 },
          '2026-12-29': { problems: 5, sessions: 1 },
        },
        opStats: {
          add: { solved: 15, totalMs: 18_000 },
          sub: { solved: 0, totalMs: 0 },
          mul: { solved: 0, totalMs: 0 },
          div: { solved: 0, totalMs: 0 },
        },
        mastery: {
          ...local.mastery,
          'mul-by-11': {
            trickId: 'mul-by-11',
            totalAttempts: 6,
            cleanAttempts: 2,
            ewma: 0.85,
            bestMs: 2200,
            meanCleanMs: 2400,
            lastSeenAt: '2026-12-30T12:00:00.000Z',
          },
        },
      },
    });

    expect(merged.runs.map((r) => r.id)).toEqual(['remote-only', 'local-only', 'shared']);
    expect(merged.runs.find((r) => r.id === 'shared')?.replay).toHaveLength(1);
    expect(merged.pbs.fp1?.ppm).toBe(28);
    expect(merged.activity['2026-12-30']).toEqual({ problems: 30, sessions: 2 });
    expect(merged.activity['2026-12-29']).toEqual({ problems: 5, sessions: 1 });
    expect(merged.opStats.add).toEqual({ solved: 15, totalMs: 18_000 });
    expect(merged.mastery['mul-by-11']).toMatchObject({
      totalAttempts: 6,
      cleanAttempts: 3,
      bestMs: 1800,
    });
    expect(merged.meta.createdAt).toBe('2026-11-15T00:00:00.000Z');
    expect(merged.meta.xp).toBe(250);
    expect(merged.prefs.themeId).toBe('obsidian-amber');
  });

  it('preserves local prefs when localUpdatedAt is newer than remoteUpdatedAt', () => {
    const local = makeState();
    local.prefs.themeId = 'iris-sky';
    const merged = mergeSyncState(local, {
      runs: [],
      remoteUpdatedAt: '2026-12-30T10:00:00.000Z',
      localUpdatedAt: '2026-12-30T11:00:00.000Z',
      blob: { prefs: { ...local.prefs, themeId: 'obsidian-amber' } },
    });
    expect(merged.prefs.themeId).toBe('iris-sky');
  });
});
