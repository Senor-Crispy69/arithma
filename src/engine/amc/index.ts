import {
  createInitialTopicMasteryRecord,
  recordTopicAttempt,
} from '../factoring';
import { computeMasteryPercent } from '../mastery';
import { pick, weightedPick, type Rng } from '../rng';
import type {
  AmcDurationSeconds,
  AmcProblem,
  AmcScope,
  AmcSetup,
  AmcTopicId,
  AmcTopicMeta,
  ContestDifficulty,
  ContestDifficultyFilter,
  TopicMasteryRecord,
} from '../types';
import {
  ALL_AMC_TOPIC_IDS,
  AMC_TOPICS,
  AMC_TOPICS_BY_ID,
  MARQUEE_AMC_SHOWCASE,
  generateTopicAmcProblem,
  isAmcTopicId,
} from './topics';

export {
  ALL_AMC_TOPIC_IDS,
  AMC_TOPICS,
  AMC_TOPICS_BY_ID,
  MARQUEE_AMC_SHOWCASE,
  generateTopicAmcProblem,
  isAmcTopicId,
  recordTopicAttempt,
};

export const DEFAULT_AMC_SETUP: AmcSetup = {
  scope: { kind: 'all' },
  difficulty: 'mixed',
  timed: false,
  durationSeconds: 300,
};

export function isAmcDurationSeconds(value: unknown): value is AmcDurationSeconds {
  return value === 120 || value === 300 || value === 600;
}

export function createInitialAmcMasteryMap(): Record<
  AmcTopicId,
  TopicMasteryRecord<AmcTopicId>
> {
  const map = {} as Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>;
  for (const id of ALL_AMC_TOPIC_IDS) {
    map[id] = createInitialTopicMasteryRecord(id);
  }
  return map;
}

export function getAmcTopicsForScope(scope: AmcScope): readonly AmcTopicMeta[] {
  if (scope.kind === 'all') return AMC_TOPICS;
  return [AMC_TOPICS_BY_ID[scope.topicId]];
}

function resolveDifficulty(
  filter: ContestDifficultyFilter,
  rng: Rng,
): ContestDifficulty {
  if (filter !== 'mixed') return filter;
  return pick(rng, ['early', 'mid', 'late'] as const);
}

export function pickNextAmcTopic(
  pool: readonly AmcTopicMeta[],
  masteryMap: Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>,
  sessionRecentIds: readonly AmcTopicId[],
  rng: Rng,
): AmcTopicMeta {
  if (pool.length === 0) {
    throw new Error('Cannot pick AMC topic from empty pool');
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

export function generateAmcProblem(
  setup: Pick<AmcSetup, 'scope' | 'difficulty'>,
  masteryMap: Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>,
  sessionRecentTopicIds: readonly AmcTopicId[],
  rng: Rng,
  previousId?: string | null,
): AmcProblem {
  const pool = getAmcTopicsForScope(setup.scope);
  const topic = pickNextAmcTopic(pool, masteryMap, sessionRecentTopicIds, rng);
  const difficulty = resolveDifficulty(setup.difficulty, rng);

  let problem = generateTopicAmcProblem(topic.id, difficulty, rng);
  for (let i = 0; i < 25 && previousId && problem.id === previousId; i++) {
    const nextDiff = resolveDifficulty(setup.difficulty, rng);
    problem = generateTopicAmcProblem(topic.id, nextDiff, rng);
  }
  return problem;
}
