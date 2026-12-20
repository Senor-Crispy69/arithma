import { computeMasteryPercent, computeSpeedFactor } from '../mastery';
import { pick, weightedPick, type Rng } from '../rng';
import type {
  ContestDifficulty,
  ContestDifficultyFilter,
  FactoringDurationSeconds,
  FactoringProblem,
  FactoringScope,
  FactoringSetup,
  FactoringTopicId,
  FactoringTopicMeta,
  TopicMasteryRecord,
} from '../types';
import {
  ALL_FACTORING_TOPIC_IDS,
  FACTORING_TOPICS,
  FACTORING_TOPICS_BY_ID,
  MARQUEE_FACTORING_SHOWCASE,
  generateTopicFactoringProblem,
  isFactoringTopicId,
} from './topics';

export {
  ALL_FACTORING_TOPIC_IDS,
  FACTORING_TOPICS,
  FACTORING_TOPICS_BY_ID,
  MARQUEE_FACTORING_SHOWCASE,
  generateTopicFactoringProblem,
  isFactoringTopicId,
};

export const DEFAULT_FACTORING_SETUP: FactoringSetup = {
  scope: { kind: 'all' },
  difficulty: 'mixed',
  timed: false,
  durationSeconds: 120,
};

export function isFactoringDurationSeconds(
  value: unknown,
): value is FactoringDurationSeconds {
  return value === 60 || value === 120 || value === 180 || value === 300;
}

export function createInitialTopicMasteryRecord<Id extends string>(
  topicId: Id,
): TopicMasteryRecord<Id> {
  return {
    topicId,
    totalAttempts: 0,
    cleanAttempts: 0,
    ewma: null,
    bestMs: null,
    meanCleanMs: null,
    lastSeenAt: null,
  };
}

export function createInitialFactoringMasteryMap(): Record<
  FactoringTopicId,
  TopicMasteryRecord<FactoringTopicId>
> {
  const map = {} as Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>;
  for (const id of ALL_FACTORING_TOPIC_IDS) {
    map[id] = createInitialTopicMasteryRecord(id);
  }
  return map;
}

export function recordTopicAttempt<Id extends string>(
  prev: TopicMasteryRecord<Id>,
  attempt: {
    hintsUsed: number;
    revealed: boolean;
    elapsedMs: number;
    targetMs: number;
    timestampIso: string;
  },
): TopicMasteryRecord<Id> {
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
    topicId: prev.topicId,
    totalAttempts: nextTotal,
    cleanAttempts: nextClean,
    ewma: nextEwma,
    bestMs: nextBestMs,
    meanCleanMs: nextMeanCleanMs,
    lastSeenAt: attempt.timestampIso,
  };
}

export function getFactoringTopicsForScope(
  scope: FactoringScope,
): readonly FactoringTopicMeta[] {
  if (scope.kind === 'all') return FACTORING_TOPICS;
  return [FACTORING_TOPICS_BY_ID[scope.topicId]];
}

function resolveContestDifficulty(
  filter: ContestDifficultyFilter,
  rng: Rng,
): ContestDifficulty {
  if (filter !== 'mixed') return filter;
  return pick(rng, ['early', 'mid', 'late'] as const);
}

export function pickNextFactoringTopic(
  pool: readonly FactoringTopicMeta[],
  masteryMap: Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>,
  sessionRecentIds: readonly FactoringTopicId[],
  rng: Rng,
): FactoringTopicMeta {
  if (pool.length === 0) {
    throw new Error('Cannot pick Factoring topic from empty pool');
  }
  if (pool.length === 1) {
    return pool[0]!;
  }

  const prevId = sessionRecentIds[0];
  const recentWindow = sessionRecentIds.slice(0, 3);

  const weights = pool.map((topic) => {
    const record = masteryMap[topic.id] ?? createInitialTopicMasteryRecord(topic.id);
    const masteryPct = computeMasteryPercent(record);
    const base = Math.max(0.15, 1.15 - masteryPct / 100);

    let recencyMultiplier = 1.0;
    if (prevId === topic.id) {
      recencyMultiplier = 0;
    } else if (record.totalAttempts === 0) {
      recencyMultiplier = 1.35;
    } else if (recentWindow.includes(topic.id)) {
      recencyMultiplier = 0.5;
    }
    return base * recencyMultiplier;
  });

  return weightedPick(rng, pool, weights);
}

export function generateFactoringProblem(
  setup: Pick<FactoringSetup, 'scope' | 'difficulty'>,
  masteryMap: Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>,
  sessionRecentTopicIds: readonly FactoringTopicId[],
  rng: Rng,
  previousPrompt?: string | null,
): FactoringProblem {
  const pool = getFactoringTopicsForScope(setup.scope);
  const topic = pickNextFactoringTopic(pool, masteryMap, sessionRecentTopicIds, rng);
  const difficulty = resolveContestDifficulty(setup.difficulty, rng);

  let problem = generateTopicFactoringProblem(topic.id, difficulty, rng);
  for (let i = 0; i < 25 && previousPrompt && problem.promptDisplay === previousPrompt; i++) {
    const nextDiff = resolveContestDifficulty(setup.difficulty, rng);
    problem = generateTopicFactoringProblem(topic.id, nextDiff, rng);
  }
  return problem;
}
