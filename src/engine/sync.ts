import { BOARD_DURATIONS } from './community';
import { limitReplays } from './replay';
import { normalizeStudio, type StudioSettings } from './settings';
import type {
  AmcSetup,
  AmcTopicId,
  CarryRungId,
  CarrySetup,
  DailyActivityMap,
  FactoringSetup,
  FactoringTopicId,
  Operation,
  PersonalBestRecord,
  PracticeSetup,
  SessionRecord,
  SprintConfig,
  TopicMasteryRecord,
  TrickId,
  TrickMasteryRecord,
} from './types';
import { lifetimeXp } from './xp';

export const CLOUD_MAX_RUNS = 500;
export const CLOUD_MAX_ACTIVITY_DAYS = 400;
export const CLOUD_MIN_STARTED_AT_MS = Date.parse('2020-01-01T00:00:00Z');
export const CLOUD_FUTURE_SKEW_MS = 5 * 60_000;
export const CLOUD_MAX_PPM = 300;
export const CLOUD_MIN_AVG_MS = 150;

export interface SyncablePrefs {
  themeId: string;
  studio: StudioSettings;
  sound: 'off' | 'subtle' | 'on';
  reducedMotion: 'auto' | 'on' | 'off';
  keypad: 'auto' | 'always' | 'never';
  lastSprintConfig: SprintConfig;
  lastPracticeSetup: PracticeSetup;
  lastFactoringSetup: FactoringSetup;
  lastAmcSetup: AmcSetup;
  lastCarrySetup: CarrySetup;
}

export interface CloudSyncStateBlob<TPrefs extends SyncablePrefs = SyncablePrefs> {
  meta: { schemaVersion: 1; createdAt: string; xp?: number };
  prefs: TPrefs;
  pbs: Record<string, PersonalBestRecord>;
  opStats: Record<Operation, { solved: number; totalMs: number }>;
  mastery: Record<TrickId, TrickMasteryRecord>;
  factoringMastery: Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>;
  amcMastery: Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>;
  carryMastery: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>;
  activity: DailyActivityMap;
}

export interface SyncableState<TPrefs extends SyncablePrefs = SyncablePrefs>
  extends CloudSyncStateBlob<TPrefs> {
  runs: SessionRecord[];
}

export interface RemoteSyncPayload<TPrefs extends SyncablePrefs = SyncablePrefs> {
  blob?: Partial<CloudSyncStateBlob<TPrefs>> | null;
  runs: readonly SessionRecord[];
  remoteUpdatedAt?: string | null;
  localUpdatedAt?: string | null;
}

/**
 * Mirrors public.validate_run_bounds() in supabase/migrations/0001_arithma_init.sql
 * so ineligible edge-case runs sync privately without failing the trigger.
 */
export function isCloudLeaderboardEligible(
  run: SessionRecord,
  nowMs: number = Date.now(),
): boolean {
  if (run.incomplete || !Number.isFinite(run.solvedCount) || run.solvedCount <= 0) {
    return false;
  }
  const durationMs = Math.round(run.durationMs);
  if (!Number.isSafeInteger(durationMs) || durationMs < 1000 || durationMs > 3_600_000) {
    return false;
  }
  const untimed = run.configLabel.endsWith('Untimed');
  const durationSeconds = untimed ? 0 : Math.round(durationMs / 1000);
  if (!BOARD_DURATIONS[run.mode].includes(durationSeconds)) {
    return false;
  }
  if (!untimed && durationMs !== durationSeconds * 1000) {
    return false;
  }
  const solvedCount = Math.round(run.solvedCount);
  if (!Number.isSafeInteger(solvedCount) || solvedCount <= 0 || solvedCount > durationMs) {
    return false;
  }
  const avgMs = Math.round(run.avgMs);
  if (!Number.isSafeInteger(avgMs) || avgMs < CLOUD_MIN_AVG_MS || avgMs > 3_600_000) {
    return false;
  }
  const computedPpm = (solvedCount * 60_000) / durationMs;
  if (computedPpm > CLOUD_MAX_PPM) {
    return false;
  }
  const startedAtMs = Date.parse(run.startedAt);
  if (
    !Number.isFinite(startedAtMs) ||
    startedAtMs < CLOUD_MIN_STARTED_AT_MS ||
    startedAtMs > nowMs + CLOUD_FUTURE_SKEW_MS
  ) {
    return false;
  }
  return true;
}

function comparePbBetter(a: PersonalBestRecord, b: PersonalBestRecord): number {
  return b.ppm - a.ppm || b.solvedCount - a.solvedCount || a.avgTimeMs - b.avgTimeMs;
}

function parseTimestampMs(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  return Date.parse(value);
}

function mergeMasteryRecord<
  T extends {
    totalAttempts: number;
    cleanAttempts: number;
    ewma: number | null;
    bestMs: number | null;
    meanCleanMs: number | null;
    lastSeenAt: string | null;
  },
>(localRec: T | undefined, remoteRec: T | undefined): T | undefined {
  if (!localRec) return remoteRec;
  if (!remoteRec) return localRec;

  const localLast = parseTimestampMs(localRec.lastSeenAt);
  const remoteLast = parseTimestampMs(remoteRec.lastSeenAt);

  let primary = localRec;
  if (remoteRec.totalAttempts > localRec.totalAttempts) {
    primary = remoteRec;
  } else if (remoteRec.totalAttempts === localRec.totalAttempts) {
    const remoteNewer =
      Number.isFinite(remoteLast) && (!Number.isFinite(localLast) || remoteLast > localLast);
    if (remoteNewer) primary = remoteRec;
  }

  let bestMs: number | null = null;
  if (localRec.bestMs !== null && remoteRec.bestMs !== null) {
    bestMs = Math.min(localRec.bestMs, remoteRec.bestMs);
  } else {
    bestMs = localRec.bestMs ?? remoteRec.bestMs;
  }

  return {
    ...primary,
    totalAttempts: Math.max(localRec.totalAttempts, remoteRec.totalAttempts),
    cleanAttempts: Math.max(localRec.cleanAttempts, remoteRec.cleanAttempts),
    bestMs,
  } as T;
}

function mergeMasteryMap<
  K extends string,
  T extends {
    totalAttempts: number;
    cleanAttempts: number;
    ewma: number | null;
    bestMs: number | null;
    meanCleanMs: number | null;
    lastSeenAt: string | null;
  },
>(localMap: Record<K, T>, remoteMap: Partial<Record<K, T>> | undefined): Record<K, T> {
  if (!remoteMap) return { ...localMap };
  const merged = { ...localMap };
  for (const key of Object.keys(remoteMap) as K[]) {
    const next = mergeMasteryRecord<T>(localMap[key], remoteMap[key]);
    if (next) merged[key] = next;
  }
  return merged;
}

function mergeRuns(
  localRuns: readonly SessionRecord[],
  remoteRuns: readonly SessionRecord[],
): SessionRecord[] {
  const byId = new Map<string, SessionRecord>();
  for (const run of localRuns) {
    byId.set(run.id, run);
  }
  for (const remoteRun of remoteRuns) {
    const existing = byId.get(remoteRun.id);
    if (!existing) {
      byId.set(remoteRun.id, remoteRun);
    } else if (!existing.replay && remoteRun.replay) {
      byId.set(remoteRun.id, remoteRun);
    }
  }
  const sorted = [...byId.values()].sort(
    (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt),
  );
  return limitReplays(sorted.slice(0, CLOUD_MAX_RUNS));
}

function mergePbs(
  localPbs: Record<string, PersonalBestRecord>,
  remotePbs: Record<string, PersonalBestRecord> | undefined,
): Record<string, PersonalBestRecord> {
  if (!remotePbs) return { ...localPbs };
  const merged = { ...localPbs };
  for (const [fingerprint, remotePb] of Object.entries(remotePbs)) {
    const existing = merged[fingerprint];
    if (!existing || comparePbBetter(remotePb, existing) < 0) {
      merged[fingerprint] = remotePb;
    }
  }
  return merged;
}

function mergeActivity(
  localActivity: DailyActivityMap,
  remoteActivity: DailyActivityMap | undefined,
): DailyActivityMap {
  if (!remoteActivity) return { ...localActivity };
  const merged: DailyActivityMap = { ...localActivity };
  for (const [dateKey, entry] of Object.entries(remoteActivity)) {
    const existing = merged[dateKey];
    if (!existing) {
      merged[dateKey] = { ...entry };
    } else {
      merged[dateKey] = {
        problems: Math.max(existing.problems, entry.problems),
        sessions: Math.max(existing.sessions, entry.sessions),
      };
    }
  }
  const keys = Object.keys(merged).sort();
  if (keys.length <= CLOUD_MAX_ACTIVITY_DAYS) {
    return merged;
  }
  const keepKeys = keys.slice(keys.length - CLOUD_MAX_ACTIVITY_DAYS);
  const bounded: DailyActivityMap = {};
  for (const key of keepKeys) {
    const entry = merged[key];
    if (entry) bounded[key] = entry;
  }
  return bounded;
}

function mergeOpStats(
  localStats: Record<Operation, { solved: number; totalMs: number }>,
  remoteStats: Record<Operation, { solved: number; totalMs: number }> | undefined,
): Record<Operation, { solved: number; totalMs: number }> {
  if (!remoteStats) return { ...localStats };
  const next = { ...localStats };
  for (const op of ['add', 'sub', 'mul', 'div'] as const) {
    const loc = localStats[op];
    const rem = remoteStats[op];
    if (!rem) continue;
    if (
      rem.solved > loc.solved ||
      (rem.solved === loc.solved && rem.totalMs > loc.totalMs)
    ) {
      next[op] = { solved: rem.solved, totalMs: rem.totalMs };
    }
  }
  return next;
}

export function mergeSyncState<TPrefs extends SyncablePrefs>(
  local: SyncableState<TPrefs>,
  remote: RemoteSyncPayload<TPrefs>,
): SyncableState<TPrefs> {
  const blob = remote.blob ?? null;
  const runs = mergeRuns(local.runs, remote.runs);
  const pbs = mergePbs(local.pbs, blob?.pbs);
  const activity = mergeActivity(local.activity, blob?.activity);
  const opStats = mergeOpStats(local.opStats, blob?.opStats);

  const mastery = mergeMasteryMap(local.mastery, blob?.mastery);
  const factoringMastery = mergeMasteryMap(local.factoringMastery, blob?.factoringMastery);
  const amcMastery = mergeMasteryMap(local.amcMastery, blob?.amcMastery);
  const carryMastery = mergeMasteryMap(local.carryMastery, blob?.carryMastery);

  const localCreatedMs = parseTimestampMs(local.meta.createdAt);
  const remoteCreatedMs = parseTimestampMs(blob?.meta?.createdAt);
  const createdAt =
    Number.isFinite(remoteCreatedMs) &&
    (!Number.isFinite(localCreatedMs) || remoteCreatedMs < localCreatedMs)
      ? blob!.meta!.createdAt
      : local.meta.createdAt;

  const xp = Math.max(
    local.meta.xp ?? 0,
    blob?.meta?.xp ?? 0,
    lifetimeXp(runs),
  );

  const remoteUpdatedMs = parseTimestampMs(remote.remoteUpdatedAt);
  const localUpdatedMs = parseTimestampMs(remote.localUpdatedAt);
  const remoteHasData = Boolean(
    blob && (remote.runs.length > 0 || Object.keys(blob.pbs ?? {}).length > 0 || blob.prefs),
  );
  const useRemotePrefs =
    Boolean(blob?.prefs) &&
    ((Number.isFinite(remoteUpdatedMs) &&
      (!Number.isFinite(localUpdatedMs) || remoteUpdatedMs > localUpdatedMs)) ||
      (local.runs.length === 0 && remoteHasData && !Number.isFinite(localUpdatedMs)));

  const prefs: TPrefs = useRemotePrefs
    ? ({
        ...local.prefs,
        ...blob!.prefs,
        studio: normalizeStudio(blob!.prefs!.studio),
      } as TPrefs)
    : local.prefs;

  return {
    meta: {
      schemaVersion: 1,
      createdAt,
      xp,
    },
    prefs,
    runs,
    pbs,
    opStats,
    mastery,
    factoringMastery,
    amcMastery,
    carryMastery,
    activity,
  };
}
