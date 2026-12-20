import { createInitialTopicMasteryRecord } from '../factoring';
import { computeMasteryPercent, computeSpeedFactor } from '../mastery';
import { weightedPick, type Rng } from '../rng';
import type {
  CarryActiveStage,
  CarryDurationSeconds,
  CarryProblem,
  CarryRungId,
  CarryRungMeta,
  CarryScaffoldMode,
  CarryScope,
  CarrySetup,
  TopicMasteryRecord,
} from '../types';
import {
  ALL_CARRY_RUNG_IDS,
  CARRY_RUNGS,
  CARRY_RUNGS_BY_ID,
  MARQUEE_CARRY_SHOWCASE,
  generateRungCarryProblem,
  isCarryRungId,
} from './rungs';

export {
  ALL_CARRY_RUNG_IDS,
  CARRY_RUNGS,
  CARRY_RUNGS_BY_ID,
  MARQUEE_CARRY_SHOWCASE,
  generateRungCarryProblem,
  isCarryRungId,
};

export const DEFAULT_CARRY_SETUP: CarrySetup = {
  scope: { kind: 'rung', rungId: 'carry-clean-10' },
  scaffoldMode: 'auto',
  strategy: 'anchor-bump',
  timed: false,
  durationSeconds: 120,
};

export function isCarryDurationSeconds(
  value: unknown,
): value is CarryDurationSeconds {
  return value === 60 || value === 120 || value === 180 || value === 300;
}

export function createInitialCarryMasteryMap(): Record<
  CarryRungId,
  TopicMasteryRecord<CarryRungId>
> {
  const map = {} as Record<CarryRungId, TopicMasteryRecord<CarryRungId>>;
  for (const id of ALL_CARRY_RUNG_IDS) {
    map[id] = createInitialTopicMasteryRecord(id);
  }
  return map;
}

export function resolveCarryStage(
  scaffoldMode: CarryScaffoldMode,
  masteryPercent: number,
): CarryActiveStage {
  if (scaffoldMode !== 'auto') return scaffoldMode;
  if (masteryPercent < 35) return 'split';
  if (masteryPercent < 70) return 'ghost';
  return 'raw';
}

export function recordCarryAttempt(
  prev: TopicMasteryRecord<CarryRungId>,
  attempt: {
    stage: CarryActiveStage;
    hintsUsed: number;
    revealed: boolean;
    elapsedMs: number;
    targetMs: number;
    timestampIso: string;
  },
): TopicMasteryRecord<CarryRungId> {
  const clean = !attempt.revealed && attempt.hintsUsed === 0;
  const rawSpeedFactor = computeSpeedFactor(attempt.elapsedMs, attempt.targetMs);
  const stageCap =
    attempt.stage === 'split' ? 0.42 : attempt.stage === 'ghost' ? 0.76 : 1.0;
  const cappedFactor = Math.min(stageCap, rawSpeedFactor);

  const q = attempt.revealed
    ? 0
    : attempt.hintsUsed > 0
      ? 0.35 * cappedFactor
      : cappedFactor;

  const nextEwma = prev.ewma === null ? q : 0.75 * prev.ewma + 0.25 * q;
  const nextTotal = prev.totalAttempts + 1;
  const nextClean = clean ? prev.cleanAttempts + 1 : prev.cleanAttempts;

  let nextBestMs = prev.bestMs;
  let nextMeanCleanMs = prev.meanCleanMs;

  if (clean) {
    const safeElapsed = Math.max(1, Math.round(attempt.elapsedMs));
    nextBestMs = nextBestMs === null ? safeElapsed : Math.min(nextBestMs, safeElapsed);
    const prevCleanSum = (prev.meanCleanMs ?? 0) * prev.cleanAttempts;
    nextMeanCleanMs = Math.round((prevCleanSum + safeElapsed) / nextClean);
  }

  return {
    topicId: prev.topicId,
    totalAttempts: nextTotal,
    cleanAttempts: nextClean,
    ewma: nextEwma,
    bestMs: nextBestMs,
    meanCleanMs: nextMeanCleanMs,
    lastSeenAt: attempt.timestampIso,
  };
}

export function getCarryRungsForScope(
  scope: CarryScope,
): readonly CarryRungMeta[] {
  if (scope.kind === 'all') return CARRY_RUNGS;
  return [CARRY_RUNGS_BY_ID[scope.rungId]];
}

export function pickNextCarryRung(
  pool: readonly CarryRungMeta[],
  masteryMap: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>,
  sessionRecentIds: readonly CarryRungId[],
  rng: Rng,
): CarryRungMeta {
  if (pool.length === 0) {
    throw new Error('Cannot pick Carry rung from empty pool');
  }
  if (pool.length === 1) {
    return pool[0]!;
  }

  const prevId = sessionRecentIds[0];
  const recentWindow = sessionRecentIds.slice(0, 2);

  const weights = pool.map((rung) => {
    const record = masteryMap[rung.id] ?? createInitialTopicMasteryRecord(rung.id);
    const masteryPct = computeMasteryPercent(record);
    const base = Math.max(0.15, 1.15 - masteryPct / 100);

    let recencyMultiplier = 1.0;
    if (prevId === rung.id) {
      recencyMultiplier = 0;
    } else if (record.totalAttempts === 0) {
      recencyMultiplier = 1.35;
    } else if (recentWindow.includes(rung.id)) {
      recencyMultiplier = 0.5;
    }
    return base * recencyMultiplier;
  });

  return weightedPick(rng, pool, weights);
}

export function generateCarryProblem(
  scope: CarryScope,
  masteryMap: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>,
  sessionRecentIds: readonly CarryRungId[],
  rng: Rng,
  previousDisplay?: string | null,
): CarryProblem {
  const pool = getCarryRungsForScope(scope);
  const rung = pickNextCarryRung(pool, masteryMap, sessionRecentIds, rng);
  let problem = generateRungCarryProblem(rung.id, rng);
  for (let i = 0; i < 25 && previousDisplay && problem.display === previousDisplay; i++) {
    problem = generateRungCarryProblem(rung.id, rng);
  }
  return problem;
}
