import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  presetLabel,
  since,
  type Period,
  type Score,
} from '../engine/community';
import {
  isAmcTopicId,
  createInitialAmcMasteryMap,
} from '../engine/amc';
import {
  isCarryRungId,
  createInitialCarryMasteryMap,
} from '../engine/carry';
import { isValidTopicMasteryRecord } from '../engine/export';
import {
  isFactoringTopicId,
  createInitialFactoringMasteryMap,
} from '../engine/factoring';
import { createInitialMasteryMap } from '../engine/mastery';
import { isReplay, limitReplays, MAX_EVENTS, type ReplayEvent } from '../engine/replay';
import { normalizeStudio } from '../engine/settings';
import {
  isCloudLeaderboardEligible,
  mergeSyncState,
  type CloudSyncStateBlob,
} from '../engine/sync';
import { isRunMetrics, type RunMetrics } from '../engine/telemetry';
import { isTrickId } from '../engine/trickIds';
import type {
  AmcTopicId,
  CarryRungId,
  ContestDifficultyFilter,
  FactoringTopicId,
  Operation,
  PersonalBestRecord,
  PracticeScope,
  SessionMode,
  SessionRecord,
  TopicMasteryRecord,
  TrickId,
  TrickMasteryRecord,
} from '../engine/types';
import { clearCommunity, normalizeHandle, validHandle } from './community';
import {
  createDefaultState,
  validateActivityMap,
  validateMasteryRecord,
  validateMeta,
  validateOpStats,
  validatePersonalBestRecord,
  validatePrefs,
  validateSessionRecord,
  type PersistedState,
  type UserPrefs,
} from './storage';
import { useArithmaStore } from './store';
import {
  completeOAuthRedirect,
  isCloudConfigured,
  signInWithOAuthProvider,
  signOutCloud,
  supabase,
  type OAuthProvider,
} from './supabase';

export const SYNC_QUEUE_KEY = 'arithma.v1.syncQueue';
export const CLOUD_PROFILE_KEY = 'arithma.v1.cloudProfile';
export const LAST_SYNCED_USER_KEY = 'arithma.v1.lastSyncedUserId';
export const OFFLINE_LEADERBOARD_MESSAGE =
  "You're offline. Cloud scores will load when you reconnect.";
export const OFFLINE_ACTION_MESSAGE =
  "You're offline. Try again when you reconnect.";
export const MAX_REPLAY_EVENTS = MAX_EVENTS;
const QUEUE_STORAGE_ERROR = 'Could not save pending uploads. Export a backup, free up browser storage, then try Sync now.';

export type SyncStatus =
  | 'local'
  | 'synced'
  | 'syncing'
  | 'offline-local'
  | 'offline-queued'
  | 'error';

export type LeaderboardScope = 'local' | 'global' | 'friends';

export interface SyncQueueData {
  runs: SessionRecord[];
  stateDirty: boolean;
  localUpdatedAt: string | null;
}

export interface CloudProfile {
  id: string;
  handle: string | null;
  xp: number;
}

export interface CloudFriendship {
  id: string;
  peerId: string;
  peerHandle: string | null;
  status: 'pending' | 'accepted' | 'blocked';
  direction: 'incoming' | 'outgoing';
  createdAt: string;
}

export interface LeaderboardRow {
  rank: number;
  userId: string;
  handle: string;
  mode: SessionMode;
  startedAt: string;
  durationMs: number;
  untimed: boolean;
  durationSeconds: number;
  preset: string;
  solvedCount: number;
  avgMs: number;
  ppm: number;
}

export interface FriendActivityRow {
  userId: string;
  handle: string;
  mode: SessionMode;
  startedAt: string;
  durationMs: number;
  untimed: boolean;
  durationSeconds: number;
  preset: string;
  solvedCount: number;
  avgMs: number;
  ppm: number;
}

export interface LeaderboardQuery {
  mode: SessionMode;
  duration: number | 'all';
  preset: string;
  period: Period;
  weekStartsMonday: boolean;
  scope: 'global' | 'friends';
}

export interface CloudRunRow {
  user_id: string;
  id: string;
  mode: SessionMode;
  started_at: string;
  duration_ms: number;
  untimed: boolean;
  duration_seconds: number;
  preset: string;
  config_label: string;
  fingerprint: string | null;
  solved_count: number;
  avg_ms: number;
  xp: number;
  is_pb: boolean;
  drill: boolean;
  incomplete: boolean;
  hints_used: number;
  reveals: number;
  slowest_op: Operation | null;
  per_op_avg_ms: Partial<Record<Operation, number>> | null;
  scope: PracticeScope | null;
  contest_difficulty: ContestDifficultyFilter | null;
  contest_target_label: string | null;
  metrics: RunMetrics | null;
  replay_truncated: boolean;
}

interface CloudReplayRow {
  run_id: string;
  events: unknown;
  truncated: boolean;
}

interface CloudSyncStateRow {
  user_id: string;
  schema_version: number;
  meta: unknown;
  prefs: unknown;
  pbs: unknown;
  op_stats: unknown;
  mastery: unknown;
  factoring_mastery: unknown;
  amc_mastery: unknown;
  carry_mastery: unknown;
  activity: unknown;
  updated_at: string;
}

interface CloudFriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'blocked';
  created_at: string;
}

interface RpcLeaderboardRow {
  rank: number | string;
  user_id: string;
  handle: string;
  mode: SessionMode;
  started_at: string;
  duration_ms: number;
  untimed: boolean;
  duration_seconds: number;
  preset: string;
  solved_count: number;
  avg_ms: number;
  ppm: number | string;
}

interface RpcActivityRow {
  user_id: string;
  handle: string;
  mode: SessionMode;
  started_at: string;
  duration_ms: number;
  untimed: boolean;
  duration_seconds: number;
  preset: string;
  solved_count: number;
  avg_ms: number;
  ppm: number | string;
}

// eslint-disable-next-line react-refresh/only-export-components
export const EMPTY_SYNC_QUEUE: SyncQueueData = {
  runs: [],
  stateDirty: false,
  localUpdatedAt: null,
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// eslint-disable-next-line react-refresh/only-export-components
export function readSyncQueue(): SyncQueueData {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    if (!raw) return { runs: [], stateDirty: false, localUpdatedAt: null };
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed)) return { runs: [], stateDirty: false, localUpdatedAt: null };
    const runs = Array.isArray(parsed.runs) ? parsed.runs.filter(validateSessionRecord).slice(0, 500) : [];
    const stateDirty = Boolean(parsed.stateDirty);
    const localUpdatedAt =
      typeof parsed.localUpdatedAt === 'string' ? parsed.localUpdatedAt : null;
    return { runs, stateDirty, localUpdatedAt };
  } catch {
    return { runs: [], stateDirty: false, localUpdatedAt: null };
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function saveSyncQueue(queue: SyncQueueData): boolean {
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function isNetworkError(err: unknown): boolean {
  const message =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? err.message
        : isObject(err) && typeof err.message === 'string'
          ? err.message
          : '';
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('the internet connection appears to be offline')
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function resolveFailureSyncStatus(
  err: unknown,
  browserOnline: boolean,
  pendingRunsCount: number,
): SyncStatus {
  if (!browserOnline || isNetworkError(err)) {
    return pendingRunsCount > 0 ? 'offline-queued' : 'offline-local';
  }
  return 'error';
}

// eslint-disable-next-line react-refresh/only-export-components
export function readCachedProfile(userId: string): CloudProfile | null {
  try {
    const raw = localStorage.getItem(CLOUD_PROFILE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed)) return null;
    if (parsed.id !== userId) return null;
    const handle =
      parsed.handle === null || parsed.handle === undefined
        ? null
        : validHandle(parsed.handle)
          ? parsed.handle
          : null;
    if (parsed.handle !== null && parsed.handle !== undefined && handle === null) {
      return null;
    }
    const xp =
      typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) && parsed.xp >= 0
        ? Math.round(parsed.xp)
        : 0;
    return { id: userId, handle, xp };
  } catch {
    return null;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function saveCachedProfile(profile: CloudProfile): void {
  try {
    localStorage.setItem(CLOUD_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage failures
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function clearCachedProfile(): void {
  try {
    localStorage.removeItem(CLOUD_PROFILE_KEY);
  } catch {
    // Ignore storage failures
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function readLastSyncedUserId(): string | null {
  try {
    const value = localStorage.getItem(LAST_SYNCED_USER_KEY);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function saveLastSyncedUserId(userId: string): void {
  try {
    localStorage.setItem(LAST_SYNCED_USER_KEY, userId);
  } catch {
    // Ignore storage failures
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function clearLastSyncedUserId(): void {
  try {
    localStorage.removeItem(LAST_SYNCED_USER_KEY);
  } catch {
    // Ignore storage failures
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function clearSyncQueue(): void {
  try {
    localStorage.removeItem(SYNC_QUEUE_KEY);
  } catch {
    // Ignore storage failures
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function enqueueRunInQueue(
  queue: SyncQueueData,
  run: SessionRecord,
  nowIso: string = new Date().toISOString(),
): SyncQueueData {
  const deduped = [run, ...queue.runs.filter((item) => item.id !== run.id)].slice(0, 500);
  return {
    runs: limitReplays(deduped),
    stateDirty: true,
    localUpdatedAt: nowIso,
  };
}

/**
 * Friend requests may only update the `status` column (enforced by DB 0002 grants).
 */
// eslint-disable-next-line react-refresh/only-export-components
export function friendStatusUpdatePayload(
  status: 'accepted' | 'blocked',
): { status: 'accepted' | 'blocked' } {
  return { status };
}

// eslint-disable-next-line react-refresh/only-export-components
export function toCloudRunRow(
  userId: string,
  run: SessionRecord,
  nowMs: number = Date.now(),
): CloudRunRow {
  const untimed = run.configLabel.endsWith('Untimed');
  const clampedDurationMs = Math.max(0, Math.min(3_600_000, Math.round(run.durationMs)));
  const durationSeconds = untimed
    ? 0
    : Math.max(0, Math.min(3600, Math.round(clampedDurationMs / 1000)));
  const eligible = isCloudLeaderboardEligible(run, nowMs);
  const rawPreset = presetLabel(run.mode, run.configLabel, run.fingerprint).trim();
  const preset = (rawPreset || run.mode).slice(0, 160);
  const configLabel = (run.configLabel.trim() || preset).slice(0, 240);

  return {
    user_id: userId,
    id: run.id.slice(0, 128),
    mode: run.mode,
    started_at: run.startedAt,
    duration_ms: clampedDurationMs,
    untimed,
    duration_seconds: durationSeconds,
    preset,
    config_label: configLabel,
    fingerprint: run.fingerprint ?? null,
    solved_count: Math.max(0, Math.min(20_000, Math.round(run.solvedCount))),
    avg_ms: Math.max(0, Math.min(3_600_000, Math.round(run.avgMs))),
    xp: Math.max(0, Math.min(100_000, Math.round(run.xp ?? 0))),
    is_pb: Boolean(run.isPB),
    drill: Boolean(run.drill),
    incomplete: eligible ? Boolean(run.incomplete) : true,
    hints_used: Math.max(0, Math.round(run.hintsUsed ?? 0)),
    reveals: Math.max(0, Math.round(run.reveals ?? 0)),
    slowest_op: run.slowestOp ?? null,
    per_op_avg_ms: run.perOpAvgMs ?? null,
    scope: run.scope ?? null,
    contest_difficulty: run.contestDifficulty ?? null,
    contest_target_label: run.contestTargetLabel ?? null,
    metrics: run.metrics ?? null,
    replay_truncated: Boolean(run.replayTruncated),
  };
}

// eslint-disable-next-line react-refresh/only-export-components
export function fromCloudRunRow(
  row: CloudRunRow,
  replay?: ReplayEvent[],
  replayTruncated?: boolean,
): SessionRecord {
  const rec: SessionRecord = {
    id: row.id,
    mode: row.mode,
    startedAt: row.started_at,
    durationMs: row.duration_ms,
    configLabel: row.config_label,
    solvedCount: row.solved_count,
    avgMs: row.avg_ms,
    isPB: row.is_pb,
    xp: row.xp,
    drill: row.drill || undefined,
    incomplete: row.incomplete || undefined,
    hintsUsed: row.hints_used || undefined,
    reveals: row.reveals || undefined,
    slowestOp: row.slowest_op ?? undefined,
    perOpAvgMs: row.per_op_avg_ms ?? undefined,
    fingerprint: row.fingerprint ?? undefined,
    scope: row.scope ?? undefined,
    contestDifficulty: row.contest_difficulty ?? undefined,
    contestTargetLabel: row.contest_target_label ?? undefined,
    metrics: isRunMetrics(row.metrics) ? row.metrics : undefined,
    replayTruncated: replayTruncated ?? (row.replay_truncated || undefined),
  };
  if (replay && replay.length > 0) {
    rec.replay = replay;
  }
  return rec;
}

function parseRemoteBlob(row: CloudSyncStateRow | null): Partial<CloudSyncStateBlob<UserPrefs>> | null {
  if (!row) return null;
  const blob: Partial<CloudSyncStateBlob<UserPrefs>> = {};
  if (validateMeta(row.meta)) {
    blob.meta = row.meta;
  }
  if (validatePrefs(row.prefs)) {
    const rawPrefs = row.prefs;
    blob.prefs = {
      ...rawPrefs,
      studio: normalizeStudio(rawPrefs.studio),
      lastFactoringSetup: rawPrefs.lastFactoringSetup,
      lastAmcSetup: rawPrefs.lastAmcSetup,
      lastCarrySetup: rawPrefs.lastCarrySetup,
    } as UserPrefs;
  }
  if (
    isObject(row.pbs) &&
    Object.values(row.pbs).every(validatePersonalBestRecord)
  ) {
    blob.pbs = row.pbs as Record<string, PersonalBestRecord>;
  }
  if (validateOpStats(row.op_stats)) {
    blob.opStats = row.op_stats;
  }
  if (
    isObject(row.mastery) &&
    Object.entries(row.mastery).every(([k, v]) => isTrickId(k) && validateMasteryRecord(v))
  ) {
    blob.mastery = {
      ...createInitialMasteryMap(),
      ...(row.mastery as Record<TrickId, TrickMasteryRecord>),
    };
  }
  if (
    isObject(row.factoring_mastery) &&
    Object.entries(row.factoring_mastery).every(
      ([k, v]) => isFactoringTopicId(k) && isValidTopicMasteryRecord(v, isFactoringTopicId),
    )
  ) {
    blob.factoringMastery = {
      ...createInitialFactoringMasteryMap(),
      ...(row.factoring_mastery as Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>),
    };
  }
  if (
    isObject(row.amc_mastery) &&
    Object.entries(row.amc_mastery).every(
      ([k, v]) => isAmcTopicId(k) && isValidTopicMasteryRecord(v, isAmcTopicId),
    )
  ) {
    blob.amcMastery = {
      ...createInitialAmcMasteryMap(),
      ...(row.amc_mastery as Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>),
    };
  }
  if (
    isObject(row.carry_mastery) &&
    Object.entries(row.carry_mastery).every(
      ([k, v]) => isCarryRungId(k) && isValidTopicMasteryRecord(v, isCarryRungId),
    )
  ) {
    blob.carryMastery = {
      ...createInitialCarryMasteryMap(),
      ...(row.carry_mastery as Record<CarryRungId, TopicMasteryRecord<CarryRungId>>),
    };
  }
  if (validateActivityMap(row.activity)) {
    blob.activity = row.activity;
  }
  return blob;
}

function buildStateUpsertPayload(userId: string, state: PersistedState) {
  return {
    user_id: userId,
    schema_version: 1,
    meta: state.meta,
    prefs: state.prefs,
    pbs: state.pbs,
    op_stats: state.opStats,
    mastery: state.mastery,
    factoring_mastery: state.factoringMastery,
    amc_mastery: state.amcMastery,
    carry_mastery: state.carryMastery,
    activity: state.activity,
  };
}

function mapSupabaseError(err: { code?: string; message?: string }, fallback: string): string {
  if (err.code === '23505') return fallback;
  return err.message || fallback;
}

async function uploadRunsWithFallback(
  userId: string,
  runs: readonly SessionRecord[],
): Promise<{ ok: boolean; uploadedIds: Set<string>; error: string | null }> {
  if (!supabase || runs.length === 0) {
    return { ok: true, uploadedIds: new Set(), error: null };
  }
  const uploadedIds = new Set<string>();
  let lastError: string | null = null;
  const nowMs = Date.now();
  const chunkSize = 50;

  for (let i = 0; i < runs.length; i += chunkSize) {
    const chunk = runs.slice(i, i + chunkSize);
    const rows = chunk.map((run) => toCloudRunRow(userId, run, nowMs));
    try {
      const { error } = await supabase.from('runs').upsert(rows, { onConflict: 'user_id,id' });
      if (!error) {
        for (const run of chunk) uploadedIds.add(run.id);
        continue;
      }
      if (isNetworkError(error)) {
        lastError = error.message;
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Failed to fetch';
      break;
    }
    // Fall back to individual upserts so one rejected run never blocks valid runs.
    for (let j = 0; j < chunk.length; j += 1) {
      const run = chunk[j]!;
      const row = rows[j]!;
      try {
        const single = await supabase.from('runs').upsert(row, { onConflict: 'user_id,id' });
        if (single.error) {
          lastError = single.error.message;
          if (isNetworkError(single.error)) break;
        } else {
          uploadedIds.add(run.id);
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Failed to fetch';
        break;
      }
    }
    if (lastError && isNetworkError(lastError)) break;
  }

  // A run is acknowledged only when both the summary and its private replay
  // have been stored. Retrying the parent upsert is idempotent.
  const pending = runs.filter(run => uploadedIds.has(run.id) && run.replay?.length);
  for (const run of pending) uploadedIds.delete(run.id);
  for (let i = 0; i < pending.length; i += 10) {
    if (lastError && isNetworkError(lastError)) break;
    const batch = pending.slice(i, i + 10);
    const rows = batch.map(run => ({
      user_id: userId,
      run_id: run.id.slice(0, 128),
      events: run.replay!.slice(0, MAX_REPLAY_EVENTS),
      truncated: Boolean(run.replayTruncated || run.replay!.length > MAX_REPLAY_EVENTS),
    }));
    try {
      const { error } = await supabase
        .from('run_replays')
        .upsert(rows, { onConflict: 'user_id,run_id' });
      if (error) lastError = error.message;
      else for (const run of batch) uploadedIds.add(run.id);
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Failed to fetch';
      break;
    }
  }

  return { ok: lastError === null, uploadedIds, error: lastError };
}

export interface CloudSyncContextValue {
  isConfigured: boolean;
  online: boolean;
  authLoading: boolean;
  authError: string | null;
  session: Session | null;
  user: User | null;
  profile: CloudProfile | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  queuedCount: number;
  friendships: CloudFriendship[];
  signIn: (provider: OAuthProvider) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  claimHandle: (rawHandle: string) => Promise<{ error: string | null; handle?: string }>;
  refreshFriendships: () => Promise<void>;
  sendFriendRequest: (rawHandle: string) => Promise<{ error: string | null }>;
  acceptFriendRequest: (friendshipId: string) => Promise<{ error: string | null }>;
  blockFriendship: (friendshipId: string) => Promise<{ error: string | null }>;
  removeFriendship: (friendshipId: string) => Promise<{ error: string | null }>;
  fetchLeaderboard: (query: LeaderboardQuery) => Promise<{ rows: LeaderboardRow[]; error: string | null }>;
  fetchFriendActivity: (limit?: number) => Promise<{ rows: FriendActivityRow[]; error: string | null }>;
  fetchPeerBestScores: (peerUserId: string) => Promise<{ scores: Score[]; error: string | null }>;
}

const noopResult = async () => ({ error: 'Cloud sync is unavailable in this build.' });
// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_CLOUD_SYNC: CloudSyncContextValue = {
  isConfigured: false,
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  authLoading: false,
  authError: null,
  session: null,
  user: null,
  profile: null,
  syncStatus: 'local',
  syncError: null,
  lastSyncedAt: null,
  queuedCount: 0,
  friendships: [],
  signIn: noopResult,
  signOut: async () => {},
  syncNow: async () => {},
  claimHandle: noopResult,
  refreshFriendships: async () => {},
  sendFriendRequest: noopResult,
  acceptFriendRequest: noopResult,
  blockFriendship: noopResult,
  removeFriendship: noopResult,
  fetchLeaderboard: async () => ({ rows: [], error: null }),
  fetchFriendActivity: async () => ({ rows: [], error: null }),
  fetchPeerBestScores: async () => ({ scores: [], error: null }),
};

// eslint-disable-next-line react-refresh/only-export-components
export const CloudSyncContext = createContext<CloudSyncContextValue>(DEFAULT_CLOUD_SYNC);

export function CloudSyncProvider({ children }: { children: ReactNode }) {
  const { state, restoreBackup } = useArithmaStore();
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [authLoading, setAuthLoading] = useState(isCloudConfigured);
  const [authError, setAuthError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CloudProfile | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline-local' : 'local',
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [queuedCount, setQueuedCount] = useState(() => readSyncQueue().runs.length);
  const [friendships, setFriendships] = useState<CloudFriendship[]>([]);

  const stateRef = useRef(state);
  stateRef.current = state;
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = session?.user.id ?? null;
  const onlineRef = useRef(online);
  const mountedRef = useRef(false);
  const isApplyingRemoteRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const revision = useRef(0);
  const friendshipsInFlightRef = useRef(false);
  const pulledUserIdRef = useRef<string | null>(null);
  const seenRunIdsRef = useRef<Set<string>>(new Set(state.runs.map((r) => r.id)));
  const prevStateRef = useRef(state);
  const flushTimerRef = useRef<number | null>(null);

  const refreshFriendshipsFor = useCallback(async (uid: string) => {
    if (!supabase || friendshipsInFlightRef.current) return;
    if (!onlineRef.current) return;
    friendshipsInFlightRef.current = true;
    try {
      const { data, error } = await supabase
        .from('friendships')
        .select('id, requester_id, addressee_id, status, created_at')
        .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`)
        .order('created_at', { ascending: false });
      if (error || !data) return;

      const rows = data as CloudFriendshipRow[];
      const peerIds = [
        ...new Set(rows.map((row) => (row.requester_id === uid ? row.addressee_id : row.requester_id))),
      ];
      const handleMap = new Map<string, string | null>();
      if (peerIds.length > 0) {
        const profilesRes = await supabase
          .from('profiles')
          .select('id, handle')
          .in('id', peerIds);
        if (profilesRes.data) {
          for (const p of profilesRes.data as { id: string; handle: string | null }[]) {
            handleMap.set(p.id, p.handle);
          }
        }
      }

      setFriendships(
        rows.map((row) => {
          const outgoing = row.requester_id === uid;
          const peerId = outgoing ? row.addressee_id : row.requester_id;
          return {
            id: row.id,
            peerId,
            peerHandle: handleMap.get(peerId) ?? null,
            status: row.status,
            direction: outgoing ? 'outgoing' : 'incoming',
            createdAt: row.created_at,
          };
        }),
      );
    } catch {
      // Silently ignore transient network failures on background refresh.
    } finally {
      friendshipsInFlightRef.current = false;
    }
  }, []);

  const refreshFriendships = useCallback(async () => {
    const uid = userIdRef.current;
    if (!uid) return;
    await refreshFriendshipsFor(uid);
  }, [refreshFriendshipsFor]);

  const flushQueue = useCallback(async (uid: string) => {
    if (!supabase || syncInFlightRef.current || userIdRef.current !== uid) return;
    if (!onlineRef.current) {
      const pending = readSyncQueue().runs.length;
      setQueuedCount(pending);
      setSyncStatus(pending > 0 ? 'offline-queued' : 'offline-local');
      return;
    }

    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);

    try {
      const before = revision.current;
      const queue = readSyncQueue();
      const uploadRes = await uploadRunsWithFallback(uid, queue.runs);
      if (userIdRef.current !== uid) return;
      let stateError: string | null = null;

      if (queue.stateDirty && !(uploadRes.error && isNetworkError(uploadRes.error))) {
        const latest = stateRef.current;
        const stateRes = await supabase
          .from('user_sync_state')
          .upsert(buildStateUpsertPayload(uid, latest), { onConflict: 'user_id' });
        if (stateRes.error) {
          stateError = stateRes.error.message;
        }
        if (!(stateRes.error && isNetworkError(stateRes.error))) {
          const nextXp = Math.max(0, Math.round(latest.meta.xp ?? 0));
          const xpRes = await supabase
            .from('profiles')
            .update({ xp: nextXp })
            .eq('id', uid);
          if (xpRes.error && !stateError) {
            stateError = xpRes.error.message;
          } else if (!xpRes.error) {
            setProfile((prev) => {
              const updated = prev ? { ...prev, xp: nextXp } : readCachedProfile(uid);
              if (updated) {
                const next = { ...updated, xp: nextXp };
                saveCachedProfile(next);
                return next;
              }
              return prev;
            });
          }
        }
      }

      if (userIdRef.current !== uid) return;
      const latestQueue = readSyncQueue();
      const remainingRuns = latestQueue.runs.filter((r) => !uploadRes.uploadedIds.has(r.id));
      const err = uploadRes.error ?? stateError;
      const keepDirty = before !== revision.current || Boolean(stateError) || Boolean(err && isNetworkError(err) && queue.stateDirty);
      const nextQueue: SyncQueueData = {
        runs: remainingRuns,
        stateDirty: keepDirty,
        localUpdatedAt: remainingRuns.length > 0 || keepDirty ? latestQueue.localUpdatedAt : null,
      };
      if (!saveSyncQueue(nextQueue)) throw new Error(QUEUE_STORAGE_ERROR);
      setQueuedCount(remainingRuns.length);

      if (err) {
        const nextStatus = resolveFailureSyncStatus(err, onlineRef.current, remainingRuns.length);
        setSyncError(nextStatus === 'error' ? err : null);
        setSyncStatus(nextStatus);
      } else {
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      }
    } catch (err) {
      const pending = readSyncQueue().runs.length;
      setQueuedCount(pending);
      const nextStatus = resolveFailureSyncStatus(err, onlineRef.current, pending);
      setSyncError(
        nextStatus === 'error'
          ? err instanceof Error
            ? err.message
            : 'Unable to sync right now.'
          : null,
      );
      setSyncStatus(nextStatus);
    } finally {
      syncInFlightRef.current = false;
    }
  }, []);

  const pullAndMerge = useCallback(async (uid: string) => {
    if (!supabase || syncInFlightRef.current || userIdRef.current !== uid) return;
    if (!onlineRef.current) {
      const pending = readSyncQueue().runs.length;
      setQueuedCount(pending);
      setSyncStatus(pending > 0 ? 'offline-queued' : 'offline-local');
      return;
    }

    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);
    let pulledSuccessfully = false;

    try {
      const [profileRes, stateRes, runsRes, replaysRes] = await Promise.all([
        supabase.from('profiles').select('id, handle, xp').eq('id', uid).maybeSingle(),
        supabase.from('user_sync_state').select('*').eq('user_id', uid).maybeSingle(),
        supabase
          .from('runs')
          .select('*')
          .eq('user_id', uid)
          .order('started_at', { ascending: false })
          .limit(500),
        supabase
          .from('run_replays')
          .select('run_id, events, truncated')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(500),
      ]);

      if (userIdRef.current !== uid) return;
      const firstError =
        profileRes.error?.message ||
        stateRes.error?.message ||
        runsRes.error?.message ||
        replaysRes.error?.message ||
        null;

      if (firstError) {
        const pending = readSyncQueue().runs.length;
        setQueuedCount(pending);
        const nextStatus = resolveFailureSyncStatus(firstError, onlineRef.current, pending);
        setSyncError(nextStatus === 'error' ? firstError : null);
        setSyncStatus(nextStatus);
        return;
      }
      pulledSuccessfully = true;

      const prevSyncedUserId = readLastSyncedUserId();
      const switchingAccounts = Boolean(prevSyncedUserId && prevSyncedUserId !== uid);

      if (switchingAccounts) {
        clearCommunity();
        clearSyncQueue();
      }

      const loadedProfile: CloudProfile = profileRes.data
        ? {
            id: profileRes.data.id as string,
            handle: (profileRes.data.handle as string | null) ?? null,
            xp: Number(profileRes.data.xp ?? 0),
          }
        : { id: uid, handle: null, xp: 0 };

      // Local handles stay on the device. Publishing scores requires an explicit cloud handle.
      const replayMap = new Map<string, { events: ReplayEvent[]; truncated: boolean }>();
      for (const item of (replaysRes.data ?? []) as CloudReplayRow[]) {
        if (isReplay(item.events)) {
          replayMap.set(item.run_id, {
            events: item.events,
            truncated: Boolean(item.truncated),
          });
        }
      }

      const remoteRuns = ((runsRes.data ?? []) as CloudRunRow[]).map((row) => {
        const rep = replayMap.get(row.id);
        return fromCloudRunRow(row, rep?.events, rep?.truncated);
      });

      const remoteRow = (stateRes.data as CloudSyncStateRow | null) ?? null;
      const before = revision.current;
      const queue = switchingAccounts ? EMPTY_SYNC_QUEUE : readSyncQueue();
      const localSnapshot = switchingAccounts ? createDefaultState() : stateRef.current;

      const merged = mergeSyncState(localSnapshot, {
        blob: parseRemoteBlob(remoteRow),
        runs: remoteRuns,
        remoteUpdatedAt: remoteRow?.updated_at ?? null,
        localUpdatedAt: queue.localUpdatedAt,
      });

      isApplyingRemoteRef.current = true;
      seenRunIdsRef.current = new Set(merged.runs.map((r) => r.id));
      prevStateRef.current = merged;
      restoreBackup(merged);
      queueMicrotask(() => {
        isApplyingRemoteRef.current = false;
      });

      // Keep unsent local runs retryable even if the first sync is interrupted.
      const remoteRunIds = new Set(remoteRuns.map(r => r.id));
      const queuedIds = new Set(queue.runs.map(r => r.id));
      const runsToUpload = limitReplays([
        ...merged.runs.filter(r => !remoteRunIds.has(r.id) && !queuedIds.has(r.id)),
        ...queue.runs,
      ].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).slice(0, 500));
      saveLastSyncedUserId(uid);
      if (!saveSyncQueue({ ...queue, runs: runsToUpload, stateDirty: true })) {
        pulledSuccessfully = false;
        throw new Error(QUEUE_STORAGE_ERROR);
      }
      const uploadRes = await uploadRunsWithFallback(uid, runsToUpload);
      if (userIdRef.current !== uid) return;

      const upsertState = await supabase
        .from('user_sync_state')
        .upsert(buildStateUpsertPayload(uid, merged), { onConflict: 'user_id' });

      const nextXp = Math.max(0, Math.round(merged.meta.xp ?? 0));
      const xpRes = await supabase
        .from('profiles')
        .update({ xp: nextXp })
        .eq('id', uid);

      if (userIdRef.current !== uid) return;
      loadedProfile.xp = nextXp;
      saveCachedProfile(loadedProfile);
      setProfile(loadedProfile);

      const latestQueue = readSyncQueue();
      const remainingRuns = latestQueue.runs.filter((r) => !uploadRes.uploadedIds.has(r.id));
      const pushErr = uploadRes.error ?? upsertState.error?.message ?? xpRes.error?.message ?? null;
      const keepDirty = before !== revision.current || Boolean(upsertState.error || xpRes.error);
      if (!saveSyncQueue({
        runs: remainingRuns,
        stateDirty: keepDirty,
        localUpdatedAt: remainingRuns.length > 0 || keepDirty ? latestQueue.localUpdatedAt : null,
      })) throw new Error(QUEUE_STORAGE_ERROR);
      setQueuedCount(remainingRuns.length);

      await refreshFriendshipsFor(uid);

      if (pushErr) {
        const nextStatus = resolveFailureSyncStatus(pushErr, onlineRef.current, remainingRuns.length);
        setSyncError(nextStatus === 'error' ? pushErr : null);
        setSyncStatus(nextStatus);
      } else {
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      }
    } catch (err) {
      const pending = readSyncQueue().runs.length;
      setQueuedCount(pending);
      const nextStatus = resolveFailureSyncStatus(err, onlineRef.current, pending);
      if (nextStatus === 'error') {
        setSyncError(err instanceof Error ? err.message : 'Unable to sync with cloud.');
      } else {
        setSyncError(null);
      }
      setSyncStatus(nextStatus);
    } finally {
      if (pulledSuccessfully && userIdRef.current === uid) {
        pulledUserIdRef.current = uid;
      }
      syncInFlightRef.current = false;
    }
  }, [restoreBackup, refreshFriendshipsFor]);

  const syncNow = useCallback(async () => {
    const uid = userIdRef.current;
    if (!uid || !supabase) return;
    if (pulledUserIdRef.current !== uid) {
      await pullAndMerge(uid);
    } else {
      await flushQueue(uid);
      await refreshFriendshipsFor(uid);
    }
  }, [pullAndMerge, flushQueue, refreshFriendshipsFor]);

  // Auth lifecycle & PKCE callback exchange
  useEffect(() => {
    if (!supabase) {
      void completeOAuthRedirect();
      setAuthLoading(false);
      return;
    }
    let active = true;
    (async () => {
      const redirect = await completeOAuthRedirect();
      if (active && redirect.error) setAuthError(redirect.error);
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error) setAuthError(error.message);
      const nextSession = data.session ?? null;
      setSession(nextSession);
      if (nextSession?.user.id) {
        const cached = readCachedProfile(nextSession.user.id);
        if (cached) {
          setProfile((prev) => (prev?.id === nextSession.user.id ? prev : cached));
        }
      }
      setAuthLoading(false);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        pulledUserIdRef.current = null;
        clearCachedProfile();
        setProfile(null);
        setFriendships([]);
        setSyncError(null);
        setSyncStatus(onlineRef.current ? 'local' : 'offline-local');
      } else {
        const cached = readCachedProfile(nextSession.user.id);
        if (cached) {
          setProfile((prev) => (prev?.id === nextSession.user.id ? prev : cached));
        }
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Pull & merge whenever a signed-in session becomes active
  useEffect(() => {
    const uid = session?.user.id;
    if (!uid || !supabase) return;
    if (pulledUserIdRef.current === uid) return;
    if (!online) {
      const pending = readSyncQueue().runs.length;
      setQueuedCount(pending);
      setSyncStatus(pending > 0 ? 'offline-queued' : 'offline-local');
      return;
    }
    void pullAndMerge(uid);
  }, [session?.user.id, online, pullAndMerge]);

  // Online / offline and focus recovery listeners
  useEffect(() => {
    function retryIfNeeded() {
      const uid = userIdRef.current;
      if (!uid || !supabase || !onlineRef.current) return;
      const queue = readSyncQueue();
      if (pulledUserIdRef.current !== uid) {
        void pullAndMerge(uid);
      } else if (queue.runs.length > 0 || queue.stateDirty) {
        void flushQueue(uid);
      }
    }
    function handleOnline() {
      onlineRef.current = true;
      setOnline(true);
      const uid = userIdRef.current;
      if (uid && supabase) {
        void (pulledUserIdRef.current !== uid ? pullAndMerge(uid) : flushQueue(uid));
      } else {
        setSyncStatus('local');
      }
    }
    function handleOffline() {
      onlineRef.current = false;
      setOnline(false);
      const pending = readSyncQueue().runs.length;
      setQueuedCount(pending);
      setSyncStatus(pending > 0 ? 'offline-queued' : 'offline-local');
    }
    function handleVisibility() {
      if (document.visibilityState === 'visible') retryIfNeeded();
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', retryIfNeeded);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', retryIfNeeded);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [pullAndMerge, flushQueue]);

  // Enqueue local mutations while signed in (ignore mount, remote restore, and empty resets)
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      prevStateRef.current = state;
      return;
    }
    const prev = prevStateRef.current;
    prevStateRef.current = state;

    if (isApplyingRemoteRef.current) return;
    const uid = session?.user.id;
    if (!uid || !supabase) return;

    // Guard against accidentally overwriting cloud state after a local-only data reset.
    if (prev.runs.length > 0 && state.runs.length === 0 && prev.meta.createdAt !== state.meta.createdAt) {
      seenRunIdsRef.current = new Set();
      setQueuedCount(0);
      return;
    }

    const newRuns = state.runs.filter((run) => !seenRunIdsRef.current.has(run.id));
    for (const run of newRuns) {
      seenRunIdsRef.current.add(run.id);
    }

    const stateChanged =
      prev.prefs !== state.prefs ||
      prev.pbs !== state.pbs ||
      prev.opStats !== state.opStats ||
      prev.mastery !== state.mastery ||
      prev.factoringMastery !== state.factoringMastery ||
      prev.amcMastery !== state.amcMastery ||
      prev.carryMastery !== state.carryMastery ||
      prev.activity !== state.activity ||
      prev.meta !== state.meta;

    if (newRuns.length === 0 && !stateChanged) return;

    let queue = readSyncQueue();
    const nowIso = new Date().toISOString();
    for (const run of newRuns) {
      queue = enqueueRunInQueue(queue, run, nowIso);
    }
    if (stateChanged) {
      queue = { ...queue, stateDirty: true, localUpdatedAt: nowIso };
    }
    revision.current++;
    if (!saveSyncQueue(queue)) {
      pulledUserIdRef.current = null;
      setSyncError(QUEUE_STORAGE_ERROR);
      setSyncStatus('error');
      return;
    }
    setQueuedCount(queue.runs.length);

    if (!onlineRef.current) {
      setSyncStatus(queue.runs.length > 0 ? 'offline-queued' : 'offline-local');
      return;
    }

    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
    }
    function uploadWhenReady() {
      if (userIdRef.current !== uid || !uid) return;
      if (syncInFlightRef.current) {
        flushTimerRef.current = window.setTimeout(uploadWhenReady, 500);
        return;
      }
      flushTimerRef.current = null;
      if (pulledUserIdRef.current === uid) void flushQueue(uid);
      else void pullAndMerge(uid);
    }
    flushTimerRef.current = window.setTimeout(uploadWhenReady, newRuns.length > 0 ? 150 : 1500);

    return () => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
      }
    };
  }, [state, session?.user.id, flushQueue, pullAndMerge]);

  const signIn = useCallback(async (provider: OAuthProvider) => {
    setAuthError(null);
    const res = await signInWithOAuthProvider(provider);
    if (res.error) setAuthError(res.error);
    return res;
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await signOutCloud();
    clearSyncQueue();
    clearCachedProfile();
    setQueuedCount(0);
    setSession(null);
    setProfile(null);
    setFriendships([]);
    setSyncError(null);
    setLastSyncedAt(null);
    pulledUserIdRef.current = null;
    setSyncStatus(onlineRef.current ? 'local' : 'offline-local');
  }, []);

  const claimHandle = useCallback(
    async (rawHandle: string): Promise<{ error: string | null; handle?: string }> => {
      const uid = userIdRef.current;
      if (!supabase || !uid) return { error: 'Sign in to claim a cloud handle.' };
      const handle = normalizeHandle(rawHandle);
      if (!validHandle(handle)) {
        return { error: 'Use 2–20 letters, digits or underscores.' };
      }
      try {
        const { error } = await supabase
          .from('profiles')
          .update({ handle })
          .eq('id', uid);
        if (error) {
          if (isNetworkError(error)) return { error: OFFLINE_ACTION_MESSAGE };
          return {
            error: mapSupabaseError(error, 'That @handle is already taken. Choose another.'),
          };
        }
      } catch (err) {
        return {
          error: isNetworkError(err)
            ? OFFLINE_ACTION_MESSAGE
            : err instanceof Error
              ? err.message
              : 'Unable to save handle.',
        };
      }
      setProfile((prev) => {
        const next: CloudProfile = {
          id: uid,
          handle,
          xp: prev?.xp ?? Math.max(0, Math.round(stateRef.current.meta.xp ?? 0)),
        };
        saveCachedProfile(next);
        return next;
      });
      return { error: null, handle };
    },
    [],
  );

  const sendFriendRequest = useCallback(
    async (rawHandle: string): Promise<{ error: string | null }> => {
      const uid = userIdRef.current;
      if (!supabase || !uid) return { error: 'Sign in to send friend requests.' };
      const handle = normalizeHandle(rawHandle);
      if (!validHandle(handle)) {
        return { error: 'Use a handle with 2–20 letters, digits or underscores.' };
      }
      try {
        const { data: target, error: lookupError } = await supabase
          .from('profiles')
          .select('id, handle')
          .eq('handle', handle)
          .maybeSingle();
        if (lookupError) {
          return { error: isNetworkError(lookupError) ? OFFLINE_ACTION_MESSAGE : lookupError.message };
        }
        if (!target) return { error: `No player found with handle @${handle}.` };
        if (target.id === uid) return { error: 'That’s your own handle. Enter a friend’s instead.' };

        const { error } = await supabase.from('friendships').insert({
          requester_id: uid,
          addressee_id: target.id as string,
          status: 'pending',
        });
        if (error) {
          if (isNetworkError(error)) return { error: OFFLINE_ACTION_MESSAGE };
          return {
            error: mapSupabaseError(error, 'Friend request already exists or you are already friends.'),
          };
        }
      } catch (err) {
        return {
          error: isNetworkError(err)
            ? OFFLINE_ACTION_MESSAGE
            : err instanceof Error
              ? err.message
              : 'Unable to send friend request.',
        };
      }
      await refreshFriendshipsFor(uid);
      return { error: null };
    },
    [refreshFriendshipsFor],
  );

  const acceptFriendRequest = useCallback(
    async (friendshipId: string): Promise<{ error: string | null }> => {
      const uid = userIdRef.current;
      if (!supabase || !uid) return { error: 'Sign in to accept friend requests.' };
      try {
        const { error } = await supabase
          .from('friendships')
          .update(friendStatusUpdatePayload('accepted'))
          .eq('id', friendshipId);
        if (error) {
          return { error: isNetworkError(error) ? OFFLINE_ACTION_MESSAGE : error.message };
        }
      } catch (err) {
        return {
          error: isNetworkError(err)
            ? OFFLINE_ACTION_MESSAGE
            : err instanceof Error
              ? err.message
              : 'Unable to accept friend request.',
        };
      }
      await refreshFriendshipsFor(uid);
      return { error: null };
    },
    [refreshFriendshipsFor],
  );

  const blockFriendship = useCallback(
    async (friendshipId: string): Promise<{ error: string | null }> => {
      const uid = userIdRef.current;
      if (!supabase || !uid) return { error: 'Sign in to block players.' };
      try {
        const { error } = await supabase
          .from('friendships')
          .update(friendStatusUpdatePayload('blocked'))
          .eq('id', friendshipId);
        if (error) {
          return { error: isNetworkError(error) ? OFFLINE_ACTION_MESSAGE : error.message };
        }
      } catch (err) {
        return {
          error: isNetworkError(err)
            ? OFFLINE_ACTION_MESSAGE
            : err instanceof Error
              ? err.message
              : 'Unable to block player.',
        };
      }
      await refreshFriendshipsFor(uid);
      return { error: null };
    },
    [refreshFriendshipsFor],
  );

  const removeFriendship = useCallback(
    async (friendshipId: string): Promise<{ error: string | null }> => {
      const uid = userIdRef.current;
      if (!supabase || !uid) return { error: 'Sign in to remove friends.' };
      try {
        const { error } = await supabase
          .from('friendships')
          .delete()
          .eq('id', friendshipId);
        if (error) {
          return { error: isNetworkError(error) ? OFFLINE_ACTION_MESSAGE : error.message };
        }
      } catch (err) {
        return {
          error: isNetworkError(err)
            ? OFFLINE_ACTION_MESSAGE
            : err instanceof Error
              ? err.message
              : 'Unable to remove friend.',
        };
      }
      await refreshFriendshipsFor(uid);
      return { error: null };
    },
    [refreshFriendshipsFor],
  );

  const fetchLeaderboard = useCallback(
    async (
      query: LeaderboardQuery,
    ): Promise<{ rows: LeaderboardRow[]; error: string | null }> => {
      if (!supabase) return { rows: [], error: null };
      if (query.scope === 'friends' && !userIdRef.current) {
        return { rows: [], error: null };
      }
      if (!onlineRef.current || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return { rows: [], error: OFFLINE_LEADERBOARD_MESSAGE };
      }
      const pSince =
        query.period === 'All-time'
          ? null
          : new Date(since(query.period, Date.now(), query.weekStartsMonday)).toISOString();

      try {
        const { data, error } = await supabase.rpc('get_leaderboard', {
          p_mode: query.mode,
          p_duration: query.duration === 'all' ? null : query.duration,
          p_preset: query.preset || null,
          p_since: pSince,
          p_scope: query.scope,
          p_limit: 100,
        });

        if (error) {
          return {
            rows: [],
            error: isNetworkError(error) ? OFFLINE_LEADERBOARD_MESSAGE : error.message,
          };
        }
        const rows = ((data ?? []) as RpcLeaderboardRow[]).map((row) => ({
          rank: Number(row.rank),
          userId: row.user_id,
          handle: row.handle,
          mode: row.mode,
          startedAt: row.started_at,
          durationMs: row.duration_ms,
          untimed: row.untimed,
          durationSeconds: row.duration_seconds,
          preset: row.preset,
          solvedCount: row.solved_count,
          avgMs: row.avg_ms,
          ppm: Number(row.ppm),
        }));
        return { rows, error: null };
      } catch (err) {
        return {
          rows: [],
          error: isNetworkError(err)
            ? OFFLINE_LEADERBOARD_MESSAGE
            : err instanceof Error
              ? err.message
              : 'Unable to load leaderboard.',
        };
      }
    },
    [],
  );

  const fetchFriendActivity = useCallback(
    async (limit = 20): Promise<{ rows: FriendActivityRow[]; error: string | null }> => {
      if (!supabase || !userIdRef.current) return { rows: [], error: null };
      const { data, error } = await supabase.rpc('get_friend_activity', {
        p_limit: limit,
      });
      if (error) return { rows: [], error: error.message };
      const rows = ((data ?? []) as RpcActivityRow[]).map((row) => ({
        userId: row.user_id,
        handle: row.handle,
        mode: row.mode,
        startedAt: row.started_at,
        durationMs: row.duration_ms,
        untimed: row.untimed,
        durationSeconds: row.duration_seconds,
        preset: row.preset,
        solvedCount: row.solved_count,
        avgMs: row.avg_ms,
        ppm: Number(row.ppm),
      }));
      return { rows, error: null };
    },
    [],
  );

  const fetchPeerBestScores = useCallback(
    async (peerUserId: string): Promise<{ scores: Score[]; error: string | null }> => {
      if (!supabase || !onlineRef.current) return { scores: [], error: null };
      // A personal best can be older than the most recent page of runs.
      const best = new Map<string, Score>();
      const pageSize = 500;
      for (let start = 0; ; start += pageSize) {
        const { data, error } = await supabase
          .from('runs')
          .select('mode, started_at, duration_ms, duration_seconds, untimed, preset, solved_count, avg_ms')
          .eq('user_id', peerUserId)
          .eq('incomplete', false)
          .gt('solved_count', 0)
          .lte('started_at', new Date().toISOString())
          .order('ppm', { ascending: false })
          .order('solved_count', { ascending: false })
          .order('avg_ms')
          .order('id')
          .range(start, start + pageSize - 1);
        if (error) return { scores: [], error: error.message };
        for (const row of data ?? []) {
          const key = [row.mode, row.duration_seconds, row.preset].join('/');
          if (!best.has(key)) best.set(key, {
            mode: row.mode,
            at: Date.parse(row.started_at),
            durationMs: row.duration_ms,
            untimed: row.untimed,
            preset: row.preset,
            solved: row.solved_count,
            avgMs: row.avg_ms,
          });
        }
        if (!data || data.length < pageSize) break;
      }
      const scores = Array.from(best.values());
      return { scores, error: null };
    },
    [],
  );

  const value = useMemo<CloudSyncContextValue>(
    () => ({
      isConfigured: isCloudConfigured,
      online,
      authLoading,
      authError,
      session,
      user: session?.user ?? null,
      profile,
      syncStatus,
      syncError,
      lastSyncedAt,
      queuedCount,
      friendships,
      signIn,
      signOut,
      syncNow,
      claimHandle,
      refreshFriendships,
      sendFriendRequest,
      acceptFriendRequest,
      blockFriendship,
      removeFriendship,
      fetchLeaderboard,
      fetchFriendActivity,
      fetchPeerBestScores,
    }),
    [
      online,
      authLoading,
      authError,
      session,
      profile,
      syncStatus,
      syncError,
      lastSyncedAt,
      queuedCount,
      friendships,
      signIn,
      signOut,
      syncNow,
      claimHandle,
      refreshFriendships,
      sendFriendRequest,
      acceptFriendRequest,
      blockFriendship,
      removeFriendship,
      fetchLeaderboard,
      fetchFriendActivity,
      fetchPeerBestScores,
    ],
  );

  return (
    <CloudSyncContext.Provider value={value}>{children}</CloudSyncContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCloudSync(): CloudSyncContextValue {
  return useContext(CloudSyncContext);
}
