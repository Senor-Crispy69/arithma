import { AMC_TOPICS, DEFAULT_AMC_SETUP } from './amc';
import { CARRY_RUNGS, DEFAULT_CARRY_SETUP } from './carry';
import { DEFAULT_FACTORING_SETUP, FACTORING_TOPICS } from './factoring';
import { DEFAULT_SPRINT_CONFIG } from './sprint';
import { problemSeries } from './telemetry';
import { TRICK_FAMILIES, TRICKS_BY_FAMILY } from './tricks';
import type {
  AmcSetup, CarrySetup, FactoringSetup, OperandRangePair, Operation, PracticeSetup,
  SessionRecord, SprintConfig, TopicMasteryRecord, TrickMasteryRecord,
} from './types';

export type DrillTarget =
  | { mode: 'sprint'; config: SprintConfig }
  | { mode: 'practice'; setup: PracticeSetup }
  | { mode: 'factoring'; setup: FactoringSetup }
  | { mode: 'amc'; setup: AmcSetup }
  | { mode: 'carry'; setup: CarrySetup };

interface Evidence {
  runs: readonly SessionRecord[];
  opStats?: Record<Operation, { solved: number; totalMs: number }>;
  mastery?: Record<string, TrickMasteryRecord>;
  factoringMastery?: Record<string, TopicMasteryRecord>;
  amcMastery?: Record<string, TopicMasteryRecord>;
  carryMastery?: Record<string, TopicMasteryRecord>;
}

interface Counts {
  attempts: number;
  difficult: number;
  timed: number;
  totalMs: number;
}

export interface Weakness {
  category: 'Operation' | 'Pair' | 'Range' | 'Carry' | 'Trick family' | 'Factoring' | 'AMC';
  label: string;
  attempts: number;
  difficult: number;
  avgMs: number | null;
  target: DrillTarget;
}

const SYMBOL = { add: '+', sub: '−', mul: '×', div: '÷' };
const NAMES = { add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division' };
const empty = (): Counts => ({ attempts: 0, difficult: 0, timed: 0, totalMs: 0 });

function merge(sum: Counts, counts: Counts) {
  sum.attempts += counts.attempts;
  sum.difficult += counts.difficult;
  sum.timed += counts.timed;
  sum.totalMs += counts.totalMs;
  return sum;
}

// Legacy sessions lack per-key evidence. Hints and reveals are still captured in mastery.
function fromMastery(record?: TopicMasteryRecord | TrickMasteryRecord): Counts {
  if (!record) return empty();
  return {
    attempts: record.totalAttempts,
    difficult: Math.max(0, record.totalAttempts - record.cleanAttempts),
    timed: record.meanCleanMs === null ? 0 : record.cleanAttempts,
    totalMs: (record.meanCleanMs ?? 0) * record.cleanAttempts,
  };
}

function sprint(op: Operation, bounds?: OperandRangePair): DrillTarget {
  const config: SprintConfig = { ...DEFAULT_SPRINT_CONFIG, operations: [op], durationSeconds: 30 };
  if (bounds) {
    config.presetId = 'custom';
    if (op === 'add' || op === 'sub') config.addRange = bounds;
    else config.mulRange = bounds;
  }
  return { mode: 'sprint', config };
}

function digitRange(n: number) {
  const min = 10 ** (String(n).length - 1);
  return [min, 10 * min - 1] as const;
}

function highCarry(a: number, b: number): boolean {
  let carries = 0;
  let carry = 0;
  while (a || b) {
    carry = a % 10 + b % 10 + carry >= 10 ? 1 : 0;
    carries += carry;
    a = Math.floor(a / 10);
    b = Math.floor(b / 10);
  }
  return carries >= 2;
}

/** Rank within each category. Operations use mean solve time. Elsewhere we
 * prioritize the share requiring a correction, hint or reveal, then speed. */
export function findWeaknesses(state: Evidence): Weakness[] {
  const topics = new Map<string, Counts>();
  const operations = new Map<Operation, Counts>();
  const arithmetic = new Map<string, { category: 'Pair' | 'Range'; counts: Counts; target: DrillTarget }>();
  const chain = empty();
  const result: Weakness[] = [];

  for (const run of state.runs) {
    for (const { problem, latencyMs, missed, assisted } of problemSeries(run)) {
      const counts = {
        attempts: 1, difficult: Number(missed || assisted),
        timed: Number(latencyMs !== null), totalMs: latencyMs ?? 0,
      };
      const { topic, op, left, right } = problem;
      if (topic) topics.set(topic, merge(topics.get(topic) ?? empty(), counts));
      if (run.mode !== 'sprint' || !op) continue;
      operations.set(op, merge(operations.get(op) ?? empty(), counts));
      if (left === undefined || right === undefined) continue;

      // Inverse operations are generated from (subtrahend, difference) or
      // (divisor, quotient). Reverse that mapping for an exact drill.
      const inverse = op === 'sub' || op === 'div';
      const a = inverse ? right : Math.min(left, right);
      const b = op === 'sub' ? left - right : op === 'div' ? left / right : Math.max(left, right);
      if (![a, b].every(n => Number.isInteger(n) && n >= 1 && n <= 9999)) continue;
      if (op === 'add' && highCarry(a, b)) merge(chain, counts);

      const pair = [inverse ? left : a, SYMBOL[op], inverse ? right : b].join(' ');
      const [minA, maxA] = digitRange(a);
      const [minB, maxB] = digitRange(b);
      const range = inverse
        ? `${NAMES[op]} · ${minA}–${maxA} ${op === 'sub' ? 'subtracted' : 'divisor'}, ${minB}–${maxB} answer`
        : `${minA}–${maxA} ${SYMBOL[op]} ${minB}–${maxB}`;
      for (const [label, category, bounds] of [
        [pair, 'Pair', { minA: a, maxA: a, minB: b, maxB: b }],
        [range, 'Range', { minA, maxA, minB, maxB }],
      ] as const) {
        const entry = arithmetic.get(label) ?? { category, counts: empty(), target: sprint(op, bounds) };
        merge(entry.counts, counts);
        arithmetic.set(label, entry);
      }
    }
  }

  function add(category: Weakness['category'], label: string, counts: Counts, target: DrillTarget) {
    if (!counts.attempts) return;
    result.push({
      category, label, attempts: counts.attempts, difficult: counts.difficult,
      avgMs: counts.timed ? counts.totalMs / counts.timed : null, target,
    });
  }

  for (const op of ['div', 'mul', 'sub', 'add'] as const) {
    const lifetime = state.opStats?.[op];
    const counts = operations.get(op) ?? empty();
    if (!counts.attempts && lifetime?.solved) {
      counts.attempts = counts.timed = lifetime.solved;
      counts.totalMs = lifetime.totalMs;
    }
    add('Operation', `${SYMBOL[op]} ${NAMES[op]}`, counts, sprint(op));
  }
  for (const [label, { category, counts, target }] of arithmetic) add(category, label, counts, target);
  add('Carry', 'High-carry addition', chain, {
    mode: 'carry', setup: { ...DEFAULT_CARRY_SETUP, scope: { kind: 'rung', rungId: 'carry-double-chain' } },
  });

  for (const { id, title } of TRICK_FAMILIES) {
    const counts = TRICKS_BY_FAMILY[id].reduce(
      (sum, trick) => merge(sum, topics.get(trick.id) ?? fromMastery(state.mastery?.[trick.id])), empty(),
    );
    add('Trick family', title, counts, {
      mode: 'practice', setup: { scope: { kind: 'family', familyId: id }, timed: false, durationSeconds: 60 },
    });
  }
  for (const { id, title } of FACTORING_TOPICS) {
    add('Factoring', title, topics.get(id) ?? fromMastery(state.factoringMastery?.[id]), {
      mode: 'factoring', setup: { ...DEFAULT_FACTORING_SETUP, scope: { kind: 'topic', topicId: id } },
    });
  }
  for (const { id, title } of AMC_TOPICS) {
    add('AMC', title, topics.get(id) ?? fromMastery(state.amcMastery?.[id]), {
      mode: 'amc', setup: { ...DEFAULT_AMC_SETUP, scope: { kind: 'topic', topicId: id } },
    });
  }
  for (const { id, title } of CARRY_RUNGS) {
    add('Carry', title, topics.get(id) ?? fromMastery(state.carryMastery?.[id]), {
      mode: 'carry', setup: { ...DEFAULT_CARRY_SETUP, scope: { kind: 'rung', rungId: id } },
    });
  }

  const leaders = new Map<Weakness['category'], Weakness>();
  for (const entry of result) {
    const best = leaders.get(entry.category);
    const difficulty = best && entry.category !== 'Operation'
      ? entry.difficult / entry.attempts - best.difficult / best.attempts : 0;
    if (!best || difficulty > 0 || (difficulty === 0 && (entry.avgMs ?? 0) > (best.avgMs ?? 0))) {
      leaders.set(entry.category, entry);
    }
  }
  return Array.from(leaders.values());
}
