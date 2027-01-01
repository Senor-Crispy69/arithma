import { useCapture, useRunControls, type QuickLaunch } from '../hooks/useRunControls';
import { AnswerSlot } from '../components/AnswerSlot';
import { MathFormula, MathPrompt, MathText } from '../components/MathText';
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
import { AlgebraKeypad } from '../components/AlgebraKeypad';
import { evaluateFactoredAnswer } from '../engine/algebra/polynomial';
import {
  FACTORING_TOPICS,
  FACTORING_TOPICS_BY_ID,
  MARQUEE_FACTORING_SHOWCASE,
  generateFactoringProblem,
  getFactoringTopicsForScope,
  recordTopicAttempt,
} from '../engine/factoring';
import { computeMasteryPercent } from '../engine/mastery';
import { createRng, type Rng } from '../engine/rng';
import type {
  ContestDifficultyFilter,
  FactoringDurationSeconds,
  FactoringProblem,
  FactoringScope,
  FactoringSetup,
  FactoringTopicId,
  SessionRecord,
  TopicMasteryRecord,
} from '../engine/types';
import { useKeypadVisible } from '../hooks/useKeypadVisible';
import { useArithmaStore } from '../state/store';
import { readSeedFromUrl } from '../utils/seed';
import { isKeyboardNavigating } from '../utils/inputModality';
import { soundEngine } from '../utils/sound';

type FactoringPhase = 'setup' | 'running' | 'revealed' | 'summary';

interface FlashInfo {
  topicTitle: string;
  canonicalFactored: string;
  elapsedMs: number;
  masteryPercent: number;
}

interface FactoringDelta {
  topicId: FactoringTopicId;
  beforePct: number;
  afterPct: number;
}

interface FactoringSummaryData {
  runId: string;
  solvedCount: number;
  cleanCount: number;
  hintsUsed: number;
  reveals: number;
  avgCleanMs: number;
  deltas: FactoringDelta[];
}

const MASTERED_THRESHOLD = 80;

const DIFFICULTY_PILLS: readonly { id: ContestDifficultyFilter; label: string }[] = [
  { id: 'mixed', label: 'Mixed' },
  { id: 'early', label: 'Early' },
  { id: 'mid', label: 'Mid' },
  { id: 'late', label: 'Late' },
];

function formatDifficultyLabel(diff: ContestDifficultyFilter): string {
  if (diff === 'mixed') return 'All Tiers';
  if (diff === 'early') return 'Early';
  if (diff === 'mid') return 'Mid';
  return 'Late';
}

function formatFactoringConfigLabel(setup: FactoringSetup): string {
  const modeStr = setup.timed ? `${setup.durationSeconds}s` : 'Untimed';
  const targetStr =
    setup.scope.kind === 'all'
      ? 'All 7 Identities'
      : FACTORING_TOPICS_BY_ID[setup.scope.topicId].title;
  return `Factoring • ${targetStr} • ${formatDifficultyLabel(setup.difficulty)} • ${modeStr}`;
}

function formatScopeBadge(scope: FactoringScope): string {
  if (scope.kind === 'all') return 'All 7';
  return FACTORING_TOPICS_BY_ID[scope.topicId].title;
}

interface FactoringScreenProps {
  launch?: QuickLaunch;
  zen: boolean;
  onExitZen: () => void;
  onRunActiveChange: (active: boolean) => void;
}

export function FactoringScreen({
  launch,
  zen,
  onExitZen,
  onRunActiveChange,
}: FactoringScreenProps) {
  const {
    state,
    updatePrefs,
    updateFactoringMastery,
    recordPracticeSession,
  } = useArithmaStore();

  const capture = useCapture();
  const showKeypad = useKeypadVisible(state.prefs.keypad);

  const [setup, setSetup] = useState<FactoringSetup>(
    () => launch?.target.mode === 'factoring' ? launch.target.setup : state.prefs.lastFactoringSetup,
  );
  const [showTopicDrawer, setShowTopicDrawer] = useState(false);
  const [phase, setPhase] = useState<FactoringPhase>('setup');

  // Active session state
  const [problem, setProblem] = useState<FactoringProblem | null>(null);
  const [buffer, setBuffer] = useState('');
  const [hintsShown, setHintsShown] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [flashInfo, setFlashInfo] = useState<FlashInfo | null>(null);
  const [revealRecord, setRevealRecord] = useState<{
    problem: FactoringProblem;
    masteryPercent: number;
  } | null>(null);
  const [summaryData, setSummaryData] = useState<FactoringSummaryData | null>(null);

  const rngRef = useRef<Rng>(createRng(readSeedFromUrl()));
  const inputRef = useRef<HTMLInputElement | null>(null);
  const runStartPerfRef = useRef<number>(0);
  const problemStartPerfRef = useRef<number>(0);
  const startedAtIsoRef = useRef<string>('');
  const sessionRecentIdsRef = useRef<FactoringTopicId[]>([]);
  const localMasteryRef = useRef<
    Record<FactoringTopicId, TopicMasteryRecord<FactoringTopicId>>
  >(state.factoringMastery);
  const initialPctByTopicRef = useRef<Map<FactoringTopicId, number>>(new Map());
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
  const activeLaunch = launch?.target.mode === 'factoring' && launch.target.setup === setup ? launch : undefined;

  useEffect(() => {
    localMasteryRef.current = state.factoringMastery;
  }, [state.factoringMastery]);

  useLayoutEffect(() => {
    onRunActiveChange(phase === 'running' || phase === 'revealed');
  }, [phase, onRunActiveChange]);

  useEffect(() => () => onRunActiveChange(false), [onRunActiveChange]);

  const drawNextProblem = useCallback(
    (
      targetSetup: Pick<FactoringSetup, 'scope' | 'difficulty'>,
      prevPrompt?: string | null,
    ): FactoringProblem => {
      const next = generateFactoringProblem(
        targetSetup,
        localMasteryRef.current,
        sessionRecentIdsRef.current,
        rngRef.current,
        prevPrompt,
      );
      sessionRecentIdsRef.current = [
        next.topicId,
        ...sessionRecentIdsRef.current.slice(0, 5),
      ];
      return next;
    },
    [],
  );

  const beginFactoring = useCallback(
    (targetSetup: FactoringSetup) => {
      if (!activeLaunch?.drill) updatePrefs({ lastFactoringSetup: targetSetup });
      setSetup(targetSetup);

      rngRef.current = createRng(readSeedFromUrl());
      sessionRecentIdsRef.current = [];
      initialPctByTopicRef.current = new Map();
      sessionStatsRef.current = {
        attempted: 0,
        solved: 0,
        clean: 0,
        hints: 0,
        reveals: 0,
        cleanMsSum: 0,
      };
      finishingRef.current = false;

      const first = drawNextProblem(targetSetup, null);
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

    const deltas: FactoringDelta[] = [];
    for (const [topicId, beforePct] of initialPctByTopicRef.current.entries()) {
      const afterRec = localMasteryRef.current[topicId];
      const afterPct = afterRec ? computeMasteryPercent(afterRec) : beforePct;
      deltas.push({ topicId, beforePct, afterPct });
    }

    const sessionRecord: SessionRecord = {
      ...capture.snapshot(activeSetup.timed && durationMs < activeSetup.durationSeconds * 1000),
      id: `factoring-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: 'factoring',
      startedAt: startedAtIsoRef.current,
      durationMs,
      configLabel: formatFactoringConfigLabel(activeSetup),
      contestDifficulty: activeSetup.difficulty,
      contestTargetLabel: formatScopeBadge(activeSetup.scope),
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

  useEffect(() => {
    if (phase === 'running' && !showKeypad) {
      inputRef.current?.focus();
    }
  }, [phase, showKeypad]);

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
    restart: () => beginFactoring(setupRef.current), finish: finishSession,
    deadline: setup.timed ? setup.durationSeconds * 1000 : undefined,
  }, problem);

  const commitAttempt = useCallback(
    (
      targetProblem: FactoringProblem,
      hintsUsed: number,
      revealed: boolean,
      elapsedMs: number,
    ) => {
      capture.commit(revealed, elapsedMs);
      const prevRec = localMasteryRef.current[targetProblem.topicId];
      if (!initialPctByTopicRef.current.has(targetProblem.topicId)) {
        initialPctByTopicRef.current.set(
          targetProblem.topicId,
          computeMasteryPercent(prevRec),
        );
      }

      const topicMeta = FACTORING_TOPICS_BY_ID[targetProblem.topicId];
      const nextRec = recordTopicAttempt(prevRec, {
        hintsUsed,
        revealed,
        elapsedMs,
        targetMs: topicMeta.targetMs,
        timestampIso: new Date().toISOString(),
      });

      localMasteryRef.current = {
        ...localMasteryRef.current,
        [targetProblem.topicId]: nextRec,
      };
      updateFactoringMastery(targetProblem.topicId, nextRec);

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
    [capture, updateFactoringMastery],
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
    const next = drawNextProblem(setupRef.current, revealRecord.problem.promptDisplay);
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
      const { buffer: nextBuf, matched, validSyntax } = evaluateFactoredAnswer(
        nextRaw.slice(0, 256),
        problem.expectation,
      );
      if (!capture.input(nextBuf, validSyntax && !matched && nextBuf.endsWith(')') && nextBuf.split(')').length - 1 >= Math.max(2, problem.expectation.expectedFactorDegrees.length), clear)) return;
      if (matched) {
        const now = performance.now();
        const elapsedMs = Math.max(1, now - problemStartPerfRef.current);
        const nextPct = commitAttempt(problem, hintsShown, false, elapsedMs);
        if (!state.prefs.studio.blind) soundEngine.playSolve(state.prefs.sound);

        setFlashInfo({
          topicTitle: problem.topicTitle,
          canonicalFactored: problem.canonicalFactored,
          elapsedMs: Math.round(elapsedMs),
          masteryPercent: nextPct,
        });
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
        }
        const reducedMotion = document.documentElement.dataset.reducedMotion === 'true';
        if (!reducedMotion) {
          flashTimerRef.current = window.setTimeout(() => {
            setFlashInfo(null);
          }, 950);
        }

        const nextProblem = drawNextProblem(setupRef.current, problem.promptDisplay);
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

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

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
          beginFactoring(setupRef.current);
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
        if (lower === 'r') {
          e.preventDefault();
          triggerReveal();
          return;
        }
        if (document.activeElement !== inputRef.current || showKeypad) {
          if (/^[0-9xXyY+\-*^()]$/.test(e.key)) {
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
    beginFactoring,
    advanceAfterReveal,
    finishSession,
    triggerHint,
    triggerReveal,
    applyBufferInput,
    buffer,
    showKeypad,
  ]);

  const scopePool = useMemo(() => getFactoringTopicsForScope(setup.scope), [setup.scope]);
  const scopeStats = useMemo(() => {
    if (scopePool.length === 0) return { avgPct: 0, masteredCount: 0 };
    let totalPct = 0;
    let masteredCount = 0;
    for (const topic of scopePool) {
      const pct = computeMasteryPercent(state.factoringMastery[topic.id]);
      totalPct += pct;
      if (pct >= MASTERED_THRESHOLD) masteredCount += 1;
    }
    return {
      avgPct: Math.round(totalPct / scopePool.length),
      masteredCount,
    };
  }, [scopePool, state.factoringMastery]);

  const marqueeEquations = useMemo(() => {
    if (setup.scope.kind === 'all') return MARQUEE_FACTORING_SHOWCASE;
    const topicId = setup.scope.topicId;
    const matches = MARQUEE_FACTORING_SHOWCASE.filter((m) => m.topicId === topicId);
    const base = matches.length > 0 ? matches : MARQUEE_FACTORING_SHOWCASE;
    const out = [...base];
    while (out.length < 12) {
      out.push(...base);
    }
    return out;
  }, [setup.scope]);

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
        aria-label="Active Factoring"
        className={`flex flex-col overflow-hidden ${
          zen ? 'fixed inset-0 z-30 bg-bg' : 'min-h-0 w-full flex-1'
        }`}
      >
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
          <div data-hud="" className="stage-px flex w-full shrink-0 items-end justify-between gap-3 pt-2 pb-1 sm:pt-5">
            <div data-hud-time="">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">
                {setup.timed ? 'Time' : 'Elapsed'}
              </div>
              <div
                className={`mt-0.5 font-mono text-2xl font-semibold tabular-nums sm:text-3xl ${
                  setup.timed && remainingSec <= 10 ? 'text-danger' : 'text-text'
                }`}
              >
                {clock}
              </div>
            </div>

            <div className="flex flex-col items-center gap-1">
              <div className="flex items-center gap-1.5">
                <span className="rounded-full border border-accent/40 bg-surface-2 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                  {problem.tierBadge}
                </span>
                <span
                  data-testid="factoring-hidden-badge"
                  className="rounded-full border border-border bg-surface px-3 py-0.5 font-mono text-[11px] text-muted"
                >
                  {phase === 'revealed' && revealRecord
                    ? revealRecord.problem.topicTitle
                    : problem.expectation.kind === 'integer-product'
                      ? 'Factor into integers > 1 (e.g. 97*103)'
                      : 'Identity hidden until factored'}
                </span>
              </div>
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
              <div
                data-testid="factoring-solved-count"
                className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-text sm:text-3xl"
              >
                {solvedCount}
              </div>
            </div>
          </div>
        )}

        <div className="flex min-h-0 flex-1 items-center justify-center px-4 sm:px-6">
          <div className="w-full max-w-[44rem]">

            {phase === 'revealed' && revealRecord ? (
              <div
                data-testid="factoring-reveal-card"
                className="mx-auto mt-6 w-full max-w-lg rounded-xl border border-accent bg-surface p-5"
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                      {revealRecord.problem.tierBadge} Tier Identity
                    </span>
                    <h2 className="text-base font-bold text-text">
                      {revealRecord.problem.topicTitle}
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-muted">
                    Mastery {revealRecord.masteryPercent}%
                  </span>
                </div>

                <div className="mt-3 font-mono text-lg font-bold text-text sm:text-xl">
                  <MathFormula text={revealRecord.problem.promptDisplay} /> ={' '}
                  <span className="text-accent">
                    <MathFormula text={revealRecord.problem.canonicalFactored} />
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  <MathText text={FACTORING_TOPICS_BY_ID[revealRecord.problem.topicId].cue} />
                </p>

                <ol className="mt-3 list-decimal space-y-1 pl-4 text-xs text-text">
                  {revealRecord.problem.workedSteps.map((step, i) => (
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
                <div className="mt-2 flex min-h-7 items-center justify-center sm:mt-6">
                  {flashInfo && (
                    <div
                      data-testid="factoring-post-solve-flash"
                      className="rounded-full border border-success/50 bg-surface-2 px-3 py-1 text-xs text-text"
                    >
                      <span className="font-semibold text-success">
                        {flashInfo.topicTitle}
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

                <div className="mt-1 flex min-h-14 items-center justify-center sm:mt-3 sm:min-h-24">
                  <div
                    key={`${problem.id}-${solvedCount}`}
                    data-testid="factoring-problem-display"
                    className="lp-pop text-center font-mono text-2xl font-semibold tracking-tight text-text sm:text-5xl"
                  >
                    <MathPrompt text={problem.promptDisplay} />
                  </div>
                </div>

                <div className="mx-auto mt-2 w-full max-w-[28rem] sm:mt-5">
                  <label htmlFor="factoring-answer-input" className="sr-only">
                    Factored algebraic expression
                  </label>
                  <AnswerSlot value={buffer}>
                    <input
                      ref={inputRef}
                      id="factoring-answer-input"
                      data-testid="answer-input"
                      type="text"
                      inputMode={showKeypad ? 'none' : 'text'}
                      readOnly={showKeypad}
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder={
                        problem.expectation.kind === 'integer-product'
                          ? 'p * q'
                          : '(...)(...)'
                      }
                      value={buffer}
                      onChange={(e) => applyBufferInput(e.target.value)}
                      className="h-12 w-full border-0 border-b-2 border-border bg-transparent text-center font-mono text-xl font-semibold tabular-nums text-text caret-accent placeholder:text-muted/40 focus:border-accent focus:outline-none sm:h-16 sm:text-3xl"
                    />
                  </AnswerSlot>
                </div>

                {hintsShown > 0 && (
                  <ol
                    data-testid="factoring-hints-list"
                    aria-live="polite"
                    className="mx-auto mt-3 w-full max-w-lg space-y-1 rounded-lg border border-border bg-surface p-3 text-xs text-text"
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
                  <div className="mt-8 flex flex-col items-center gap-3 text-sm text-muted">
                    <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                      <span className="font-mono">
                        Type e.g. <strong className="text-text">(x-3)(x+7)</strong> or{' '}
                        <strong className="text-text">2x(x+5)</strong> — auto-submits when
                        fully factored
                      </span>
                    </div>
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
          <AlgebraKeypad
            onToken={(tok) => applyBufferInput(buffer + tok)}
            onBackspace={() => applyBufferInput(buffer.slice(0, -1))}
            onClear={() => applyBufferInput('', true)}
            actions={{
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
        aria-label="Factoring Summary"
        className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10"
      >
        <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <div className="border-b border-border pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {formatFactoringConfigLabel(setup)}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-text">Factoring Summary</h1>
          </div>
          <RunResults runId={summaryData.runId} reason={capture.failure} />

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Factored</div>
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
                {summaryData.avgCleanMs > 0
                  ? `${(summaryData.avgCleanMs / 1000).toFixed(2)}s`
                  : '—'}
              </div>
            </div>
          </div>

          <div className="mt-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Identity Mastery Progress
            </h2>
            <ul
              data-testid="factoring-mastery-deltas"
              className="mt-2 divide-y divide-border rounded-lg border border-border bg-bg"
            >
              {summaryData.deltas.map((d) => {
                const diff = d.afterPct - d.beforePct;
                return (
                  <li
                    key={d.topicId}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-text">
                      {FACTORING_TOPICS_BY_ID[d.topicId].title}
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
              onClick={() => beginFactoring(setup)}
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-fg"
            >
              Factor Again (Enter)
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="rounded-md border border-border bg-surface-2 px-4 py-2 text-sm font-medium text-text hover:border-accent"
            >
              Change Topic
            </button>
          </div>
        </div>
      </section>
    );
  }

  const protocolSummary = formatFactoringConfigLabel(setup)
    .replace(/^Factoring • /, '')
    .replaceAll('•', '·');

  return (
    <section
      aria-label="Factoring Setup"
      className="flex w-full flex-1 flex-col overflow-x-clip"
    >
      <div className="stage-px flex w-full flex-1 flex-col py-6">
        <div className="mb-4">
          <div className="mx-auto w-full max-w-3xl">
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2">
              <div
                className="flex items-center gap-0.5"
                role="group"
                aria-label="Factoring timing"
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
                  [60, 120, 180, 300] as const satisfies readonly FactoringDurationSeconds[]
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

              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Contest difficulty tier"
              >
                {DIFFICULTY_PILLS.map((pill) => {
                  const active = setup.difficulty === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSetup((s) => ({ ...s, difficulty: pill.id }))
                      }
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-surface-2 text-text'
                          : 'text-muted hover:text-text'
                      }`}
                    >
                      {pill.label}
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
                aria-expanded={showTopicDrawer}
                onClick={() => setShowTopicDrawer((v) => !v)}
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
                <span>Identity</span>
                <span className="max-w-[9rem] truncate rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                  {formatScopeBadge(setup.scope)}
                </span>
              </button>
            </div>

            {showTopicDrawer && (
              <div className="mt-2.5 space-y-3 rounded-xl border border-border bg-surface p-3.5 text-xs shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-wider text-muted">
                    Select Factoring Identity Family (7)
                  </span>
                  <button
                    type="button"
                    aria-pressed={setup.scope.kind === 'all'}
                    onClick={() =>
                      setSetup((s) => ({ ...s, scope: { kind: 'all' } }))
                    }
                    className={`rounded-md border px-2.5 py-0.5 text-[11px] font-medium ${
                      setup.scope.kind === 'all'
                        ? 'border-accent bg-surface-2 text-accent'
                        : 'border-border bg-bg text-muted hover:text-text'
                    }`}
                  >
                    Mix All 7 Identities
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {FACTORING_TOPICS.map((topic) => {
                    const selected =
                      setup.scope.kind === 'topic' &&
                      setup.scope.topicId === topic.id;
                    const pct = computeMasteryPercent(
                      state.factoringMastery[topic.id],
                    );
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setSetup((s) => ({
                            ...s,
                            scope: { kind: 'topic', topicId: topic.id },
                          }))
                        }
                        className={`rounded-md border p-2.5 text-left text-xs transition-colors ${
                          selected
                            ? 'border-accent bg-surface-2 font-semibold text-text'
                            : 'border-border bg-bg text-muted hover:border-accent/50 hover:text-text'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-accent">{topic.symbol}</span>
                          <span className="font-mono text-[11px]">{pct}%</span>
                        </div>
                        <div className="mt-1 font-medium text-text">{topic.title}</div>
                        <div className="mt-0.5 truncate font-mono text-[10px] text-muted">
                          <MathFormula text={topic.shortIdentity} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="relative flex w-full flex-1 flex-col items-center justify-center">
          <div className="flex w-full flex-col items-center pb-10 pt-6">
            <div className="w-full">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-semibold text-accent">
                  00
                </span>
                <span className="overflow-hidden">
                  <span className="block whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                    Factoring Protocol
                  </span>
                </span>
                <span className="relative h-px flex-1 overflow-hidden">
                  <span className="stats-rule absolute inset-0 origin-left bg-border" />
                </span>
                <span className="whitespace-nowrap font-mono text-[11px] text-muted">
                  {protocolSummary}
                </span>
              </div>
            </div>

            <div className="mt-10 flex w-full max-w-3xl flex-col items-center text-center sm:mt-14">
              <h1 className="lp-rise text-4xl font-semibold tracking-tight text-text sm:text-6xl">
                Symbolic pattern recognition.
              </h1>
              <p
                className="lp-rise mt-2 text-2xl font-medium tracking-tight text-muted sm:text-4xl"
                style={{ '--delay': '0.06s' } as CSSProperties}
              >
                Factor it cleanly. It locks right in.
              </p>
              <div
                className="lp-rise mt-6 max-w-md"
                style={{ '--delay': '0.12s' } as CSSProperties}
              >
                <p className="text-sm leading-relaxed text-muted">
                  Type any equivalent irreducible factorization in x and y — quadratics,
                  cubes, SFFT, or Sophie Germain quartics. Evaluated algebraically on
                  every keystroke with zero Enter key.
                </p>
              </div>

              <div
                className="lp-rise mt-9"
                style={{ '--delay': '0.18s' } as CSSProperties}
              >
                <button
                  type="button"
                  onClick={() => beginFactoring(setup)}
                  className="group relative inline-flex items-center gap-3 overflow-hidden rounded-lg bg-accent px-7 py-3.5 text-sm font-semibold text-accent-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <span>Start Factoring</span>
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
                    Identity Mastery:{' '}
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

      <div
        aria-hidden="true"
        data-testid="factoring-protocol-marquee"
        className="lp-marquee-wrap mt-auto w-full select-none pb-2"
      >
        <div className="border-y border-border bg-surface/40 py-4">
          <div className="stats-marquee-mask overflow-hidden">
            <div
              className="lp-marquee"
              data-reverse="false"
              style={{ '--dur': '95s' } as CSSProperties}
            >
              {[0, 1].map((copy) => (
                <div key={copy} className="flex shrink-0 items-center">
                  {marqueeEquations.map((item, idx) => (
                    <span
                      key={`${copy}-${item.topicId}-${idx}`}
                      className="flex shrink-0 items-center font-mono text-lg font-semibold tracking-tight sm:text-xl"
                    >
                      <span className="whitespace-nowrap">
                        <span className="text-text">{item.expanded}</span>
                        <span className="mx-3 text-muted">=</span>
                        <span className="text-accent">{item.factored}</span>
                      </span>
                      <span className="mx-6 text-muted">·</span>
                    </span>
                  ))}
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
              style={{ '--dur': '125s' } as CSSProperties}
            >
              {[0, 1].map((copy) => (
                <div key={copy} className="flex shrink-0 items-center">
                  {Array.from({ length: 4 }, () => FACTORING_TOPICS).flat().map((topic, idx) => (
                    <span
                      key={`${copy}-${topic.id}-${idx}`}
                      className="flex shrink-0 items-center font-mono text-[11px] uppercase tracking-[0.2em] text-muted"
                    >
                      <span className="whitespace-nowrap">{topic.title}</span>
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
