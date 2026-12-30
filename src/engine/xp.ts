import { runMetrics } from './telemetry';
import type { SessionRecord } from './types';

const BASE_XP = 5;

/** Daily bonuses are awarded once, on the first run with a solve. */
export function awardXp(run: SessionRecord, streak: number, firstToday: boolean): number {
  const solved = Math.floor(run.solvedCount);
  if (!Number.isSafeInteger(solved) || solved <= 0) return 0;
  const metrics = runMetrics(run);
  const accuracy = metrics.keys ? metrics.accuracy : 0;
  const consistency = metrics.samples >= 2 ? metrics.consistency : 0;
  const bonus = Math.round((accuracy + consistency) * solved / 50);
  const daily = firstToday ? 2 * Math.min(7, Math.max(0, Math.floor(streak))) : 0;
  return solved * (BASE_XP + (run.drill ? 3 : 0)) + bonus + daily;
}

/** Use only for migration. Old runs lack the data needed to infer bonuses. */
export function lifetimeXp(runs: readonly SessionRecord[]): number {
  return runs.reduce((sum, run) => sum + (run.xp ?? Math.floor(run.solvedCount) * BASE_XP), 0);
}

/** Level L costs 100 L XP, so entering it requires 50 L (L − 1) XP. */
export function levelProgress(totalXp: number) {
  const total = Number.isSafeInteger(totalXp) ? Math.max(0, totalXp) : 0;
  const level = Math.floor((1 + Math.sqrt(1 + total / 12.5)) / 2);
  const earned = total - 50 * level * (level - 1);
  const required = level * 100;
  return {
    level,
    earned,
    required,
    remaining: required - earned,
    percent: Math.floor(100 * earned / required),
  };
}
