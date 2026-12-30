import { describe, expect, it } from 'vitest';
import type { SessionRecord } from './types';
import { awardXp, levelProgress, lifetimeXp } from './xp';

const run: SessionRecord = {
  id: 'day-1',
  mode: 'sprint',
  configLabel: '30s • + − × ÷ • Standard',
  startedAt: '2026-12-17T08:00:00.000Z',
  durationMs: 30_000,
  solvedCount: 2,
  avgMs: 1500,
  isPB: true,
};

describe('XP progression', () => {
  it('awards base XP and one daily streak bonus without rewarding empty sessions', () => {
    expect(awardXp({ ...run, solvedCount: 0 }, 17, true)).toBe(0);
    expect(awardXp(run, 2, true)).toBe(14);
    expect(awardXp(run, 2, false)).toBe(10);
    expect(awardXp(run, 99, true)).toBe(24);
    expect(awardXp({ ...run, drill: true }, 0, false)).toBe(16);
  });

  it('rewards accurate keystrokes and consistent solves independently', () => {
    const measured: SessionRecord = {
      ...run,
      replay: [
        { type: 'problem', dtMs: 0, problemId: 1, display: '1 + 1' },
        { type: 'key', dtMs: 1000, problemId: 1, key: '2' },
        { type: 'solve', dtMs: 1000, problemId: 1, latencyMs: 1000 },
        { type: 'problem', dtMs: 1000, problemId: 2, display: '1 + 2' },
        { type: 'key', dtMs: 4000, problemId: 2, key: '3' },
        { type: 'solve', dtMs: 4000, problemId: 2, latencyMs: 3000 },
      ],
    };
    expect(awardXp(measured, 1, false)).toBe(16); // 100% accuracy + 50% consistency
    expect(awardXp({
      ...measured,
      replay: measured.replay?.map(event => ({ ...event, mistake: event.problemId === 2 })),
    }, 1, false)).toBe(14);
  });

  it('backfills missing awards without duplicating saved XP', () => {
    expect(lifetimeXp([run, { ...run, xp: 19 }])).toBe(29);
    expect(lifetimeXp([])).toBe(0);
  });

  it('crosses level boundaries exactly and bounds invalid totals', () => {
    expect(levelProgress(-1)).toEqual(levelProgress(0));
    expect(levelProgress(99)).toEqual({ level: 1, earned: 99, required: 100, remaining: 1, percent: 99 });
    expect(levelProgress(100)).toEqual({ level: 2, earned: 0, required: 200, remaining: 200, percent: 0 });
    expect(levelProgress(299).level).toBe(2);
    expect(levelProgress(300).level).toBe(3);
    expect(levelProgress(495000).level).toBe(100);
  });
});
