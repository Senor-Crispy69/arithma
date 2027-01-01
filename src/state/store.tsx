import { awardXp, lifetimeXp } from '../engine/xp';
import { runMetrics } from '../engine/telemetry';
import { clearCommunity } from './community';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import {
  computeStreaks,
  formatSprintConfigLabel,
  getConfigFingerprint,
  isNewPersonalBest,
  toLocalDateKey,
} from '../engine/scoring';
import type {
  AmcTopicId,
  CarryRungId,
  FactoringTopicId,
  Operation,
  PersonalBestRecord,
  PracticeSetup,
  SessionRecord,
  SprintConfig,
  SprintSummary,
  TopicMasteryRecord,
  TrickId,
  TrickMasteryRecord,
} from '../engine/types';
import {
  boundActivityMap,
  boundRuns,
  createDefaultState,
  loadPersistedState,
  persistStateImmediate,
  type PersistedState,
  type UserPrefs,
} from './storage';

export interface PracticeLaunchConfig {
  setup: PracticeSetup;
  showMulFamilySwitcher: boolean;
  nonce: number;
}

interface StoreInternalState {
  persisted: PersistedState;
  corruptedNotice: boolean;
  storageFailed: boolean;
  practiceLaunch: PracticeLaunchConfig | null;
}

type StoreAction =
  | { type: 'UPDATE_PREFS'; patch: Partial<UserPrefs> }
  | {
      type: 'RECORD_SPRINT_RUN';
      config: SprintConfig;
      summary: SprintSummary;
      startedAtIso: string;
      runId: string;
      capture: RunCapture;
    }
  | {
      type: 'UPDATE_TRICK_MASTERY';
      trickId: TrickId;
      nextRecord: TrickMasteryRecord;
    }
  | {
      type: 'UPDATE_FACTORING_MASTERY';
      topicId: FactoringTopicId;
      nextRecord: TopicMasteryRecord<FactoringTopicId>;
    }
  | {
      type: 'UPDATE_AMC_MASTERY';
      topicId: AmcTopicId;
      nextRecord: TopicMasteryRecord<AmcTopicId>;
    }
  | {
      type: 'UPDATE_CARRY_MASTERY';
      rungId: CarryRungId;
      nextRecord: TopicMasteryRecord<CarryRungId>;
    }
  | {
      type: 'RECORD_PRACTICE_SESSION';
      record: SessionRecord;
      dateKey: string;
    }
  | { type: 'SET_PRACTICE_LAUNCH'; launch: PracticeLaunchConfig | null }
  | { type: 'RESTORE_BACKUP'; payload: PersistedState }
  | { type: 'RESET_ALL' }
  | { type: 'DISMISS_CORRUPTED_NOTICE' }
  | { type: 'SET_STORAGE_FAILED'; failed: boolean }
  | { type: 'TRIM_RUNS_TO'; count: number };

type RunCapture = Pick<SessionRecord, 'replay' | 'drill' | 'incomplete' | 'replayTruncated'>;

function addSession(state: PersistedState, record: SessionRecord, dateKey: string) {
  const activity = { ...state.activity };
  const day = activity[dateKey] ?? { problems: 0, sessions: 0 };
  if (record.solvedCount > 0) {
    activity[dateKey] = { problems: day.problems + record.solvedCount, sessions: day.sessions + 1 };
  }
  const { currentStreak } = computeStreaks(activity, dateKey);
  const xp = awardXp(record, currentStreak, day.problems === 0);
  const run = { ...record, xp, metrics: runMetrics(record) };
  if (!state.prefs.studio.recordReplay) delete run.replay;
  return {
    meta: { ...state.meta, xp: (state.meta.xp ?? lifetimeXp(state.runs)) + xp },
    runs: boundRuns([run, ...state.runs]),
    activity: boundActivityMap(activity),
  };
}

function storeReducer(state: StoreInternalState, action: StoreAction): StoreInternalState {
  switch (action.type) {
    case 'UPDATE_PREFS': {
      return {
        ...state,
        persisted: {
          ...state.persisted,
          prefs: { ...state.persisted.prefs, ...action.patch },
        },
      };
    }
    case 'RECORD_SPRINT_RUN': {
      const { config, summary, startedAtIso, runId } = action;
      const fingerprint = getConfigFingerprint(config);
      const configLabel = formatSprintConfigLabel(config);
      const existingPB = state.persisted.pbs[fingerprint] ?? null;
      const isPB = !action.capture.incomplete && isNewPersonalBest(summary, existingPB);

      const nextPbs = { ...state.persisted.pbs };
      if (isPB) {
        const pbRecord: PersonalBestRecord = {
          fingerprint,
          configLabel,
          durationSeconds: config.durationSeconds,
          solvedCount: summary.solvedCount,
          ppm: summary.ppm,
          avgTimeMs: summary.avgTimeMs,
          achievedAt: startedAtIso,
        };
        nextPbs[fingerprint] = pbRecord;
      }

      const nextOpStats = { ...state.persisted.opStats };
      for (const op of ['add', 'sub', 'mul', 'div'] as const) {
        const stat = summary.perOpStats[op];
        if (stat.solved > 0) {
          const prevOp = nextOpStats[op];
          nextOpStats[op] = {
            solved: prevOp.solved + stat.solved,
            totalMs: prevOp.totalMs + stat.totalMs,
          };
        }
      }

      const perOpAvgMs: Partial<Record<Operation, number>> = {};
      for (const op of ['add', 'sub', 'mul', 'div'] as const) {
        const avg = summary.perOpStats[op].avgMs;
        if (avg !== null) {
          perOpAvgMs[op] = avg;
        }
      }

      const newRun: SessionRecord = {
        ...action.capture,
        id: runId,
        mode: 'sprint',
        startedAt: startedAtIso,
        durationMs: summary.durationMs,
        configLabel,
        fingerprint,
        solvedCount: summary.solvedCount,
        avgMs: summary.avgTimeMs,
        perOpAvgMs,
        slowestOp: summary.slowestOp,
        isPB,
      };

      return {
        ...state,
        persisted: {
          ...state.persisted,
          ...addSession(state.persisted, newRun, toLocalDateKey(new Date(startedAtIso))),
          pbs: nextPbs,
          opStats: nextOpStats,
        },
      };
    }
    case 'UPDATE_TRICK_MASTERY': {
      return {
        ...state,
        persisted: {
          ...state.persisted,
          mastery: {
            ...state.persisted.mastery,
            [action.trickId]: action.nextRecord,
          },
        },
      };
    }
    case 'UPDATE_FACTORING_MASTERY': {
      return {
        ...state,
        persisted: {
          ...state.persisted,
          factoringMastery: {
            ...state.persisted.factoringMastery,
            [action.topicId]: action.nextRecord,
          },
        },
      };
    }
    case 'UPDATE_AMC_MASTERY': {
      return {
        ...state,
        persisted: {
          ...state.persisted,
          amcMastery: {
            ...state.persisted.amcMastery,
            [action.topicId]: action.nextRecord,
          },
        },
      };
    }
    case 'UPDATE_CARRY_MASTERY': {
      return {
        ...state,
        persisted: {
          ...state.persisted,
          carryMastery: {
            ...state.persisted.carryMastery,
            [action.rungId]: action.nextRecord,
          },
        },
      };
    }
    case 'RECORD_PRACTICE_SESSION': {
      const { record, dateKey } = action;
      return {
        ...state,
        persisted: {
          ...state.persisted,
          ...addSession(state.persisted, record, dateKey),
        },
      };
    }
    case 'SET_PRACTICE_LAUNCH': {
      return {
        ...state,
        practiceLaunch: action.launch,
      };
    }
    case 'RESTORE_BACKUP': {
      return {
        ...state,
        persisted: {
          ...action.payload,
          runs: boundRuns(action.payload.runs),
          activity: boundActivityMap(action.payload.activity),
        },
      };
    }
    case 'RESET_ALL': {
      const fresh = createDefaultState();
      fresh.prefs = {
        ...fresh.prefs,
        themeId: state.persisted.prefs.themeId,
        studio: state.persisted.prefs.studio,
        sound: state.persisted.prefs.sound,
        reducedMotion: state.persisted.prefs.reducedMotion,
        keypad: state.persisted.prefs.keypad,
      };
      return {
        ...state,
        persisted: fresh,
      };
    }
    case 'DISMISS_CORRUPTED_NOTICE':
      return { ...state, corruptedNotice: false };
    case 'SET_STORAGE_FAILED':
      return { ...state, storageFailed: action.failed };
    case 'TRIM_RUNS_TO':
      return {
        ...state,
        persisted: {
          ...state.persisted,
          runs: state.persisted.runs.slice(0, action.count),
        },
      };
  }
}

interface ArithmaStoreContextValue {
  state: PersistedState;
  corruptedNotice: boolean;
  storageFailed: boolean;
  practiceLaunch: PracticeLaunchConfig | null;
  updatePrefs: (patch: Partial<UserPrefs>) => void;
  recordSprintRun: (
    config: SprintConfig,
    summary: SprintSummary,
    startedAtIso: string,
    capture: RunCapture,
  ) => { isPB: boolean; runId: string };
  updateTrickMastery: (trickId: TrickId, nextRecord: TrickMasteryRecord) => void;
  updateFactoringMastery: (
    topicId: FactoringTopicId,
    nextRecord: TopicMasteryRecord<FactoringTopicId>,
  ) => void;
  updateAmcMastery: (
    topicId: AmcTopicId,
    nextRecord: TopicMasteryRecord<AmcTopicId>,
  ) => void;
  updateCarryMastery: (
    rungId: CarryRungId,
    nextRecord: TopicMasteryRecord<CarryRungId>,
  ) => void;
  recordPracticeSession: (record: SessionRecord) => void;
  launchPractice: (setup: PracticeSetup, showMulFamilySwitcher?: boolean) => void;
  clearPracticeLaunch: () => void;
  restoreBackup: (payload: PersistedState) => void;
  resetAllData: () => void;
  dismissCorruptedNotice: () => void;
}

const ArithmaStoreContext = createContext<ArithmaStoreContextValue | null>(null);

function createInitialInternalState(): StoreInternalState {
  const { state, corruptedKeysReset } = loadPersistedState();
  return {
    persisted: state,
    corruptedNotice: corruptedKeysReset,
    storageFailed: false,
    practiceLaunch: null,
  };
}

export function ArithmaStoreProvider({ children }: { children: ReactNode }) {
  const [internal, dispatch] = useReducer(
    storeReducer,
    undefined,
    createInitialInternalState,
  );
  const latestPersistedRef = useRef<PersistedState>(internal.persisted);
  latestPersistedRef.current = internal.persisted;
  const debounceTimerRef = useRef<number | null>(null);

  const flushPersist = useCallback((target: PersistedState) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const result = persistStateImmediate(target);
    dispatch({ type: 'SET_STORAGE_FAILED', failed: result.storageFailed });
    if (result.trimmedRunsCount !== null) {
      dispatch({ type: 'TRIM_RUNS_TO', count: result.trimmedRunsCount });
    }
  }, []);

  // Immediate sync for runs, PBs, mastery tables, and activity; debounce only prefs tweaks
  const lastCriticalRef = useRef({
    runs: internal.persisted.runs,
    pbs: internal.persisted.pbs,
    mastery: internal.persisted.mastery,
    factoringMastery: internal.persisted.factoringMastery,
    amcMastery: internal.persisted.amcMastery,
    carryMastery: internal.persisted.carryMastery,
    activity: internal.persisted.activity,
    meta: internal.persisted.meta,
  });

  useEffect(() => {
    const prev = lastCriticalRef.current;
    const cur = internal.persisted;
    const criticalChanged =
      prev.runs !== cur.runs ||
      prev.pbs !== cur.pbs ||
      prev.mastery !== cur.mastery ||
      prev.factoringMastery !== cur.factoringMastery ||
      prev.amcMastery !== cur.amcMastery ||
      prev.carryMastery !== cur.carryMastery ||
      prev.activity !== cur.activity ||
      prev.meta !== cur.meta;

    lastCriticalRef.current = {
      runs: cur.runs,
      pbs: cur.pbs,
      mastery: cur.mastery,
      factoringMastery: cur.factoringMastery,
      amcMastery: cur.amcMastery,
      carryMastery: cur.carryMastery,
      activity: cur.activity,
      meta: cur.meta,
    };

    if (criticalChanged) {
      flushPersist(cur);
      return;
    }

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      flushPersist(cur);
    }, 150);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [internal.persisted, flushPersist]);

  useEffect(() => {
    const onPageHide = () => {
      flushPersist(latestPersistedRef.current);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [flushPersist]);

  const updatePrefs = useCallback((patch: Partial<UserPrefs>) => {
    dispatch({ type: 'UPDATE_PREFS', patch });
  }, []);

  const recordSprintRun = useCallback(
    (config: SprintConfig, summary: SprintSummary, startedAtIso: string, capture: RunCapture) => {
      const fingerprint = getConfigFingerprint(config);
      const existingPB = latestPersistedRef.current.pbs[fingerprint] ?? null;
      const isPB = !capture.incomplete && isNewPersonalBest(summary, existingPB);
      const runId = `sprint-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      dispatch({
        type: 'RECORD_SPRINT_RUN',
        config,
        summary,
        startedAtIso,
        runId,
        capture,
      });
      return { isPB, runId };
    },
    [],
  );

  const updateTrickMastery = useCallback(
    (trickId: TrickId, nextRecord: TrickMasteryRecord) => {
      dispatch({ type: 'UPDATE_TRICK_MASTERY', trickId, nextRecord });
    },
    [],
  );

  const updateFactoringMastery = useCallback(
    (
      topicId: FactoringTopicId,
      nextRecord: TopicMasteryRecord<FactoringTopicId>,
    ) => {
      dispatch({ type: 'UPDATE_FACTORING_MASTERY', topicId, nextRecord });
    },
    [],
  );

  const updateAmcMastery = useCallback(
    (topicId: AmcTopicId, nextRecord: TopicMasteryRecord<AmcTopicId>) => {
      dispatch({ type: 'UPDATE_AMC_MASTERY', topicId, nextRecord });
    },
    [],
  );

  const updateCarryMastery = useCallback(
    (rungId: CarryRungId, nextRecord: TopicMasteryRecord<CarryRungId>) => {
      dispatch({ type: 'UPDATE_CARRY_MASTERY', rungId, nextRecord });
    },
    [],
  );

  const recordPracticeSession = useCallback((record: SessionRecord) => {
    const dateKey = toLocalDateKey(new Date(record.startedAt));
    dispatch({ type: 'RECORD_PRACTICE_SESSION', record, dateKey });
  }, []);

  const launchPractice = useCallback(
    (setup: PracticeSetup, showMulFamilySwitcher = false) => {
      dispatch({ type: 'UPDATE_PREFS', patch: { lastPracticeSetup: setup } });
      dispatch({
        type: 'SET_PRACTICE_LAUNCH',
        launch: {
          setup,
          showMulFamilySwitcher,
          nonce: Date.now() + Math.random(),
        },
      });
    },
    [],
  );

  const clearPracticeLaunch = useCallback(() => {
    dispatch({ type: 'SET_PRACTICE_LAUNCH', launch: null });
  }, []);

  const restoreBackup = useCallback(
    (payload: PersistedState) => {
      dispatch({ type: 'RESTORE_BACKUP', payload });
      flushPersist(payload);
    },
    [flushPersist],
  );

  const resetAllData = useCallback(() => {
    clearCommunity();
    try {
      localStorage.removeItem('arithma.v1.syncQueue');
      localStorage.removeItem('arithma.v1.lastSyncedUserId');
    } catch {
      // Ignore storage failures
    }
    dispatch({ type: 'RESET_ALL' });
  }, []);

  const dismissCorruptedNotice = useCallback(() => {
    dispatch({ type: 'DISMISS_CORRUPTED_NOTICE' });
  }, []);

  const value = useMemo<ArithmaStoreContextValue>(
    () => ({
      state: internal.persisted,
      corruptedNotice: internal.corruptedNotice,
      storageFailed: internal.storageFailed,
      practiceLaunch: internal.practiceLaunch,
      updatePrefs,
      recordSprintRun,
      updateTrickMastery,
      updateFactoringMastery,
      updateAmcMastery,
      updateCarryMastery,
      recordPracticeSession,
      launchPractice,
      clearPracticeLaunch,
      restoreBackup,
      resetAllData,
      dismissCorruptedNotice,
    }),
    [
      internal.persisted,
      internal.corruptedNotice,
      internal.storageFailed,
      internal.practiceLaunch,
      updatePrefs,
      recordSprintRun,
      updateTrickMastery,
      updateFactoringMastery,
      updateAmcMastery,
      updateCarryMastery,
      recordPracticeSession,
      launchPractice,
      clearPracticeLaunch,
      restoreBackup,
      resetAllData,
      dismissCorruptedNotice,
    ],
  );

  return (
    <ArithmaStoreContext.Provider value={value}>{children}</ArithmaStoreContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useArithmaStore(): ArithmaStoreContextValue {
  const ctx = useContext(ArithmaStoreContext);
  if (!ctx) {
    throw new Error('useArithmaStore must be used inside ArithmaStoreProvider');
  }
  return ctx;
}
