import { describe, expect, it } from 'vitest';
import { collectScores, leaderboard, SNAPSHOT_LIMIT, snapshotScores, type BoardFilter, type Score } from './community';
import type { SessionRecord } from './types';

const monday = new Date(2026, 11, 14, 12).getTime();
const sunday = new Date(2026, 11, 13, 23, 59).getTime();
const score: Score = {
  at: monday, mode: 'sprint', solved: 10, avgMs: 3000, untimed: false, preset: 'Standard', durationMs: 30000,
};
const filter: BoardFilter = { mode: 'sprint', duration: 'all', preset: '' };

describe('local standings', () => {
  it('counts each player’s best once and shares equal ranks', () => {
    const players = [
      { handle: 'a', scores: [score, { ...score, solved: 11 }] },
      { handle: 'b', scores: [score] },
      { handle: 'c', scores: [{ ...score, solved: 11 }] },
      { handle: 'd', scores: [] },
    ];
    const results = leaderboard(players, filter, 'All-time', monday);
    expect(results.map(r => [r.handle, r.rank])).toEqual([['a', 1], ['c', 1], ['b', 3]]);
  });

  it('applies local calendar boundaries and the selected week start', () => {
    const players = [{ handle: 'me', scores: [
      score,
      { ...score, at: sunday, solved: 11 },
      { ...score, at: sunday - 86400000, solved: 12 },
      { ...score, at: monday + 1, solved: 99 },
    ] }];
    expect(leaderboard(players, filter, 'Daily', monday)[0]?.best.solved).toBe(10);
    expect(leaderboard(players, filter, 'Weekly', monday, false)[0]?.best.solved).toBe(11);
    expect(leaderboard(players, filter, 'Weekly', monday, true)[0]?.best.solved).toBe(10);
    expect(leaderboard(players, filter, 'All-time', monday)[0]?.best.solved).toBe(12);
  });

  it('filters incomplete runs, distinguishes untimed runs and restores older PBs', () => {
    const run: SessionRecord = {
      id: '1', mode: 'practice', startedAt: new Date(monday).toISOString(),
      configLabel: 'Practice • Addition • Untimed', durationMs: 60_000, solvedCount: 3,
      avgMs: 2200, isPB: false,
    };
    const scores = collectScores([run, { ...run, incomplete: true }], [{
      fingerprint: 'abc', configLabel: '30s • + − × ÷ • Heavy', durationSeconds: 30,
      solvedCount: 5, ppm: 10, avgTimeMs: 5200, achievedAt: new Date(sunday).toISOString(),
    }]);
    expect(scores).toHaveLength(2);
    const players = [{ handle: 'me', scores }];
    expect(leaderboard(players, { ...filter, duration: 30, preset: 'Heavy' }, 'All-time', monday)).toHaveLength(1);
    expect(leaderboard(players, { ...filter, duration: 60 }, 'All-time', monday)).toHaveLength(0);
    expect(leaderboard(players, { mode: 'practice', duration: 0, preset: 'Addition' }, 'Daily', monday)).toHaveLength(1);
  });

  it('bounds shared scores and preserves recent runs and historical bests', () => {
    const scores = Array.from({ length: 100 }, (_, i) => ({ ...score, at: monday - i, preset: 'Custom ' + i, solved: i + 1 }));
    const snapshot = snapshotScores(scores, monday);
    expect(snapshot).toHaveLength(SNAPSHOT_LIMIT);
    expect(snapshot).toContain(scores[0]);
    expect(snapshot).toContain(scores[99]);
  });
});
