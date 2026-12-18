import { weightedPick, type Rng } from './rng';
import { ALL_TRICK_IDS } from './trickIds';
import { ALL_TRICKS, TRICKS_BY_FAMILY, TRICKS_BY_ID } from './tricks';
import type {
  Operation,
  PracticeScope,
  TrickDefinition,
  TrickFamilyId,
  TrickId,
  TrickMasteryRecord,
  TrickProblem,
} from './types';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createInitialMasteryRecord(trickId: TrickId): TrickMasteryRecord {
  return {
    trickId,
    totalAttempts: 0,
    cleanAttempts: 0,
    ewma: null,
    bestMs: null,
    meanCleanMs: null,
    lastSeenAt: null,
  };
}

export function createInitialMasteryMap(): Record<TrickId, TrickMasteryRecord> {
  const map = {} as Record<TrickId, TrickMasteryRecord>;
  for (const id of ALL_TRICK_IDS) {
    map[id] = createInitialMasteryRecord(id);
  }
  return map;
}

export function computeSpeedFactor(elapsedMs: number, targetMs: number): number {
  const safeTarget = Math.max(500, targetMs);
  const safeElapsed = Math.max(1, elapsedMs);
  const raw = 1 - 0.3 * (safeElapsed / safeTarget - 1);
  return clamp(raw, 0.45, 1.0);
}

export function recordTrickAttempt(
  prev: TrickMasteryRecord,
  attempt: {
    hintsUsed: number;
    revealed: boolean;
    elapsedMs: number;
    targetMs: number;
    timestampIso: string;
  },
): TrickMasteryRecord {
  const clean = !attempt.revealed && attempt.hintsUsed === 0;
  const speedFactor = computeSpeedFactor(attempt.elapsedMs, attempt.targetMs);
  const q = attempt.revealed
    ? 0
    : attempt.hintsUsed > 0
      ? 0.35 * speedFactor
      : speedFactor;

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
    trickId: prev.trickId,
    totalAttempts: nextTotal,
    cleanAttempts: nextClean,
    ewma: nextEwma,
    bestMs: nextBestMs,
    meanCleanMs: nextMeanCleanMs,
    lastSeenAt: attempt.timestampIso,
  };
}

export function computeMasteryPercent(
  record: Pick<TrickMasteryRecord, 'ewma' | 'cleanAttempts'>,
): number {
  if (record.ewma === null) return 0;
  const conf = Math.min(1, record.cleanAttempts / 8);
  return clamp(Math.round(100 * record.ewma * conf), 0, 100);
}

export function getTricksForScope(scope: PracticeScope): readonly TrickDefinition[] {
  if (scope.kind === 'all') return ALL_TRICKS;
  if (scope.kind === 'family') return TRICKS_BY_FAMILY[scope.familyId];
  return [TRICKS_BY_ID[scope.trickId]];
}

export function pickNextPracticeTrick(
  pool: readonly TrickDefinition[],
  masteryMap: Record<TrickId, TrickMasteryRecord>,
  sessionRecentIds: readonly TrickId[],
  rng: Rng,
): TrickDefinition {
  if (pool.length === 0) {
    throw new Error('Cannot pick trick from empty pool');
  }
  if (pool.length === 1) {
    return pool[0]!;
  }

  const prevTrickId = sessionRecentIds[0];
  const recentWindow = sessionRecentIds.slice(0, 3);

  const weights = pool.map((trick) => {
    const record = masteryMap[trick.id] ?? createInitialMasteryRecord(trick.id);
    const masteryPct = computeMasteryPercent(record);
    const base = Math.max(0.15, 1.15 - masteryPct / 100);

    let recencyMultiplier = 1.0;
    if (prevTrickId === trick.id) {
      recencyMultiplier = 0;
    } else if (record.totalAttempts === 0) {
      recencyMultiplier = 1.35;
    } else if (recentWindow.includes(trick.id)) {
      recencyMultiplier = 0.5;
    }

    return base * recencyMultiplier;
  });

  return weightedPick(rng, pool, weights);
}

export function generatePracticeProblem(
  scope: PracticeScope,
  masteryMap: Record<TrickId, TrickMasteryRecord>,
  sessionRecentIds: readonly TrickId[],
  rng: Rng,
  previousDisplay?: string | null,
): TrickProblem {
  const pool = getTricksForScope(scope);
  const trick = pickNextPracticeTrick(pool, masteryMap, sessionRecentIds, rng);
  let problem = trick.generate(rng);
  for (let i = 0; i < 25 && previousDisplay && problem.display === previousDisplay; i++) {
    problem = trick.generate(rng);
  }
  return problem;
}

export function mapSlowestOperationToPractice(op: Operation): {
  familyId: TrickFamilyId;
  showMulFamilySwitcher: boolean;
} {
  switch (op) {
    case 'add':
      return { familyId: 'addition', showMulFamilySwitcher: false };
    case 'sub':
      return { familyId: 'subtraction', showMulFamilySwitcher: false };
    case 'div':
      return { familyId: 'division', showMulFamilySwitcher: false };
    case 'mul':
      return { familyId: 'multiplication-patterns', showMulFamilySwitcher: true };
  }
}
