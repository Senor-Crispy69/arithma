import {
  createInitialAmcMasteryMap,
  DEFAULT_AMC_SETUP,
  isAmcTopicId,
} from '../engine/amc';
import {
  createInitialCarryMasteryMap,
  DEFAULT_CARRY_SETUP,
  isCarryRungId,
} from '../engine/carry';
import {
  isValidAmcSetup,
  isValidCarrySetup,
  isValidFactoringSetup,
  isValidTopicMasteryRecord,
} from '../engine/export';
import {
  createInitialFactoringMasteryMap,
  DEFAULT_FACTORING_SETUP,
  isFactoringTopicId,
} from '../engine/factoring';
import { createInitialMasteryMap } from '../engine/mastery';
import { DEFAULT_SPRINT_CONFIG, validateSprintConfig } from '../engine/sprint';
import { isTrickFamilyId, isTrickId } from '../engine/trickIds';
import type {
  AmcSetup,
  AmcTopicId,
  CarryRungId,
  CarrySetup,
  ContestDifficultyFilter,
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
} from '../engine/types';
import { isThemeId, type ThemeId } from '../themes/themes';

export type SoundMode = 'off' | 'subtle' | 'on';
export type ReducedMotionMode = 'auto' | 'on' | 'off';
export type KeypadMode = 'auto' | 'always' | 'never';

export interface UserPrefs {
  themeId: ThemeId;
  sound: SoundMode;
  reducedMotion: ReducedMotionMode;
  keypad: KeypadMode;
  lastSprintConfig: SprintConfig;
  lastPracticeSetup: PracticeSetup;
  lastFactoringSetup: FactoringSetup;
  lastAmcSetup: AmcSetup;
  lastCarrySetup: CarrySetup;
}

export type LifetimeOpStats = Record<Operation, { solved: number; totalMs: number }>;

export interface StorageMeta {
  schemaVersion: 1;
  createdAt: string;
}

export interface PersistedState {
  meta: StorageMeta;
  prefs: UserPrefs;
  runs: SessionRecord[];
  pbs: Record<string, PersonalBestRecord>;
  opStats: LifetimeOpStats;
  mastery: Record<TrickId, TrickMasteryRecord>;
  factoringMastery: Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>;
  amcMastery: Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>;
  carryMastery: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>;
  activity: DailyActivityMap;
}

export const STORAGE_KEYS = {
  prefs: 'arithma.v1.prefs',
  runs: 'arithma.v1.runs',
  pbs: 'arithma.v1.pbs',
  opStats: 'arithma.v1.opStats',
  mastery: 'arithma.v1.mastery',
  factoringMastery: 'arithma.v1.factoringMastery',
  amcMastery: 'arithma.v1.amcMastery',
  carryMastery: 'arithma.v1.carryMastery',
  activity: 'arithma.v1.activity',
  meta: 'arithma.v1.meta',
} as const;

export const MAX_STORED_RUNS = 500;
export const MAX_STORED_ACTIVITY_DAYS = 400;

export function createInitialOpStats(): LifetimeOpStats {
  return {
    add: { solved: 0, totalMs: 0 },
    sub: { solved: 0, totalMs: 0 },
    mul: { solved: 0, totalMs: 0 },
    div: { solved: 0, totalMs: 0 },
  };
}

export function getDefaultThemeId(): ThemeId {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'obsidian-amber';
  }
  return 'paper-slate';
}

export function createDefaultPrefs(): UserPrefs {
  return {
    themeId: getDefaultThemeId(),
    sound: 'off',
    reducedMotion: 'auto',
    keypad: 'auto',
    lastSprintConfig: {
      ...DEFAULT_SPRINT_CONFIG,
      operations: [...DEFAULT_SPRINT_CONFIG.operations],
      addRange: { ...DEFAULT_SPRINT_CONFIG.addRange },
      mulRange: { ...DEFAULT_SPRINT_CONFIG.mulRange },
    },
    lastPracticeSetup: {
      scope: { kind: 'all' },
      timed: false,
      durationSeconds: 60,
    },
    lastFactoringSetup: {
      ...DEFAULT_FACTORING_SETUP,
      scope: { ...DEFAULT_FACTORING_SETUP.scope },
    },
    lastAmcSetup: {
      ...DEFAULT_AMC_SETUP,
      scope: { ...DEFAULT_AMC_SETUP.scope },
    },
    lastCarrySetup: {
      ...DEFAULT_CARRY_SETUP,
      scope: { ...DEFAULT_CARRY_SETUP.scope },
    },
  };
}

export function createDefaultState(): PersistedState {
  return {
    meta: {
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
    },
    prefs: createDefaultPrefs(),
    runs: [],
    pbs: {},
    opStats: createInitialOpStats(),
    mastery: createInitialMasteryMap(),
    factoringMastery: createInitialFactoringMasteryMap(),
    amcMastery: createInitialAmcMasteryMap(),
    carryMastery: createInitialCarryMasteryMap(),
    activity: {},
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isDurationSeconds(value: unknown): value is 30 | 60 | 120 | 180 | 300 {
  return value === 30 || value === 60 || value === 120 || value === 180 || value === 300;
}

function isOperation(value: unknown): value is Operation {
  return value === 'add' || value === 'sub' || value === 'mul' || value === 'div';
}

function isContestDifficultyFilter(value: unknown): value is ContestDifficultyFilter {
  return value === 'mixed' || value === 'early' || value === 'mid' || value === 'late';
}

function isPracticeScope(value: unknown): value is PracticeSetup['scope'] {
  if (!isObject(value)) return false;
  if (value.kind === 'all') return true;
  if (value.kind === 'family') return isTrickFamilyId(value.familyId);
  if (value.kind === 'trick') return isTrickId(value.trickId);
  return false;
}

function isValidSprintConfig(value: unknown): value is SprintConfig {
  if (!isObject(value)) return false;
  if (!isDurationSeconds(value.durationSeconds)) return false;
  if (!Array.isArray(value.operations) || !value.operations.every(isOperation)) {
    return false;
  }
  if (!isObject(value.addRange) || !isObject(value.mulRange)) return false;
  const candidate = value as unknown as SprintConfig;
  return validateSprintConfig(candidate).valid;
}

type StoredLegacyOrModernPrefs = Omit<
  UserPrefs,
  'lastFactoringSetup' | 'lastAmcSetup' | 'lastCarrySetup'
> & {
  lastFactoringSetup?: FactoringSetup;
  lastAmcSetup?: AmcSetup;
  lastCarrySetup?: CarrySetup;
};

export function validatePrefs(value: unknown): value is StoredLegacyOrModernPrefs {
  if (!isObject(value)) return false;
  if (!isThemeId(value.themeId)) return false;
  if (value.sound !== 'off' && value.sound !== 'subtle' && value.sound !== 'on') {
    return false;
  }
  if (
    value.reducedMotion !== 'auto' &&
    value.reducedMotion !== 'on' &&
    value.reducedMotion !== 'off'
  ) {
    return false;
  }
  if (value.keypad !== 'auto' && value.keypad !== 'always' && value.keypad !== 'never') {
    return false;
  }
  if (!isValidSprintConfig(value.lastSprintConfig)) return false;
  if (!isObject(value.lastPracticeSetup)) return false;
  if (
    !isPracticeScope(value.lastPracticeSetup.scope) ||
    typeof value.lastPracticeSetup.timed !== 'boolean' ||
    !isDurationSeconds(value.lastPracticeSetup.durationSeconds)
  ) {
    return false;
  }
  if (
    value.lastFactoringSetup !== undefined &&
    !isValidFactoringSetup(value.lastFactoringSetup)
  ) {
    return false;
  }
  if (value.lastAmcSetup !== undefined && !isValidAmcSetup(value.lastAmcSetup)) {
    return false;
  }
  if (
    value.lastCarrySetup !== undefined &&
    !isValidCarrySetup(value.lastCarrySetup)
  ) {
    return false;
  }
  return true;
}

export function validateSessionRecord(value: unknown): value is SessionRecord {
  if (!isObject(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (
    value.mode !== 'sprint' &&
    value.mode !== 'practice' &&
    value.mode !== 'factoring' &&
    value.mode !== 'amc' &&
    value.mode !== 'carry'
  ) {
    return false;
  }
  if (typeof value.startedAt !== 'string' || Number.isNaN(Date.parse(value.startedAt))) {
    return false;
  }
  if (!isNonNegativeNumber(value.durationMs)) return false;
  if (typeof value.configLabel !== 'string') return false;
  if (!isNonNegativeNumber(value.solvedCount)) return false;
  if (!isNonNegativeNumber(value.avgMs)) return false;
  if (typeof value.isPB !== 'boolean') return false;
  if (value.scope !== undefined && !isPracticeScope(value.scope)) return false;
  if (
    value.contestDifficulty !== undefined &&
    !isContestDifficultyFilter(value.contestDifficulty)
  ) {
    return false;
  }
  if (
    value.contestTargetLabel !== undefined &&
    typeof value.contestTargetLabel !== 'string'
  ) {
    return false;
  }
  if (
    value.slowestOp !== undefined &&
    value.slowestOp !== null &&
    !isOperation(value.slowestOp)
  ) {
    return false;
  }
  return true;
}

export function validatePersonalBestRecord(value: unknown): value is PersonalBestRecord {
  if (!isObject(value)) return false;
  return (
    typeof value.fingerprint === 'string' &&
    typeof value.configLabel === 'string' &&
    isDurationSeconds(value.durationSeconds) &&
    isNonNegativeNumber(value.solvedCount) &&
    isNonNegativeNumber(value.ppm) &&
    isNonNegativeNumber(value.avgTimeMs) &&
    typeof value.achievedAt === 'string'
  );
}

export function validateOpStats(value: unknown): value is LifetimeOpStats {
  if (!isObject(value)) return false;
  for (const op of ['add', 'sub', 'mul', 'div'] as const) {
    const entry = value[op];
    if (!isObject(entry)) return false;
    if (!isNonNegativeNumber(entry.solved) || !isNonNegativeNumber(entry.totalMs)) {
      return false;
    }
  }
  return true;
}

export function validateMasteryRecord(value: unknown): value is TrickMasteryRecord {
  if (!isObject(value)) return false;
  if (!isTrickId(value.trickId)) return false;
  if (!isNonNegativeNumber(value.totalAttempts) || !isNonNegativeNumber(value.cleanAttempts)) {
    return false;
  }
  if (value.ewma !== null && (typeof value.ewma !== 'number' || value.ewma < 0 || value.ewma > 1)) {
    return false;
  }
  if (value.bestMs !== null && !isNonNegativeNumber(value.bestMs)) return false;
  if (value.meanCleanMs !== null && !isNonNegativeNumber(value.meanCleanMs)) return false;
  if (value.lastSeenAt !== null && typeof value.lastSeenAt !== 'string') return false;
  return true;
}

export function validateActivityMap(value: unknown): value is DailyActivityMap {
  if (!isObject(value)) return false;
  for (const [k, entry] of Object.entries(value)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
    if (!isObject(entry)) return false;
    if (!isNonNegativeNumber(entry.problems) || !isNonNegativeNumber(entry.sessions)) {
      return false;
    }
  }
  return true;
}

export function validateMeta(value: unknown): value is StorageMeta {
  if (!isObject(value)) return false;
  return value.schemaVersion === 1 && typeof value.createdAt === 'string';
}

export function boundRuns(runs: readonly SessionRecord[]): SessionRecord[] {
  return runs.slice(0, MAX_STORED_RUNS);
}

export function boundActivityMap(activity: DailyActivityMap): DailyActivityMap {
  const keys = Object.keys(activity).sort();
  if (keys.length <= MAX_STORED_ACTIVITY_DAYS) {
    return { ...activity };
  }
  const keepKeys = keys.slice(keys.length - MAX_STORED_ACTIVITY_DAYS);
  const next: DailyActivityMap = {};
  for (const k of keepKeys) {
    const entry = activity[k];
    if (entry) next[k] = entry;
  }
  return next;
}

function safeParseKey<T>(
  storageKey: string,
  validator: (v: unknown) => v is T,
  fallback: () => T,
): { value: T; corrupted: boolean } {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) {
      return { value: fallback(), corrupted: false };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!validator(parsed)) {
      localStorage.setItem(storageKey, JSON.stringify(fallback()));
      return { value: fallback(), corrupted: true };
    }
    return { value: parsed, corrupted: false };
  } catch {
    try {
      localStorage.setItem(storageKey, JSON.stringify(fallback()));
    } catch {
      // Ignore secondary write error while recovering
    }
    return { value: fallback(), corrupted: true };
  }
}

const LEGACY_KEY_PREFIX = 'calx.v1.';
const KEY_PREFIX = 'arithma.v1.';

/** Copies data saved under the app's former name (calx.v1.*) to the current keys, once. */
export function migrateLegacyStorageKeys(): void {
  try {
    for (const key of Object.values(STORAGE_KEYS)) {
      const legacyKey = LEGACY_KEY_PREFIX + key.slice(KEY_PREFIX.length);
      const legacyValue = localStorage.getItem(legacyKey);
      if (legacyValue === null) continue;
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, legacyValue);
      }
      localStorage.removeItem(legacyKey);
    }
  } catch {
    // Storage unavailable; nothing to migrate
  }
}

export function loadPersistedState(): {
  state: PersistedState;
  corruptedKeysReset: boolean;
} {
  migrateLegacyStorageKeys();
  const defaults = createDefaultState();
  let corrupted = false;

  const metaRes = safeParseKey(STORAGE_KEYS.meta, validateMeta, () => defaults.meta);
  if (metaRes.corrupted) corrupted = true;

  const prefsRes = safeParseKey(
    STORAGE_KEYS.prefs,
    validatePrefs,
    () => defaults.prefs,
  );
  if (prefsRes.corrupted) corrupted = true;

  const hydratedPrefs: UserPrefs = {
    ...prefsRes.value,
    lastFactoringSetup:
      prefsRes.value.lastFactoringSetup ?? defaults.prefs.lastFactoringSetup,
    lastAmcSetup: prefsRes.value.lastAmcSetup ?? defaults.prefs.lastAmcSetup,
    lastCarrySetup:
      prefsRes.value.lastCarrySetup ?? defaults.prefs.lastCarrySetup,
  };

  const runsRes = safeParseKey(
    STORAGE_KEYS.runs,
    (v): v is SessionRecord[] => Array.isArray(v) && v.every(validateSessionRecord),
    () => defaults.runs,
  );
  if (runsRes.corrupted) corrupted = true;

  const pbsRes = safeParseKey(
    STORAGE_KEYS.pbs,
    (v): v is Record<string, PersonalBestRecord> =>
      isObject(v) && Object.values(v).every(validatePersonalBestRecord),
    () => defaults.pbs,
  );
  if (pbsRes.corrupted) corrupted = true;

  const opRes = safeParseKey(STORAGE_KEYS.opStats, validateOpStats, () => defaults.opStats);
  if (opRes.corrupted) corrupted = true;

  const masteryRes = safeParseKey(
    STORAGE_KEYS.mastery,
    (v): v is Record<TrickId, TrickMasteryRecord> =>
      isObject(v) &&
      Object.entries(v).every(([k, rec]) => isTrickId(k) && validateMasteryRecord(rec)),
    () => defaults.mastery,
  );
  if (masteryRes.corrupted) corrupted = true;
  const mergedMastery = { ...defaults.mastery, ...masteryRes.value };

  const facMasteryRes = safeParseKey(
    STORAGE_KEYS.factoringMastery,
    (v): v is Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>> =>
      isObject(v) &&
      Object.entries(v).every(
        ([k, rec]) =>
          isFactoringTopicId(k) && isValidTopicMasteryRecord(rec, isFactoringTopicId),
      ),
    () => defaults.factoringMastery,
  );
  if (facMasteryRes.corrupted) corrupted = true;
  const mergedFactoringMastery = {
    ...defaults.factoringMastery,
    ...facMasteryRes.value,
  };

  const amcMasteryRes = safeParseKey(
    STORAGE_KEYS.amcMastery,
    (v): v is Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>> =>
      isObject(v) &&
      Object.entries(v).every(
        ([k, rec]) => isAmcTopicId(k) && isValidTopicMasteryRecord(rec, isAmcTopicId),
      ),
    () => defaults.amcMastery,
  );
  if (amcMasteryRes.corrupted) corrupted = true;
  const mergedAmcMastery = {
    ...defaults.amcMastery,
    ...amcMasteryRes.value,
  };

  const carryMasteryRes = safeParseKey(
    STORAGE_KEYS.carryMastery,
    (v): v is Record<CarryRungId, TopicMasteryRecord<CarryRungId>> =>
      isObject(v) &&
      Object.entries(v).every(
        ([k, rec]) => isCarryRungId(k) && isValidTopicMasteryRecord(rec, isCarryRungId),
      ),
    () => defaults.carryMastery,
  );
  if (carryMasteryRes.corrupted) corrupted = true;
  const mergedCarryMastery = {
    ...defaults.carryMastery,
    ...carryMasteryRes.value,
  };

  const activityRes = safeParseKey(
    STORAGE_KEYS.activity,
    validateActivityMap,
    () => defaults.activity,
  );
  if (activityRes.corrupted) corrupted = true;

  return {
    state: {
      meta: metaRes.value,
      prefs: hydratedPrefs,
      runs: boundRuns(runsRes.value),
      pbs: pbsRes.value,
      opStats: opRes.value,
      mastery: mergedMastery,
      factoringMastery: mergedFactoringMastery,
      amcMastery: mergedAmcMastery,
      carryMastery: mergedCarryMastery,
      activity: boundActivityMap(activityRes.value),
    },
    corruptedKeysReset: corrupted,
  };
}

function isQuotaError(err: unknown): boolean {
  if (err instanceof DOMException) {
    return err.name === 'QuotaExceededError' || err.code === 22;
  }
  return false;
}

function writeAllKeys(state: PersistedState): void {
  localStorage.setItem(STORAGE_KEYS.meta, JSON.stringify(state.meta));
  localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(state.prefs));
  localStorage.setItem(STORAGE_KEYS.runs, JSON.stringify(boundRuns(state.runs)));
  localStorage.setItem(STORAGE_KEYS.pbs, JSON.stringify(state.pbs));
  localStorage.setItem(STORAGE_KEYS.opStats, JSON.stringify(state.opStats));
  localStorage.setItem(STORAGE_KEYS.mastery, JSON.stringify(state.mastery));
  localStorage.setItem(
    STORAGE_KEYS.factoringMastery,
    JSON.stringify(state.factoringMastery),
  );
  localStorage.setItem(STORAGE_KEYS.amcMastery, JSON.stringify(state.amcMastery));
  localStorage.setItem(STORAGE_KEYS.carryMastery, JSON.stringify(state.carryMastery));
  localStorage.setItem(STORAGE_KEYS.activity, JSON.stringify(boundActivityMap(state.activity)));
}

export function persistStateImmediate(state: PersistedState): {
  storageFailed: boolean;
  trimmedRunsCount: number | null;
} {
  try {
    writeAllKeys(state);
    return { storageFailed: false, trimmedRunsCount: null };
  } catch (err) {
    if (!isQuotaError(err) || state.runs.length === 0) {
      return { storageFailed: true, trimmedRunsCount: null };
    }
    const halfCount = Math.floor(state.runs.length / 2);
    const trimmedState: PersistedState = {
      ...state,
      runs: state.runs.slice(0, halfCount),
    };
    try {
      writeAllKeys(trimmedState);
      return { storageFailed: false, trimmedRunsCount: halfCount };
    } catch {
      return { storageFailed: true, trimmedRunsCount: null };
    }
  }
}
