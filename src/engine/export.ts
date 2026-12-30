import { THEME_IDS, isValidStudio, normalizeStudio, type StudioSettings } from './settings';
import { isReplay, limitReplays } from './replay';
import { isRunMetrics } from './telemetry';
import {
  createInitialAmcMasteryMap,
  DEFAULT_AMC_SETUP,
  isAmcDurationSeconds,
  isAmcTopicId,
} from './amc';
import {
  createInitialCarryMasteryMap,
  DEFAULT_CARRY_SETUP,
  isCarryDurationSeconds,
  isCarryRungId,
} from './carry';
import {
  createInitialFactoringMasteryMap,
  DEFAULT_FACTORING_SETUP,
  isFactoringDurationSeconds,
  isFactoringTopicId,
} from './factoring';
import { createInitialMasteryMap } from './mastery';
import { validateSprintConfig } from './sprint';
import { isTrickFamilyId, isTrickId } from './trickIds';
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
} from './types';

export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

export interface ExportablePrefs {
  themeId: string;
  studio?: StudioSettings;
  sound: 'off' | 'subtle' | 'on';
  reducedMotion: 'auto' | 'on' | 'off';
  keypad: 'auto' | 'always' | 'never';
  lastSprintConfig: SprintConfig;
  lastPracticeSetup: PracticeSetup;
  lastFactoringSetup?: FactoringSetup;
  lastAmcSetup?: AmcSetup;
  lastCarrySetup?: CarrySetup;
}

export interface ArithmaBackupState {
  meta: { schemaVersion: 1; createdAt: string; xp?: number };
  prefs: ExportablePrefs;
  runs: SessionRecord[];
  pbs: Record<string, PersonalBestRecord>;
  opStats: Record<Operation, { solved: number; totalMs: number }>;
  mastery: Record<TrickId, TrickMasteryRecord>;
  factoringMastery?: Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>;
  amcMastery?: Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>;
  carryMastery?: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>;
  activity: DailyActivityMap;
}

export interface ArithmaBackupPayload extends ArithmaBackupState {
  schemaVersion: 1;
  exportedAt: string;
  factoringMastery: Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>;
  amcMastery: Record<AmcTopicId, TopicMasteryRecord<AmcTopicId>>;
  carryMastery: Record<CarryRungId, TopicMasteryRecord<CarryRungId>>;
}

export interface BackupImportSummary {
  runsCount: number;
  pbsCount: number;
  practicedTricksCount: number;
}

export type BackupParseResult =
  | { ok: true; payload: ArithmaBackupPayload; summary: BackupImportSummary }
  | { ok: false; error: string };

export { THEME_IDS };

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeRunsCsv(runs: readonly SessionRecord[]): string {
  const header =
    'id,startedAt,mode,durationMs,configLabel,solvedCount,avgMs,slowestOp,hintsUsed,reveals,isPB';
  const rows = runs.map((r) =>
    [
      escapeCsvCell(r.id),
      escapeCsvCell(r.startedAt),
      escapeCsvCell(r.mode),
      escapeCsvCell(r.durationMs),
      escapeCsvCell(r.configLabel),
      escapeCsvCell(r.solvedCount),
      escapeCsvCell(r.avgMs),
      escapeCsvCell(r.slowestOp ?? ''),
      escapeCsvCell(r.hintsUsed ?? ''),
      escapeCsvCell(r.reveals ?? ''),
      escapeCsvCell(r.isPB),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export function createBackupPayload(
  state: ArithmaBackupState,
  exportedAt = new Date().toISOString(),
): ArithmaBackupPayload {
  return {
    schemaVersion: 1,
    exportedAt,
    meta: state.meta,
    prefs: state.prefs,
    runs: state.runs,
    pbs: state.pbs,
    opStats: state.opStats,
    mastery: state.mastery,
    factoringMastery: {
      ...createInitialFactoringMasteryMap(),
      ...(state.factoringMastery ?? {}),
    },
    amcMastery: {
      ...createInitialAmcMasteryMap(),
      ...(state.amcMastery ?? {}),
    },
    carryMastery: {
      ...createInitialCarryMasteryMap(),
      ...(state.carryMastery ?? {}),
    },
    activity: state.activity,
  };
}

export function serializeBackupJson(
  state: ArithmaBackupState,
  exportedAt?: string,
): string {
  const payload = createBackupPayload(state, exportedAt);
  payload.runs = limitReplays(payload.runs);
  return JSON.stringify(payload);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isDuration(value: unknown): value is 30 | 60 | 120 | 180 | 300 {
  return value === 30 || value === 60 || value === 120 || value === 180 || value === 300;
}

function isOperation(value: unknown): value is Operation {
  return value === 'add' || value === 'sub' || value === 'mul' || value === 'div';
}

function isContestDifficultyFilter(value: unknown): value is ContestDifficultyFilter {
  return value === 'mixed' || value === 'early' || value === 'mid' || value === 'late';
}

function isValidScope(value: unknown): value is PracticeSetup['scope'] {
  if (!isObject(value)) return false;
  if (value.kind === 'all') return true;
  if (value.kind === 'family') return isTrickFamilyId(value.familyId);
  if (value.kind === 'trick') return isTrickId(value.trickId);
  return false;
}

export function isValidFactoringSetup(value: unknown): value is FactoringSetup {
  if (!isObject(value)) return false;
  if (!isObject(value.scope)) return false;
  const validScope =
    value.scope.kind === 'all' ||
    (value.scope.kind === 'topic' && isFactoringTopicId(value.scope.topicId));
  return (
    validScope &&
    isContestDifficultyFilter(value.difficulty) &&
    typeof value.timed === 'boolean' &&
    isFactoringDurationSeconds(value.durationSeconds)
  );
}

export function isValidAmcSetup(value: unknown): value is AmcSetup {
  if (!isObject(value)) return false;
  if (!isObject(value.scope)) return false;
  const validScope =
    value.scope.kind === 'all' ||
    (value.scope.kind === 'topic' && isAmcTopicId(value.scope.topicId));
  return (
    validScope &&
    isContestDifficultyFilter(value.difficulty) &&
    typeof value.timed === 'boolean' &&
    isAmcDurationSeconds(value.durationSeconds)
  );
}

export function isValidCarrySetup(value: unknown): value is CarrySetup {
  if (!isObject(value)) return false;
  if (!isObject(value.scope)) return false;
  const validScope =
    value.scope.kind === 'all' ||
    (value.scope.kind === 'rung' && isCarryRungId(value.scope.rungId));
  const validScaffold =
    value.scaffoldMode === 'auto' ||
    value.scaffoldMode === 'split' ||
    value.scaffoldMode === 'ghost' ||
    value.scaffoldMode === 'raw';
  const validStrategy =
    value.strategy === 'anchor-bump' || value.strategy === 'look-ahead';
  return (
    validScope &&
    validScaffold &&
    validStrategy &&
    typeof value.timed === 'boolean' &&
    isCarryDurationSeconds(value.durationSeconds)
  );
}

function isValidPrefs(value: unknown): value is ExportablePrefs {
  if (!isObject(value)) return false;
  if (value.studio !== undefined && !isValidStudio(value.studio)) return false;
  if (typeof value.themeId !== 'string' || !THEME_IDS.has(value.themeId)) return false;
  if (value.sound !== 'off' && value.sound !== 'subtle' && value.sound !== 'on') return false;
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
  if (!isObject(value.lastSprintConfig)) return false;
  if (!isDuration(value.lastSprintConfig.durationSeconds)) return false;
  if (
    !Array.isArray(value.lastSprintConfig.operations) ||
    !value.lastSprintConfig.operations.every(isOperation)
  ) {
    return false;
  }
  if (!isObject(value.lastSprintConfig.addRange) || !isObject(value.lastSprintConfig.mulRange)) return false;
  if (typeof value.lastSprintConfig.presetId !== 'string' || !['standard', 'gentle', 'heavy', 'custom'].includes(value.lastSprintConfig.presetId)) return false;
  if (!validateSprintConfig(value.lastSprintConfig as unknown as SprintConfig).valid) {
    return false;
  }
  if (!isObject(value.lastPracticeSetup)) return false;
  if (
    !isValidScope(value.lastPracticeSetup.scope) ||
    typeof value.lastPracticeSetup.timed !== 'boolean' ||
    !isDuration(value.lastPracticeSetup.durationSeconds)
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

export function isValidRun(value: unknown): value is SessionRecord {
  if (!isObject(value)) return false;
  if (value.xp !== undefined && (!isNonNegativeNumber(value.xp) || !Number.isSafeInteger(value.xp))) return false;
  if (value.replay !== undefined && !isReplay(value.replay)) return false;
  if (value.metrics !== undefined && !isRunMetrics(value.metrics)) return false;
  if ([value.drill, value.incomplete, value.replayTruncated].some(v => v !== undefined && typeof v !== 'boolean')) return false;
  if (value.fingerprint !== undefined && typeof value.fingerprint !== 'string') return false;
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
  if (value.scope !== undefined && !isValidScope(value.scope)) return false;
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

function isValidPB(value: unknown): value is PersonalBestRecord {
  if (!isObject(value)) return false;
  return (
    typeof value.fingerprint === 'string' &&
    typeof value.configLabel === 'string' &&
    isDuration(value.durationSeconds) &&
    isNonNegativeNumber(value.solvedCount) &&
    isNonNegativeNumber(value.ppm) &&
    isNonNegativeNumber(value.avgTimeMs) &&
    typeof value.achievedAt === 'string'
  );
}

function isValidOpStats(
  value: unknown,
): value is Record<Operation, { solved: number; totalMs: number }> {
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

function isValidMasteryRecord(value: unknown): value is TrickMasteryRecord {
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

export function isValidTopicMasteryRecord<Id extends string>(
  value: unknown,
  idCheck: (v: unknown) => v is Id,
): value is TopicMasteryRecord<Id> {
  if (!isObject(value)) return false;
  if (!idCheck(value.topicId)) return false;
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

function isValidActivity(value: unknown): value is DailyActivityMap {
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

export function parseAndValidateBackupJson(
  rawText: string,
  byteLength?: number,
): BackupParseResult {
  const actualBytes = byteLength ?? rawText.length;
  if (actualBytes > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Backup file exceeds the 2 MB size limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }

  if (!isObject(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  if (parsed.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported or missing schemaVersion (${String(parsed.schemaVersion)}). Expected 1.`,
    };
  }

  if (
    !isObject(parsed.meta) ||
    parsed.meta.schemaVersion !== 1 ||
    typeof parsed.meta.createdAt !== 'string' ||
    (parsed.meta.xp !== undefined && (!isNonNegativeNumber(parsed.meta.xp) || !Number.isSafeInteger(parsed.meta.xp)))
  ) {
    return { ok: false, error: 'Invalid backup metadata.' };
  }
  if (!isValidPrefs(parsed.prefs)) {
    return { ok: false, error: 'Invalid preferences section in backup.' };
  }
  if (!Array.isArray(parsed.runs) || !parsed.runs.every(isValidRun)) {
    return { ok: false, error: 'Invalid runs list in backup.' };
  }
  if (!isObject(parsed.pbs) || !Object.values(parsed.pbs).every(isValidPB)) {
    return { ok: false, error: 'Invalid personal bests section in backup.' };
  }
  if (!isValidOpStats(parsed.opStats)) {
    return { ok: false, error: 'Invalid operation stats in backup.' };
  }
  if (
    !isObject(parsed.mastery) ||
    !Object.entries(parsed.mastery).every(([k, rec]) => isTrickId(k) && isValidMasteryRecord(rec))
  ) {
    return { ok: false, error: 'Invalid trick mastery records in backup.' };
  }
  if (
    parsed.factoringMastery !== undefined &&
    (!isObject(parsed.factoringMastery) ||
      !Object.entries(parsed.factoringMastery).every(
        ([k, rec]) =>
          isFactoringTopicId(k) && isValidTopicMasteryRecord(rec, isFactoringTopicId),
      ))
  ) {
    return { ok: false, error: 'Invalid Factoring mastery records in backup.' };
  }
  if (
    parsed.amcMastery !== undefined &&
    (!isObject(parsed.amcMastery) ||
      !Object.entries(parsed.amcMastery).every(
        ([k, rec]) => isAmcTopicId(k) && isValidTopicMasteryRecord(rec, isAmcTopicId),
      ))
  ) {
    return { ok: false, error: 'Invalid AMC mastery records in backup.' };
  }
  if (
    parsed.carryMastery !== undefined &&
    (!isObject(parsed.carryMastery) ||
      !Object.entries(parsed.carryMastery).every(
        ([k, rec]) =>
          isCarryRungId(k) && isValidTopicMasteryRecord(rec, isCarryRungId),
      ))
  ) {
    return { ok: false, error: 'Invalid Carry mastery records in backup.' };
  }
  if (!isValidActivity(parsed.activity)) {
    return { ok: false, error: 'Invalid daily activity map in backup.' };
  }

  const mergedMastery = {
    ...createInitialMasteryMap(),
    ...(parsed.mastery as Record<TrickId, TrickMasteryRecord>),
  };

  const mergedFactoringMastery = {
    ...createInitialFactoringMasteryMap(),
    ...((parsed.factoringMastery as Record<
      FactoringTopicId,
      TopicMasteryRecord<FactoringTopicId>
    > | undefined) ?? {}),
  };

  const mergedAmcMastery = {
    ...createInitialAmcMasteryMap(),
    ...((parsed.amcMastery as Record<
      AmcTopicId,
      TopicMasteryRecord<AmcTopicId>
    > | undefined) ?? {}),
  };

  const mergedCarryMastery = {
    ...createInitialCarryMasteryMap(),
    ...((parsed.carryMastery as Record<
      CarryRungId,
      TopicMasteryRecord<CarryRungId>
    > | undefined) ?? {}),
  };

  const normalizedPrefs: ExportablePrefs = {
    ...parsed.prefs,
    studio: normalizeStudio(parsed.prefs.studio),
    lastFactoringSetup: parsed.prefs.lastFactoringSetup ?? DEFAULT_FACTORING_SETUP,
    lastAmcSetup: parsed.prefs.lastAmcSetup ?? DEFAULT_AMC_SETUP,
    lastCarrySetup: parsed.prefs.lastCarrySetup ?? DEFAULT_CARRY_SETUP,
  };

  const payload: ArithmaBackupPayload = {
    schemaVersion: 1,
    exportedAt:
      typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    meta: { schemaVersion: 1, createdAt: parsed.meta.createdAt, xp: parsed.meta.xp },
    prefs: normalizedPrefs,
    runs: parsed.runs,
    pbs: parsed.pbs as Record<string, PersonalBestRecord>,
    opStats: parsed.opStats,
    mastery: mergedMastery,
    factoringMastery: mergedFactoringMastery,
    amcMastery: mergedAmcMastery,
    carryMastery: mergedCarryMastery,
    activity: parsed.activity,
  };

  const practicedTricksCount = Object.values(mergedMastery).filter(
    (m) => m.totalAttempts > 0,
  ).length;

  return {
    ok: true,
    payload,
    summary: {
      runsCount: payload.runs.length,
      pbsCount: Object.keys(payload.pbs).length,
      practicedTricksCount,
    },
  };
}
