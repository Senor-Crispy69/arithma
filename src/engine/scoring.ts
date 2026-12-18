import type {
  DailyActivityMap,
  Operation,
  OperationLatencyStat,
  PersonalBestRecord,
  SolvedAttempt,
  SprintConfig,
  SprintSummary,
} from './types';

const OP_SYMBOLS: Record<Operation, '+' | '−' | '×' | '÷'> = {
  add: '+',
  sub: '−',
  mul: '×',
  div: '÷',
};

const CANONICAL_SLOWEST_ORDER: readonly Operation[] = ['div', 'mul', 'sub', 'add'];

export function getConfigFingerprint(config: SprintConfig): string {
  const ops = [...new Set(config.operations)].sort();
  const parts = [`dur:${config.durationSeconds}`, `ops:${ops.join(',')}`];
  if (ops.includes('add') || ops.includes('sub')) {
    const r = config.addRange;
    parts.push(`add:${r.minA}-${r.maxA}x${r.minB}-${r.maxB}`);
  }
  if (ops.includes('mul') || ops.includes('div')) {
    const r = config.mulRange;
    parts.push(`mul:${r.minA}-${r.maxA}x${r.minB}-${r.maxB}`);
  }
  return parts.join('|');
}

export function formatSprintConfigLabel(config: SprintConfig): string {
  const orderedOps = (['add', 'sub', 'mul', 'div'] as const).filter((op) =>
    config.operations.includes(op),
  );
  const opsLabel = orderedOps.map((op) => OP_SYMBOLS[op]).join(' ');
  const presetName =
    config.presetId.charAt(0).toUpperCase() + config.presetId.slice(1);
  return `${config.durationSeconds}s • ${opsLabel} • ${presetName}`;
}

export function summarizeSprintRun(
  config: SprintConfig,
  attempts: readonly SolvedAttempt[],
  durationMs?: number,
): SprintSummary {
  const effectiveDurationMs =
    durationMs !== undefined ? durationMs : config.durationSeconds * 1000;
  const perOpStats: Record<Operation, OperationLatencyStat> = {
    add: { solved: 0, totalMs: 0, avgMs: null },
    sub: { solved: 0, totalMs: 0, avgMs: null },
    mul: { solved: 0, totalMs: 0, avgMs: null },
    div: { solved: 0, totalMs: 0, avgMs: null },
  };

  let totalAttemptMs = 0;
  let fastestMs: number | null = null;

  for (const attempt of attempts) {
    const safeMs = Math.max(0, attempt.elapsedMs);
    totalAttemptMs += safeMs;
    if (fastestMs === null || safeMs < fastestMs) {
      fastestMs = safeMs;
    }
    const stat = perOpStats[attempt.op];
    stat.solved += 1;
    stat.totalMs += safeMs;
  }

  for (const op of ['add', 'sub', 'mul', 'div'] as const) {
    const stat = perOpStats[op];
    stat.avgMs = stat.solved > 0 ? Math.round(stat.totalMs / stat.solved) : null;
  }

  let slowestOp: Operation | null = null;
  let slowestMean = -1;
  let slowestSolved = Infinity;

  for (const op of CANONICAL_SLOWEST_ORDER) {
    const stat = perOpStats[op];
    if (stat.solved < 1) continue;
    const mean = stat.totalMs / stat.solved;
    if (
      mean > slowestMean ||
      (mean === slowestMean && stat.solved < slowestSolved)
    ) {
      slowestMean = mean;
      slowestSolved = stat.solved;
      slowestOp = op;
    }
  }

  const solvedCount = attempts.length;
  const ppm =
    effectiveDurationMs > 0
      ? Number(((solvedCount / effectiveDurationMs) * 60_000).toFixed(1))
      : 0;
  const avgTimeMs =
    solvedCount > 0 ? Math.round(totalAttemptMs / solvedCount) : 0;

  return {
    solvedCount,
    durationMs: effectiveDurationMs,
    ppm,
    avgTimeMs,
    fastestMs,
    perOpStats,
    slowestOp,
  };
}

export function isNewPersonalBest(
  summary: Pick<SprintSummary, 'solvedCount' | 'avgTimeMs'>,
  existing?: Pick<PersonalBestRecord, 'solvedCount' | 'avgTimeMs'> | null,
): boolean {
  if (summary.solvedCount < 1) {
    return false;
  }
  if (!existing) {
    return true;
  }
  if (summary.solvedCount > existing.solvedCount) {
    return true;
  }
  return (
    summary.solvedCount === existing.solvedCount &&
    summary.avgTimeMs < existing.avgTimeMs
  );
}

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function stepCalendarDateKey(dateKey: string, deltaDays: number): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const year = Number.parseInt(yStr ?? '1970', 10);
  const month = Number.parseInt(mStr ?? '1', 10);
  const day = Number.parseInt(dStr ?? '1', 10);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStreaks(
  activity: DailyActivityMap,
  todayKey: string,
): { currentStreak: number; longestStreak: number } {
  const isActive = (key: string): boolean => (activity[key]?.problems ?? 0) >= 1;

  // Current streak: start at today if active, otherwise yesterday (grace period until today ends)
  let anchor = isActive(todayKey) ? todayKey : stepCalendarDateKey(todayKey, -1);
  let currentStreak = 0;
  while (isActive(anchor)) {
    currentStreak += 1;
    anchor = stepCalendarDateKey(anchor, -1);
  }

  // Longest streak across all recorded active days
  const activeKeys = Object.keys(activity)
    .filter((k) => isActive(k))
    .sort();
  let longestStreak = 0;
  let run = 0;
  let prevKey: string | null = null;

  for (const key of activeKeys) {
    if (prevKey !== null && stepCalendarDateKey(prevKey, 1) === key) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) {
      longestStreak = run;
    }
    prevKey = key;
  }

  return { currentStreak, longestStreak };
}
