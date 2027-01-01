import { useCapture, useRunControls, type QuickLaunch } from '../hooks/useRunControls';
import { AnswerSlot } from '../components/AnswerSlot';
import { MathPrompt, MathText } from '../components/MathText';
import { LiveMetrics, RunResults } from '../components/RunResults';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { NumericKeypad } from '../components/NumericKeypad';
import {
  computeMasteryPercent,
  generatePracticeProblem,
  getTricksForScope,
  recordTrickAttempt,
} from '../engine/mastery';
import { createRng, type Rng } from '../engine/rng';
import { evaluateAnswerBuffer } from '../engine/sprint';
import {
  ALL_TRICKS,
  TRICKS_BY_ID,
  TRICK_FAMILIES,
  TRICK_FAMILIES_BY_ID,
} from '../engine/tricks';
import type {
  PracticeScope,
  PracticeSetup,
  SessionRecord,
  SprintDurationSeconds,
  TrickFamilyId,
  TrickId,
  TrickMasteryRecord,
  TrickProblem,
} from '../engine/types';
import { useKeypadVisible } from '../hooks/useKeypadVisible';
import { useArithmaStore } from '../state/store';
import { readSeedFromUrl } from '../utils/seed';
import { isKeyboardNavigating } from '../utils/inputModality';
import { soundEngine } from '../utils/sound';

type PracticePhase = 'setup' | 'running' | 'revealed' | 'summary';

interface FlashInfo {
  trickTitle: string;
  elapsedMs: number;
  masteryPercent: number;
  stepSummary: string;
}

interface PracticeSessionDelta {
  trickId: TrickId;
  beforePct: number;
  afterPct: number;
}

interface PracticeSummaryData {
  runId: string;
  solvedCount: number;
  cleanCount: number;
  hintsUsed: number;
  reveals: number;
  avgCleanMs: number;
  deltas: PracticeSessionDelta[];
}

const MUL_FAMILIES: readonly TrickFamilyId[] = [
  'multiplication-patterns',
  'special-multipliers',
  'squaring',
];

const MASTERED_THRESHOLD = 80;

function formatScopeLabel(
  scope: PracticeScope,
  timed: boolean,
  durationSeconds: number,
): string {
  const modeStr = timed ? `${durationSeconds}s` : 'Untimed';
  if (scope.kind === 'all') return `Practice • All ${ALL_TRICKS.length} Tricks • ${modeStr}`;
  if (scope.kind === 'family') {
    return `Practice • ${TRICK_FAMILIES_BY_ID[scope.familyId].title} • ${modeStr}`;
  }
  return `Practice • ${TRICKS_BY_ID[scope.trickId].title} • ${modeStr}`;
}

function formatScopeBadge(scope: PracticeScope): string {
  if (scope.kind === 'all') return `All ${ALL_TRICKS.length}`;
  if (scope.kind === 'family') return TRICK_FAMILIES_BY_ID[scope.familyId].title;
  return TRICKS_BY_ID[scope.trickId].title;
}

interface PracticeScreenProps {
  launch?: QuickLaunch;
  zen: boolean;
  onExitZen: () => void;
  onRunActiveChange: (active: boolean) => void;
  onOpenInLibrary?: () => void;
}

export function PracticeScreen({
  launch,
  zen,
  onExitZen,
  onRunActiveChange,
  onOpenInLibrary,
}: PracticeScreenProps) {
  const {
    state,
    practiceLaunch,
    clearPracticeLaunch,
    updatePrefs,
    updateTrickMastery,
    recordPracticeSession,
  } = useArithmaStore();

  const capture = useCapture();
  const showKeypad = useKeypadVisible(state.prefs.keypad);

  const [setup, setSetup] = useState<PracticeSetup>(() =>
    launch?.target.mode === 'practice' ? launch.target.setup : practiceLaunch ? practiceLaunch.setup : state.prefs.lastPracticeSetup,
  );
  const [mulSwitcher, setMulSwitcher] = useState<boolean>(
    () => practiceLaunch?.showMulFamilySwitcher ?? false,
  );
  const [showScopeDrawer, setShowScopeDrawer] = useState(false);
  const [phase, setPhase] = useState<PracticePhase>('setup');
  const [trickFilter, setTrickFilter] = useState('');

  // Active session state
  const [problem, setProblem] = useState<TrickProblem | null>(null);
  const [buffer, setBuffer] = useState('');
  const [hintsShown, setHintsShown] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [flashInfo, setFlashInfo] = useState<FlashInfo | null>(null);
  const [revealRecord, setRevealRecord] = useState<{
    problem: TrickProblem;
    masteryPercent: number;
  } | null>(null);
  const [summaryData, setSummaryData] = useState<PracticeSummaryData | null>(null);

  const rngRef = useRef<Rng>(createRng(readSeedFromUrl()));
  const inputRef = useRef<HTMLInputElement | null>(null);
  const runStartPerfRef = useRef<number>(0);
  const problemStartPerfRef = useRef<number>(0);
  const startedAtIsoRef = useRef<string>('');
  const sessionRecentIdsRef = useRef<TrickId[]>([]);
  const localMasteryRef = useRef<Record<TrickId, TrickMasteryRecord>>(state.mastery);
  const initialPctByTrickRef = useRef<Map<TrickId, number>>(new Map());
  const sessionStatsRef = useRef({
    attempted: 0,
    solved: 0,
    clean: 0,
    hints: 0,
    reveals: 0,
    cleanMsSum: 0,
  });
  const finishingRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);

  const setupRef = useRef(setup);
  setupRef.current = setup;
  const activeLaunch = launch?.target.mode === 'practice' && launch.target.setup === setup ? launch : undefined;

  useEffect(() => {
    localMasteryRef.current = state.mastery;
  }, [state.mastery]);

  useLayoutEffect(() => {
    onRunActiveChange(phase === 'running' || phase === 'revealed');
  }, [phase, onRunActiveChange]);

  useEffect(() => () => onRunActiveChange(false), [onRunActiveChange]);

  const drawNextProblem = useCallback(
    (targetScope: PracticeScope, prevDisplay?: string | null): TrickProblem => {
      const next = generatePracticeProblem(
        targetScope,
        localMasteryRef.current,
        sessionRecentIdsRef.current,
        rngRef.current,
        prevDisplay,
      );
      sessionRecentIdsRef.current = [
        next.trickId,
        ...sessionRecentIdsRef.current.slice(0, 8),
      ];
      return next;
    },
    [],
  );

  const beginPractice = useCallback(
    (targetSetup: PracticeSetup, keepMulSwitcher: boolean) => {
      if (!activeLaunch?.drill) updatePrefs({ lastPracticeSetup: targetSetup });
      setSetup(targetSetup);
      setMulSwitcher(
        keepMulSwitcher ||
          (targetSetup.scope.kind === 'family' &&
            MUL_FAMILIES.includes(targetSetup.scope.familyId)),
      );

      rngRef.current = createRng(readSeedFromUrl());
      sessionRecentIdsRef.current = [];
      initialPctByTrickRef.current = new Map();
      sessionStatsRef.current = {
        attempted: 0,
        solved: 0,
        clean: 0,
        hints: 0,
        reveals: 0,
        cleanMsSum: 0,
      };
      finishingRef.current = false;

      const first = drawNextProblem(targetSetup.scope, null);
      const now = performance.now();
      capture.reset(now);
      runStartPerfRef.current = now;
      problemStartPerfRef.current = now;
      startedAtIsoRef.current = new Date().toISOString();

      setProblem(first);
      setBuffer('');
      setHintsShown(0);
      setSolvedCount(0);
      setFlashInfo(null);
      setRevealRecord(null);
      setSummaryData(null);
      setRemainingMs(targetSetup.durationSeconds * 1000);
      setElapsedSec(0);
      setPhase('running');
    },
    [capture, drawNextProblem, updatePrefs, activeLaunch],
  );

  // Consume external handoff (from Sprint Summary or Library)
  useEffect(() => {
    if (!practiceLaunch) return;
    const { setup: launchSetup, showMulFamilySwitcher } = practiceLaunch;
    clearPracticeLaunch();
    beginPractice(launchSetup, showMulFamilySwitcher);
  }, [practiceLaunch, clearPracticeLaunch, beginPractice]);

  const finishSession = useCallback(() => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const stats = sessionStatsRef.current;

    if (stats.attempted === 0 && !capture.failure && !capture.keys) {
      setPhase('setup');
      setProblem(null);
      setBuffer('');
      return;
    }

    const activeSetup = setupRef.current;
    const elapsed = Math.max(1000, Math.round(capture.elapsed));
    const durationMs = activeSetup.timed ? Math.min(elapsed, activeSetup.durationSeconds * 1000) : elapsed;
    const avgCleanMs = stats.clean > 0 ? Math.round(stats.cleanMsSum / stats.clean) : 0;

    const deltas: PracticeSessionDelta[] = [];
    for (const [trickId, beforePct] of initialPctByTrickRef.current.entries()) {
      const afterRec = localMasteryRef.current[trickId];
      const afterPct = afterRec ? computeMasteryPercent(afterRec) : beforePct;
      deltas.push({ trickId, beforePct, afterPct });
    }

    const sessionRecord: SessionRecord = {
      ...capture.snapshot(activeSetup.timed && durationMs < activeSetup.durationSeconds * 1000),
      id: `practice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: 'practice',
      startedAt: startedAtIsoRef.current,
      durationMs,
      configLabel: formatScopeLabel(
        activeSetup.scope,
        activeSetup.timed,
        activeSetup.durationSeconds,
      ),
      scope: activeSetup.scope,
      solvedCount: stats.solved,
      avgMs: avgCleanMs,
      hintsUsed: stats.hints,
      reveals: stats.reveals,
      isPB: false,
    };

    recordPracticeSession(sessionRecord);
    soundEngine.playFinish(state.prefs.sound, false);
    setSummaryData({
      runId: sessionRecord.id,
      solvedCount: stats.solved,
      cleanCount: stats.clean,
      hintsUsed: stats.hints,
      reveals: stats.reveals,
      avgCleanMs,
      deltas,
    });
    setPhase('summary');
  }, [capture, recordPracticeSession, state.prefs.sound]);

  // Focus input in running phase
  useEffect(() => {
    if (phase === 'running' && !showKeypad) {
      inputRef.current?.focus();
    }
  }, [phase, showKeypad]);

  // Timer loop (countdown if timed, elapsed seconds if untimed)
  useEffect(() => {
    if (phase !== 'running' && phase !== 'revealed') return;
    let rafId = 0;
    const totalMs = setupRef.current.durationSeconds * 1000;

    const tick = () => {
      const elapsed = performance.now() - runStartPerfRef.current;
      if (setupRef.current.timed) {
        const left = Math.max(0, totalMs - elapsed);
        setRemainingMs(left);
        if (left <= 0) {
          finishSession();
          return;
        }
      } else {
        setElapsedSec(Math.floor(elapsed / 1000));
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, finishSession]);

  useRunControls(capture, {
    prefs: state.prefs, launch: activeLaunch, active: phase === 'running',
    restart: () => beginPractice(setupRef.current, mulSwitcher), finish: finishSession,
    deadline: setup.timed ? setup.durationSeconds * 1000 : undefined,
  }, problem);

  const commitAttempt = useCallback(
    (
      targetProblem: TrickProblem,
      hintsUsed: number,
      revealed: boolean,
      elapsedMs: number,
    ) => {
      capture.commit(revealed, elapsedMs);
      const prevRec = localMasteryRef.current[targetProblem.trickId];
      if (!initialPctByTrickRef.current.has(targetProblem.trickId)) {
        initialPctByTrickRef.current.set(
          targetProblem.trickId,
          computeMasteryPercent(prevRec),
        );
      }

      const trickDef = TRICKS_BY_ID[targetProblem.trickId];
      const nextRec = recordTrickAttempt(prevRec, {
        hintsUsed,
        revealed,
        elapsedMs,
        targetMs: trickDef.targetMs,
        timestampIso: new Date().toISOString(),
      });

      localMasteryRef.current = {
        ...localMasteryRef.current,
        [targetProblem.trickId]: nextRec,
      };
      updateTrickMastery(targetProblem.trickId, nextRec);

      sessionStatsRef.current.attempted += 1;
      sessionStatsRef.current.hints += hintsUsed;
      if (revealed) {
        sessionStatsRef.current.reveals += 1;
      } else {
        sessionStatsRef.current.solved += 1;
        if (hintsUsed === 0) {
          sessionStatsRef.current.clean += 1;
          sessionStatsRef.current.cleanMsSum += elapsedMs;
        }
      }

      return computeMasteryPercent(nextRec);
    },
    [capture, updateTrickMastery],
  );

  const triggerHint = useCallback(() => {
    if (phase !== 'running' || !problem) return;
    if (hintsShown >= problem.hintSteps.length) return;
    capture.hint();
    soundEngine.playHint(state.prefs.sound);
    setHintsShown((prev) => Math.min(problem.hintSteps.length, prev + 1));
  }, [capture, phase, problem, hintsShown, state.prefs.sound]);

  const triggerReveal = useCallback(() => {
    if (phase !== 'running' || !problem) return;
    const elapsedMs = Math.max(1, performance.now() - problemStartPerfRef.current);
    const pct = commitAttempt(problem, hintsShown, true, elapsedMs);
    soundEngine.playHint(state.prefs.sound);
    setRevealRecord({ problem, masteryPercent: pct });
    setPhase('revealed');
  }, [phase, problem, hintsShown, commitAttempt, state.prefs.sound]);

  const advanceAfterReveal = useCallback(() => {
    if (phase !== 'revealed' || !revealRecord) return;
    const next = drawNextProblem(setupRef.current.scope, revealRecord.problem.display);
    problemStartPerfRef.current = performance.now();
    setProblem(next);
    setBuffer('');
    setHintsShown(0);
    setRevealRecord(null);
    setPhase('running');
  }, [phase, revealRecord, drawNextProblem]);

  const applyBufferInput = useCallback(
    (nextRaw: string, clear = false) => {
      if (phase !== 'running' || !problem || finishingRef.current) return;
      const { buffer: nextBuf, matched } = evaluateAnswerBuffer(nextRaw, problem.answer);
      if (!capture.input(nextBuf, problem.answer, clear)) return;
      if (matched) {
        const now = performance.now();
        const elapsedMs = Math.max(1, now - problemStartPerfRef.current);
        const nextPct = commitAttempt(problem, hintsShown, false, elapsedMs);
        if (!state.prefs.studio.blind) soundEngine.playSolve(state.prefs.sound);

        const trickDef = TRICKS_BY_ID[problem.trickId];
        setFlashInfo({
          trickTitle: trickDef.title,
          elapsedMs: Math.round(elapsedMs),
          masteryPercent: nextPct,
          stepSummary: problem.hintSteps[0] ?? trickDef.shortFormula,
        });
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
        }
        const reducedMotion = document.documentElement.dataset.reducedMotion === 'true';
        if (!reducedMotion) {
          flashTimerRef.current = window.setTimeout(() => {
            setFlashInfo(null);
          }, 850);
        }

        const nextProblem = drawNextProblem(setupRef.current.scope, problem.display);
        problemStartPerfRef.current = now;
        setSolvedCount(sessionStatsRef.current.solved);
        setBuffer('');
        setHintsShown(0);
        setProblem(nextProblem);
      } else {
        if (nextBuf.length > buffer.length) {
          soundEngine.playKey(state.prefs.sound);
        }
        setBuffer(nextBuf);
      }
    },
    [
      phase,
      problem,
      hintsShown,
      buffer.length,
      capture,
      state.prefs.studio.blind,
      commitAttempt,
      drawNextProblem,
      state.prefs.sound,
    ],
  );

  // Switch between the 3 multiplication families in-flight when launched from × slowest-op
  const switchMulFamily = (familyId: TrickFamilyId) => {
    const nextSetup: PracticeSetup = {
      ...setup,
      scope: { kind: 'family', familyId },
    };
    setSetup(nextSetup);
    updatePrefs({ lastPracticeSetup: nextSetup });
    const nextProblem = drawNextProblem(nextSetup.scope, problem?.display);
    problemStartPerfRef.current = performance.now();
    setProblem(nextProblem);
    setBuffer('');
    setHintsShown(0);
    setRevealRecord(null);
    setPhase('running');
  };

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // Keyboard handling
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || document.querySelector('dialog[open], [role="dialog"]')) return;
      if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLElement && e.target.closest('button, a') && isKeyboardNavigating(e.target)) return;
      const target = e.target as HTMLElement | null;
      const isOtherInput =
        target !== null &&
        target !== inputRef.current &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isOtherInput) return;

      if (phase === 'setup' || phase === 'summary') {
        if (e.key === 'Enter') {
          e.preventDefault();
          beginPractice(setupRef.current, mulSwitcher);
        }
        return;
      }

      if (phase === 'revealed') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          advanceAfterReveal();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finishSession();
        }
        return;
      }

      if (phase === 'running') {
        if (e.key === 'Escape') {
          e.preventDefault();
          finishSession();
          return;
        }
        const lower = e.key.toLowerCase();
        if (lower === 'h') {
          e.preventDefault();
          triggerHint();
          return;
        }
        if (lower === 'r' || e.key === ' ') {
          e.preventDefault();
          triggerReveal();
          return;
        }
        if (document.activeElement !== inputRef.current || showKeypad) {
          if (/^[0-9]$/.test(e.key)) {
            e.preventDefault();
            applyBufferInput(buffer + e.key);
            if (!showKeypad) inputRef.current?.focus();
          } else if (e.key === 'Backspace') {
            e.preventDefault();
            applyBufferInput(buffer.slice(0, -1));
            if (!showKeypad) inputRef.current?.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    mulSwitcher,
    beginPractice,
    advanceAfterReveal,
    finishSession,
    triggerHint,
    triggerReveal,
    applyBufferInput,
    buffer,
    showKeypad,
  ]);

  const filteredTricks = useMemo(() => {
    const q = trickFilter.trim().toLowerCase();
    if (!q) return ALL_TRICKS;
    return ALL_TRICKS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        TRICK_FAMILIES_BY_ID[t.familyId].title.toLowerCase().includes(q),
    );
  }, [trickFilter]);

  const scopePool = useMemo(() => getTricksForScope(setup.scope), [setup.scope]);
  const scopeStats = useMemo(() => {
    if (scopePool.length === 0) return { avgPct: 0, masteredCount: 0 };
    let totalPct = 0;
    let masteredCount = 0;
    for (const trick of scopePool) {
      const pct = computeMasteryPercent(state.mastery[trick.id]);
      totalPct += pct;
      if (pct >= MASTERED_THRESHOLD) masteredCount += 1;
    }
    return {
      avgPct: Math.round(totalPct / scopePool.length),
      masteredCount,
    };
  }, [scopePool, state.mastery]);

  const marqueeSource = useMemo(() => {
    if (setup.scope.kind === 'all') return ALL_TRICKS;
    const base = scopePool;
    const targetLen = 24;
    const repeated = [...base];
    while (repeated.length < targetLen) {
      repeated.push(...base);
    }
    return repeated;
  }, [setup.scope.kind, scopePool]);

  if ((phase === 'running' || phase === 'revealed') && problem) {
    const totalMs = setup.durationSeconds * 1000;
    const progressPct = setup.timed
      ? Math.max(0, Math.min(100, (remainingMs / totalMs) * 100))
      : 100;
    const remainingSec = Math.ceil(remainingMs / 1000);
    const activeSec = setup.timed ? remainingSec : elapsedSec;
    const clock = `${Math.floor(activeSec / 60)}:${String(activeSec % 60).padStart(2, '0')}`;
    const kbd =
      'rounded-md border border-border bg-surface px-2 py-0.5 font-mono text-xs text-muted';

    return (
      <section
        data-running=""
        aria-label="Active Practice"
        className={`flex flex-col overflow-hidden ${
          zen ? 'fixed inset-0 z-30 bg-bg' : 'min-h-0 w-full flex-1'
        }`}
      >
        {/* Hairline progress bar across the very top */}
        <div data-hud-bar={setup.timed ? 'timed' : 'untimed'} className="h-[2px] w-full shrink-0 bg-surface-2">
          <div
            className="h-full bg-accent"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>

        <LiveMetrics zen={zen} capture={capture} />
        {zen && (
          <div className="flex justify-end px-4 pt-3">
            <button
              type="button"
              onClick={onExitZen}
              className="rounded border border-border bg-surface px-2.5 py-1 font-mono text-xs text-muted opacity-70 hover:opacity-100"
            >
              Exit Zen (Z)
            </button>
          </div>
        )}

        {/* Full-width top HUD */}
        {!zen && (
          <div className="stage-px w-full shrink-0 space-y-2 pt-2 pb-1 sm:pt-5">
            {mulSwitcher && (
              <div
                data-testid="mul-family-switcher"
                className="flex flex-wrap items-center justify-center gap-1.5"
              >
                {MUL_FAMILIES.map((famId) => {
                  const active =
                    setup.scope.kind === 'family' && setup.scope.familyId === famId;
                  return (
                    <button
                      key={famId}
                      type="button"
                      onClick={() => switchMulFamily(famId)}
                      aria-pressed={active}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-accent bg-accent text-accent-fg'
                          : 'border-border bg-surface-2 text-muted hover:text-text'
                      }`}
                    >
                      {TRICK_FAMILIES_BY_ID[famId].title}
                    </button>
                  );
                })}
              </div>
            )}

            <div data-hud="" className="flex items-end justify-between gap-3">
              <div data-hud-time="">
                <div className="text-xs font-medium uppercase tracking-wider text-muted">
                  {setup.timed ? 'Time' : 'Elapsed'}
                </div>
                <div
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums sm:text-3xl ${
                    setup.timed && remainingSec <= 10 ? 'text-danger' : 'text-text'
                  }`}
                >
                  {clock}
                </div>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <span
                  data-testid="trick-hidden-badge"
                  className="rounded-full border border-border bg-surface px-3 py-1 font-mono text-[11px] text-muted"
                >
                  {phase === 'revealed' && revealRecord
                    ? TRICKS_BY_ID[revealRecord.problem.trickId].title
                    : 'Trick hidden until solved'}
                </span>
                {showKeypad && (
                  <button
                    type="button"
                    onClick={finishSession}
                    className="rounded border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted hover:text-text"
                  >
                    End Session
                  </button>
                )}
              </div>

              <div data-hud-score="" className="text-right">
                <div className="text-xs font-medium uppercase tracking-wider text-muted">
                  Solved
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-text sm:text-3xl">
                  {solvedCount}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Centered run column */}
        <div className="flex min-h-0 flex-1 items-center justify-center px-4 sm:px-6">
          <div className="w-full max-w-[40rem]">

            {phase === 'revealed' && revealRecord ? (
              <div
                data-testid="practice-reveal-card"
                className="mx-auto mt-8 w-full max-w-md rounded-xl border border-accent bg-surface p-5"
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                      {TRICK_FAMILIES_BY_ID[revealRecord.problem.familyId].title}
                    </span>
                    <h2 className="text-base font-bold text-text">
                      {TRICKS_BY_ID[revealRecord.problem.trickId].title}
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-muted">
                    Mastery {revealRecord.masteryPercent}%
                  </span>
                </div>

                <div className="mt-3 font-mono text-2xl font-bold tabular-nums text-text">
                  <MathPrompt text={revealRecord.problem.display} /> ={' '}
                  <span className="text-accent">{revealRecord.problem.answer}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {TRICKS_BY_ID[revealRecord.problem.trickId].cue}
                </p>

                <ol className="mt-3 list-decimal space-y-1 pl-4 text-xs text-text">
                  {revealRecord.problem.hintSteps.map((step, i) => (
                    <li key={i}><MathText text={step} /></li>
                  ))}
                </ol>

                <button
                  type="button"
                  onClick={advanceAfterReveal}
                  className="mt-4 w-full rounded-md bg-accent py-2 text-xs font-semibold text-accent-fg"
                >
                  Next Problem (Space / Enter)
                </button>
              </div>
            ) : (
              <>
                {/* Non-blocking post-solve flash pill */}
                <div className="mt-4 flex min-h-8 items-center justify-center sm:mt-8">
                  {flashInfo && (
                    <div
                      data-testid="post-solve-flash"
                      className="rounded-full border border-success/50 bg-surface-2 px-3 py-1 text-xs text-text"
                    >
                      <span className="font-semibold text-success">
                        {flashInfo.trickTitle}
                      </span>
                      <span className="mx-1.5 text-muted">•</span>
                      <span className="font-mono tabular-nums">{flashInfo.elapsedMs}ms</span>
                      <span className="mx-1.5 text-muted">•</span>
                      <span className="font-mono tabular-nums text-accent">
                        {flashInfo.masteryPercent}%
                      </span>
                    </div>
                  )}
                </div>

                {/* Prompt (fixed height for zero layout shift) */}
                <div className="mt-2 flex h-20 items-center justify-center sm:mt-4 sm:h-24">
                  <div
                    key={`${problem.display}-${solvedCount}`}
                    data-testid="practice-problem-display"
                    className="lp-pop whitespace-nowrap font-mono text-4xl font-semibold tracking-tight tabular-nums text-text sm:text-7xl"
                  >
                    <MathPrompt text={problem.display} />
                  </div>
                </div>

                {/* Underlined answer slot matching Sprint */}
                <div className="mx-auto mt-3 w-full max-w-[20rem] sm:mt-6">
                  <label htmlFor="practice-answer-input" className="sr-only">
                    Answer
                  </label>
                  <AnswerSlot value={buffer}>
                    <input
                      ref={inputRef}
                      id="practice-answer-input"
                      data-testid="answer-input"
                      type="text"
                      inputMode={showKeypad ? 'none' : 'numeric'}
                      readOnly={showKeypad}
                      autoComplete="off"
                      aria-label="Practice arithmetic answer"
                      placeholder="?"
                      value={buffer}
                      onChange={(e) => applyBufferInput(e.target.value)}
                      className="h-16 w-full border-0 border-b-2 border-border bg-transparent text-center font-mono text-4xl font-semibold tabular-nums text-text caret-accent placeholder:text-muted/40 focus:border-accent focus:outline-none sm:h-20 sm:text-5xl"
                    />
                  </AnswerSlot>
                </div>

                {hintsShown > 0 && (
                  <ol
                    data-testid="practice-hints-list"
                    aria-live="polite"
                    className="mx-auto mt-4 w-full max-w-md space-y-1 rounded-lg border border-border bg-surface p-3 text-xs text-text"
                  >
                    {problem.hintSteps.slice(0, hintsShown).map((step, i) => (
                      <li key={i}>
                        <span className="mr-1.5 font-mono text-accent">{i + 1}.</span>
                        <MathText text={step} />
                      </li>
                    ))}
                  </ol>
                )}

                {!zen && !showKeypad && (
                  <div className="mt-10 flex flex-col items-center gap-4 text-sm text-muted">
                    <div data-focus-help="" className="flex flex-wrap items-center justify-center gap-2">
                      <kbd className={kbd}>H</kbd>
                      <span>hint ({problem.hintSteps.length - hintsShown})</span>
                      <span className="px-1">·</span>
                      <kbd className={kbd}>R</kbd>
                      <span>reveal</span>
                      <span className="px-1">·</span>
                      <kbd className={kbd}>{state.prefs.studio.restartKey === 'escape' ? 'Tab + Enter' : 'Esc'}</kbd>
                      <span>end session</span>
                    </div>
                    <div className="flex items-center gap-6">
                      <button
                        type="button"
                        disabled={hintsShown >= problem.hintSteps.length}
                        onClick={triggerHint}
                        className="rounded px-1 py-0.5 hover:text-text disabled:opacity-40"
                      >
                        Hint ({problem.hintSteps.length - hintsShown} left)
                      </button>
                      <button
                        type="button"
                        onClick={triggerReveal}
                        className="rounded px-1 py-0.5 hover:text-text"
                      >
                        Reveal &amp; Next
                      </button>
                      <button
                        type="button"
                        onClick={finishSession}
                        className="rounded px-1 py-0.5 hover:text-text"
                      >
                        End Session
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {showKeypad && phase === 'running' && (
          <NumericKeypad
            onDigit={(digit) => applyBufferInput(buffer + digit)}
            onBackspace={() => applyBufferInput(buffer.slice(0, -1))}
            onClear={() => applyBufferInput('', true)}
            practiceActions={{
              onHint: triggerHint,
              onReveal: triggerReveal,
              hintsRemaining: problem.hintSteps.length - hintsShown,
            }}
          />
        )}
      </section>
    );
  }

  if (phase === 'summary' && summaryData) {
    return (
      <section
        aria-label="Practice Summary"
        className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10"
      >
        <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <div className="border-b border-border pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {formatScopeLabel(setup.scope, setup.timed, setup.durationSeconds)}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-text">Practice Summary</h1>
          </div>
          <RunResults runId={summaryData.runId} reason={capture.failure} />

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Solved</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-text">
                {summaryData.solvedCount}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Clean Solves</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-success">
                {summaryData.cleanCount}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Hints / Reveals</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-text">
                {summaryData.hintsUsed} / {summaryData.reveals}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Avg Clean</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-text">
                {summaryData.avgCleanMs > 0 ? `${summaryData.avgCleanMs}ms` : '—'}
              </div>
            </div>
          </div>

          <div className="mt-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Mastery Progress
            </h2>
            <ul
              data-testid="mastery-deltas-list"
              className="mt-2 divide-y divide-border rounded-lg border border-border bg-bg"
            >
              {summaryData.deltas.map((d) => {
                const diff = d.afterPct - d.beforePct;
                return (
                  <li
                    key={d.trickId}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-text">
                      {TRICKS_BY_ID[d.trickId].title}
                    </span>
                    <span className="font-mono tabular-nums">
                      {d.beforePct}% → <strong className="text-accent">{d.afterPct}%</strong>
                      {diff !== 0 && (
                        <span
                          className={`ml-1.5 ${diff > 0 ? 'text-success' : 'text-warn'}`}
                        >
                          ({diff > 0 ? `+${diff}%` : `${diff}%`})
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => beginPractice(setup, mulSwitcher)}
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-fg"
            >
              Practice Again (Enter)
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="rounded-md border border-border bg-surface-2 px-4 py-2 text-sm font-medium text-text hover:border-accent"
            >
              Change Scope
            </button>
            {onOpenInLibrary && (
              <button
                type="button"
                onClick={onOpenInLibrary}
                className="rounded-md border border-border bg-surface-2 px-4 py-2 text-sm font-medium text-text hover:border-accent"
              >
                Open Library
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  // Setup Phase — Replicates Sprint Protocol UI
  const protocolSummary = formatScopeLabel(
    setup.scope,
    setup.timed,
    setup.durationSeconds,
  )
    .replace(/^Practice • /, '')
    .replaceAll('•', '·');

  return (
    <section
      aria-label="Practice Setup"
      className="flex w-full flex-1 flex-col overflow-x-clip"
    >
      <div className="stage-px flex w-full flex-1 flex-col py-6">
        {/* Compact Protocol Control Bar */}
        <div className="mb-4">
          <div className="mx-auto w-full max-w-2xl">
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2">
              {/* Session Timing Pills */}
              <div
                className="flex items-center gap-0.5"
                role="group"
                aria-label="Session timing"
              >
                <button
                  type="button"
                  aria-pressed={!setup.timed}
                  onClick={() => setSetup((s) => ({ ...s, timed: false }))}
                  className={`relative rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                    !setup.timed ? 'text-accent' : 'text-muted hover:text-text'
                  }`}
                >
                  {!setup.timed && (
                    <span className="absolute inset-0 rounded-md bg-surface-2" />
                  )}
                  <span className="relative z-10">Untimed</span>
                </button>
                {(
                  [30, 60, 120, 180, 300] as const satisfies readonly SprintDurationSeconds[]
                ).map((sec) => {
                  const selected = setup.timed && setup.durationSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setSetup((s) => ({ ...s, timed: true, durationSeconds: sec }))
                      }
                      className={`relative rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors ${
                        selected ? 'text-accent' : 'text-muted hover:text-text'
                      }`}
                    >
                      {selected && (
                        <span className="absolute inset-0 rounded-md bg-surface-2" />
                      )}
                      <span className="relative z-10">{sec}s</span>
                    </button>
                  );
                })}
              </div>

              <span
                className="hidden h-4 w-px bg-border sm:inline-block"
                aria-hidden="true"
              />

              {/* Scope Mode Pills + Target Drawer Toggle */}
              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Practice scope"
              >
                {(
                  [
                    ['all', 'Mixed'],
                    ['family', 'Family'],
                    ['trick', 'Single'],
                  ] as const
                ).map(([kind, label]) => {
                  const active = setup.scope.kind === kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (kind === 'all') {
                          setSetup((s) => ({ ...s, scope: { kind: 'all' } }));
                          setShowScopeDrawer(false);
                        } else if (kind === 'family') {
                          setSetup((s) => ({
                            ...s,
                            scope: {
                              kind: 'family',
                              familyId:
                                s.scope.kind === 'family'
                                  ? s.scope.familyId
                                  : 'addition',
                            },
                          }));
                          setShowScopeDrawer(true);
                        } else {
                          setSetup((s) => ({
                            ...s,
                            scope: {
                              kind: 'trick',
                              trickId:
                                s.scope.kind === 'trick'
                                  ? s.scope.trickId
                                  : ALL_TRICKS[0]!.id,
                            },
                          }));
                          setShowScopeDrawer(true);
                        }
                      }}
                      className={`relative rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-surface-2 text-text'
                          : 'text-muted hover:text-text'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <span
                className="hidden h-4 w-px bg-border sm:inline-block"
                aria-hidden="true"
              />

              <button
                type="button"
                aria-expanded={showScopeDrawer}
                onClick={() => setShowScopeDrawer((v) => !v)}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:text-text"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <line x1="21" x2="14" y1="4" y2="4" />
                  <line x1="10" x2="3" y1="4" y2="4" />
                  <line x1="21" x2="12" y1="12" y2="12" />
                  <line x1="8" x2="3" y1="12" y2="12" />
                  <line x1="21" x2="16" y1="20" y2="20" />
                  <line x1="12" x2="3" y1="20" y2="20" />
                  <line x1="14" x2="14" y1="2" y2="6" />
                  <line x1="8" x2="8" y1="10" y2="14" />
                  <line x1="16" x2="16" y1="18" y2="22" />
                </svg>
                <span>Target</span>
                <span className="max-w-[9rem] truncate rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                  {formatScopeBadge(setup.scope)}
                </span>
              </button>
            </div>

            {/* Expandable Family / Single-Trick Picker Drawer */}
            {showScopeDrawer && (
              <div className="mt-2.5 space-y-3 rounded-xl border border-border bg-surface p-3.5 text-xs shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-wider text-muted">
                    {setup.scope.kind === 'trick'
                      ? `Select Single Technique (${ALL_TRICKS.length})`
                      : 'Select Technique Family (6)'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSetup((s) => ({
                          ...s,
                          scope: {
                            kind: 'family',
                            familyId:
                              s.scope.kind === 'family' ? s.scope.familyId : 'addition',
                          },
                        }))
                      }
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        setup.scope.kind === 'family'
                          ? 'border-accent bg-surface-2 text-accent'
                          : 'border-border bg-bg text-muted hover:text-text'
                      }`}
                    >
                      6 Families
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSetup((s) => ({
                          ...s,
                          scope: {
                            kind: 'trick',
                            trickId:
                              s.scope.kind === 'trick'
                                ? s.scope.trickId
                                : ALL_TRICKS[0]!.id,
                          },
                        }))
                      }
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        setup.scope.kind === 'trick'
                          ? 'border-accent bg-surface-2 text-accent'
                          : 'border-border bg-bg text-muted hover:text-text'
                      }`}
                    >
                      {ALL_TRICKS.length} Tricks
                    </button>
                  </div>
                </div>

                {setup.scope.kind === 'trick' ? (
                  <div className="space-y-2">
                    <label htmlFor="practice-trick-filter" className="sr-only">
                      Filter tricks
                    </label>
                    <input
                      id="practice-trick-filter"
                      type="search"
                      value={trickFilter}
                      onChange={(e) => setTrickFilter(e.target.value)}
                      placeholder={`Filter ${ALL_TRICKS.length} tricks...`}
                      className="w-full rounded-md border border-border bg-bg px-3 py-1.5 text-xs text-text placeholder:text-muted focus:border-accent focus:outline-none"
                    />
                    <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border bg-bg">
                      {filteredTricks.map((t) => {
                        const selected =
                          setup.scope.kind === 'trick' && setup.scope.trickId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSetup((s) => ({
                                ...s,
                                scope: { kind: 'trick', trickId: t.id },
                              }));
                            }}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                              selected
                                ? 'bg-surface-2 font-semibold text-accent'
                                : 'text-text hover:bg-surface-2'
                            }`}
                          >
                            <span>{t.title}</span>
                            <span className="font-mono text-[11px] text-muted">
                              {computeMasteryPercent(state.mastery[t.id])}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {TRICK_FAMILIES.map((fam) => {
                      const selected =
                        setup.scope.kind === 'family' && setup.scope.familyId === fam.id;
                      const familyTricks = getTricksForScope({
                        kind: 'family',
                        familyId: fam.id,
                      });
                      const avgPct = Math.round(
                        familyTricks.reduce(
                          (acc, t) => acc + computeMasteryPercent(state.mastery[t.id]),
                          0,
                        ) / familyTricks.length,
                      );
                      return (
                        <button
                          key={fam.id}
                          type="button"
                          onClick={() =>
                            setSetup((s) => ({
                              ...s,
                              scope: { kind: 'family', familyId: fam.id },
                            }))
                          }
                          aria-pressed={selected}
                          className={`rounded-md border p-2.5 text-left text-xs transition-colors ${
                            selected
                              ? 'border-accent bg-surface-2 font-semibold text-text'
                              : 'border-border bg-bg text-muted hover:border-accent/50 hover:text-text'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-accent">
                              {fam.operationSymbol}
                            </span>
                            <span className="font-mono text-[11px]">{avgPct}%</span>
                          </div>
                          <div className="mt-1 text-text">{fam.title}</div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Centered Practice Protocol Hero & Dual Marquee */}
        <div className="relative flex w-full flex-1 flex-col items-center justify-center">
          <div className="flex w-full flex-col items-center pb-10 pt-6">
            <div className="w-full">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-semibold text-accent">
                  00
                </span>
                <span className="overflow-hidden">
                  <span className="block whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                    Practice Protocol
                  </span>
                </span>
                <span className="relative h-px flex-1 overflow-hidden">
                  <span className="stats-rule absolute inset-0 origin-left bg-border" />
                </span>
                <span className="whitespace-nowrap font-mono text-[11px] text-muted">
                  {protocolSummary} · Adaptive
                </span>
              </div>
            </div>

            <div className="mt-10 flex w-full max-w-3xl flex-col items-center text-center sm:mt-14">
              <h1 className="lp-rise text-4xl font-semibold tracking-tight text-text sm:text-6xl">
                Pattern-first mastery.
              </h1>
              <p
                className="lp-rise mt-2 text-2xl font-medium tracking-tight text-muted sm:text-4xl"
                style={{ '--delay': '0.06s' } as CSSProperties}
              >
                Spot the cue. Unlock the shortcut.
              </p>
              <div
                className="lp-rise mt-6 max-w-md"
                style={{ '--delay': '0.12s' } as CSSProperties}
              >
                <p className="text-sm leading-relaxed text-muted">
                  Trick names stay hidden until you solve. Step through dynamic hints with
                  H, inspect full breakdowns with R, and let adaptive weighting target your
                  weakest patterns.
                </p>
              </div>

              <div
                className="lp-rise mt-9"
                style={{ '--delay': '0.18s' } as CSSProperties}
              >
                <button
                  type="button"
                  onClick={() => beginPractice(setup, mulSwitcher)}
                  className="group relative inline-flex items-center gap-3 overflow-hidden rounded-lg bg-accent px-7 py-3.5 text-sm font-semibold text-accent-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <span>Start Practice</span>
                  <span
                    className="relative flex h-4 w-4 overflow-hidden"
                    aria-hidden="true"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="absolute h-4 w-4 transition-transform duration-300 group-hover:translate-x-5"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="absolute h-4 w-4 -translate-x-5 transition-transform duration-300 group-hover:translate-x-0"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </span>
                </button>
              </div>

              <div
                className="lp-rise mt-6"
                style={{ '--delay': '0.24s' } as CSSProperties}
              >
                <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted">
                  <span>
                    Press{' '}
                    <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-text">
                      Enter
                    </kbd>{' '}
                    to start
                  </span>
                  <span className="text-muted">•</span>
                  <span>
                    <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-text">
                      H
                    </kbd>{' '}
                    step hints
                  </span>
                  <span className="text-muted">•</span>
                  <span className="font-mono tabular-nums">
                    Scope Mastery:{' '}
                    <span className="font-semibold text-text">
                      {scopeStats.avgPct}%
                    </span>{' '}
                    ({scopeStats.masteredCount}/{scopePool.length})
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-bleed Dual Counter-Scrolling Worked Equations & Cue/Formula Marquees */}
      <div
        aria-hidden="true"
        data-testid="practice-protocol-marquee"
        className="lp-marquee-wrap mt-auto w-full select-none pb-2"
      >
        <div className="border-y border-border bg-surface/40 py-4">
          <div className="stats-marquee-mask overflow-hidden">
            <div
              className="lp-marquee"
              data-reverse="false"
              style={{ '--dur': '105s' } as CSSProperties}
            >
              {[0, 1].map((copy) => (
                <div key={copy} className="flex shrink-0 items-center">
                  {marqueeSource.map((trick, idx) => {
                    const ex = trick.workedExamples[idx % 2] ?? trick.workedExamples[0];
                    return (
                      <span
                        key={`${copy}-${trick.id}-${idx}`}
                        className="flex shrink-0 items-center font-mono text-xl font-semibold tracking-tight sm:text-2xl"
                      >
                        <span className="whitespace-nowrap">
                          <span className="text-text"><MathPrompt text={ex.display} /></span>
                          <span className="mx-3 text-muted">=</span>
                          <span className="text-accent">{ex.answer}</span>
                        </span>
                        <span className="mx-6 text-muted">·</span>
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="border-b border-border py-2.5">
          <div className="stats-marquee-mask overflow-hidden">
            <div
              className="lp-marquee"
              data-reverse="true"
              style={{ '--dur': '135s' } as CSSProperties}
            >
              {[0, 1].map((copy) => (
                <div key={copy} className="flex shrink-0 items-center">
                  {marqueeSource.map((trick, idx) => (
                    <span
                      key={`${copy}-${trick.id}-${idx}`}
                      className="flex shrink-0 items-center font-mono text-[11px] uppercase tracking-[0.2em] text-muted"
                    >
                      <span className="whitespace-nowrap">{trick.title}</span>
                      <span className="mx-6 text-muted">—</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
