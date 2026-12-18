import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useCalxStore } from '../state/store';
import { readSeedFromUrl } from '../utils/seed';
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

function formatScopeLabel(scope: PracticeScope, timed: boolean, durationSeconds: number): string {
  const modeStr = timed ? `${durationSeconds}s` : 'Untimed';
  if (scope.kind === 'all') return `Practice • All 42 Tricks • ${modeStr}`;
  if (scope.kind === 'family') {
    return `Practice • ${TRICK_FAMILIES_BY_ID[scope.familyId].title} • ${modeStr}`;
  }
  return `Practice • ${TRICKS_BY_ID[scope.trickId].title} • ${modeStr}`;
}

interface PracticeScreenProps {
  zen: boolean;
  onExitZen: () => void;
  onRunActiveChange: (active: boolean) => void;
  onOpenInLibrary?: () => void;
}

export function PracticeScreen({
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
  } = useCalxStore();

  const showKeypad = useKeypadVisible(state.prefs.keypad);

  const [setup, setSetup] = useState<PracticeSetup>(() =>
    practiceLaunch ? practiceLaunch.setup : state.prefs.lastPracticeSetup,
  );
  const [mulSwitcher, setMulSwitcher] = useState<boolean>(
    () => practiceLaunch?.showMulFamilySwitcher ?? false,
  );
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

  useEffect(() => {
    localMasteryRef.current = state.mastery;
  }, [state.mastery]);

  useEffect(() => {
    onRunActiveChange(phase === 'running' || phase === 'revealed');
  }, [phase, onRunActiveChange]);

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
      updatePrefs({ lastPracticeSetup: targetSetup });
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
    [drawNextProblem, updatePrefs],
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

    if (stats.attempted === 0) {
      setPhase('setup');
      setProblem(null);
      setBuffer('');
      return;
    }

    const activeSetup = setupRef.current;
    const durationMs = activeSetup.timed
      ? activeSetup.durationSeconds * 1000
      : Math.max(1000, Math.round(performance.now() - runStartPerfRef.current));
    const avgCleanMs = stats.clean > 0 ? Math.round(stats.cleanMsSum / stats.clean) : 0;

    const deltas: PracticeSessionDelta[] = [];
    for (const [trickId, beforePct] of initialPctByTrickRef.current.entries()) {
      const afterRec = localMasteryRef.current[trickId];
      const afterPct = afterRec ? computeMasteryPercent(afterRec) : beforePct;
      deltas.push({ trickId, beforePct, afterPct });
    }

    const sessionRecord: SessionRecord = {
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
      solvedCount: stats.solved,
      cleanCount: stats.clean,
      hintsUsed: stats.hints,
      reveals: stats.reveals,
      avgCleanMs,
      deltas,
    });
    setPhase('summary');
  }, [recordPracticeSession, state.prefs.sound]);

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

  const commitAttempt = useCallback(
    (targetProblem: TrickProblem, hintsUsed: number, revealed: boolean, elapsedMs: number) => {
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
    [updateTrickMastery],
  );

  const triggerHint = useCallback(() => {
    if (phase !== 'running' || !problem) return;
    if (hintsShown >= problem.hintSteps.length) return;
    soundEngine.playHint(state.prefs.sound);
    setHintsShown((prev) => Math.min(problem.hintSteps.length, prev + 1));
  }, [phase, problem, hintsShown, state.prefs.sound]);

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
    (nextRaw: string) => {
      if (phase !== 'running' || !problem || finishingRef.current) return;
      const { buffer: nextBuf, matched } = evaluateAnswerBuffer(nextRaw, problem.answer);
      if (matched) {
        const now = performance.now();
        const elapsedMs = Math.max(1, now - problemStartPerfRef.current);
        const nextPct = commitAttempt(problem, hintsShown, false, elapsedMs);
        soundEngine.playSolve(state.prefs.sound);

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
    [phase, problem, hintsShown, buffer.length, commitAttempt, drawNextProblem, state.prefs.sound],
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
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isOtherInput =
        target !== null &&
        target !== inputRef.current &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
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
            setBuffer((prev) => prev.slice(0, -1));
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

  if ((phase === 'running' || phase === 'revealed') && problem) {
    const totalMs = setup.durationSeconds * 1000;
    const progressPct = setup.timed
      ? Math.max(0, Math.min(100, (remainingMs / totalMs) * 100))
      : 100;
    const remainingSec = Math.ceil(remainingMs / 1000);

    return (
      <section
        aria-label="Active Practice"
        className={`flex flex-col justify-between overflow-hidden ${
          zen ? 'fixed inset-0 z-30 bg-bg' : 'min-h-0 flex-1'
        }`}
      >
        <div>
          <div className="h-[3px] w-full bg-surface-2 overflow-hidden">
            <div className="h-full bg-accent" style={{ width: `${progressPct}%` }} />
          </div>

          {!zen ? (
            <div className="mx-auto max-w-2xl px-4 pt-3">
              {mulSwitcher && (
                <div
                  data-testid="mul-family-switcher"
                  className="mb-2 flex flex-wrap items-center gap-1.5"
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
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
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

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    data-testid="trick-hidden-badge"
                    className="rounded border border-border bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted"
                  >
                    {phase === 'revealed' && revealRecord
                      ? TRICKS_BY_ID[revealRecord.problem.trickId].title
                      : 'Trick hidden until solved'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs tabular-nums text-muted">
                    {setup.timed ? `${remainingSec}s` : `${elapsedSec}s`}
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-accent">
                    {solvedCount} solved
                  </span>
                  <button
                    type="button"
                    onClick={finishSession}
                    className="rounded border border-border bg-surface-2 px-2.5 py-1 text-xs font-medium text-text hover:border-accent"
                  >
                    End Session
                  </button>
                </div>
              </div>
            </div>
          ) : (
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
        </div>

        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4">
          {phase === 'revealed' && revealRecord ? (
            <div
              data-testid="practice-reveal-card"
              className="w-full max-w-md rounded-xl border border-accent bg-surface p-5"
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
                {revealRecord.problem.display} ={' '}
                <span className="text-accent">{revealRecord.problem.answer}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {TRICKS_BY_ID[revealRecord.problem.trickId].cue}
              </p>

              <ol className="mt-3 list-decimal space-y-1 pl-4 text-xs text-text">
                {revealRecord.problem.hintSteps.map((step, i) => (
                  <li key={i}>{step}</li>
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
              <div className="mb-2 flex min-h-8 items-center justify-center">
                {flashInfo && (
                  <div
                    data-testid="post-solve-flash"
                    className="rounded-full border border-success/50 bg-surface-2 px-3 py-1 text-xs text-text"
                  >
                    <span className="font-semibold text-success">{flashInfo.trickTitle}</span>
                    <span className="mx-1.5 text-muted">•</span>
                    <span className="font-mono tabular-nums">{flashInfo.elapsedMs}ms</span>
                    <span className="mx-1.5 text-muted">•</span>
                    <span className="font-mono tabular-nums text-accent">
                      {flashInfo.masteryPercent}%
                    </span>
                  </div>
                )}
              </div>

              <div className="flex h-20 items-center justify-center">
                <div
                  data-testid="practice-problem-display"
                  className="font-mono text-4xl font-bold tracking-tight tabular-nums text-text sm:text-5xl"
                >
                  {problem.display}
                </div>
              </div>

              <div className="mt-3 flex h-16 w-full max-w-[16rem] items-center justify-center">
                <label htmlFor="practice-answer-input" className="sr-only">
                  Answer
                </label>
                <input
                  ref={inputRef}
                  id="practice-answer-input"
                  data-testid="answer-input"
                  type="text"
                  inputMode={showKeypad ? 'none' : 'numeric'}
                  readOnly={showKeypad}
                  autoComplete="off"
                  aria-label="Practice arithmetic answer"
                  value={buffer}
                  onChange={(e) => applyBufferInput(e.target.value)}
                  className="h-14 w-full rounded-lg border-2 border-border bg-surface text-center font-mono text-3xl font-bold tabular-nums text-text focus:border-accent focus:outline-none"
                />
              </div>

              {!showKeypad && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={hintsShown >= problem.hintSteps.length}
                    onClick={triggerHint}
                    className="rounded border border-border bg-surface-2 px-3 py-1 text-xs font-medium text-text hover:border-accent disabled:opacity-40"
                  >
                    Hint (H) • {problem.hintSteps.length - hintsShown} left
                  </button>
                  <button
                    type="button"
                    onClick={triggerReveal}
                    className="rounded border border-border bg-surface-2 px-3 py-1 text-xs font-medium text-text hover:border-accent"
                  >
                    Reveal &amp; Next (R)
                  </button>
                </div>
              )}

              {hintsShown > 0 && (
                <ol
                  data-testid="practice-hints-list"
                  aria-live="polite"
                  className="mt-3 w-full max-w-md space-y-1 rounded-lg border border-border bg-surface p-3 text-xs text-text"
                >
                  {problem.hintSteps.slice(0, hintsShown).map((step, i) => (
                    <li key={i}>
                      <span className="mr-1.5 font-mono text-accent">{i + 1}.</span>
                      {step}
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </div>

        {showKeypad && phase === 'running' && (
          <NumericKeypad
            onDigit={(digit) => applyBufferInput(buffer + digit)}
            onBackspace={() => setBuffer((prev) => prev.slice(0, -1))}
            onClear={() => setBuffer('')}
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
                        <span className={`ml-1.5 ${diff > 0 ? 'text-success' : 'text-warn'}`}>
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

  // Setup Phase
  return (
    <section
      aria-label="Practice Setup"
      className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10"
    >
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="border-b border-border pb-4">
          <h1 className="text-xl font-bold text-text">Adaptive Trick Practice</h1>
          <p className="mt-0.5 text-xs text-muted">
            Trick names stay hidden until solved. Press H for progressive step hints.
          </p>
        </div>

        {/* Scope Mode */}
        <div className="mt-5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Scope
          </span>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ['all', 'All 42 Mixed'],
                ['family', 'By Family'],
                ['trick', 'Single Trick'],
              ] as const
            ).map(([kind, label]) => {
              const active = setup.scope.kind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    if (kind === 'all') {
                      setSetup((s) => ({ ...s, scope: { kind: 'all' } }));
                    } else if (kind === 'family') {
                      setSetup((s) => ({
                        ...s,
                        scope: {
                          kind: 'family',
                          familyId: s.scope.kind === 'family' ? s.scope.familyId : 'addition',
                        },
                      }));
                    } else {
                      setSetup((s) => ({
                        ...s,
                        scope: {
                          kind: 'trick',
                          trickId: s.scope.kind === 'trick' ? s.scope.trickId : ALL_TRICKS[0]!.id,
                        },
                      }));
                    }
                  }}
                  aria-pressed={active}
                  className={`rounded-md border py-2 text-xs font-medium ${
                    active
                      ? 'border-accent bg-accent text-accent-fg font-semibold'
                      : 'border-border bg-surface-2 text-text hover:border-accent'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {setup.scope.kind === 'family' && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TRICK_FAMILIES.map((fam) => {
                const selected = setup.scope.kind === 'family' && setup.scope.familyId === fam.id;
                const familyTricks = getTricksForScope({ kind: 'family', familyId: fam.id });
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
                      setSetup((s) => ({ ...s, scope: { kind: 'family', familyId: fam.id } }))
                    }
                    aria-pressed={selected}
                    className={`rounded-md border p-2.5 text-left text-xs ${
                      selected
                        ? 'border-accent bg-surface-2 font-semibold text-text'
                        : 'border-border bg-bg text-muted hover:text-text'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-accent">{fam.operationSymbol}</span>
                      <span className="font-mono text-[11px]">{avgPct}%</span>
                    </div>
                    <div className="mt-1 text-text">{fam.title}</div>
                  </button>
                );
              })}
            </div>
          )}

          {setup.scope.kind === 'trick' && (
            <div className="mt-3 space-y-2">
              <input
                type="search"
                value={trickFilter}
                onChange={(e) => setTrickFilter(e.target.value)}
                placeholder="Filter 42 tricks..."
                className="w-full rounded-md border border-border bg-bg px-3 py-1.5 text-xs text-text placeholder:text-muted"
              />
              <div className="max-h-44 overflow-y-auto rounded-md border border-border bg-bg divide-y divide-border">
                {filteredTricks.map((t) => {
                  const selected = setup.scope.kind === 'trick' && setup.scope.trickId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setSetup((s) => ({ ...s, scope: { kind: 'trick', trickId: t.id } }))
                      }
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs ${
                        selected ? 'bg-surface-2 font-semibold text-accent' : 'text-text hover:bg-surface-2'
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
          )}
        </div>

        {/* Timing */}
        <div className="mt-5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Session Timing
          </span>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSetup((s) => ({ ...s, timed: false }))}
              aria-pressed={!setup.timed}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                !setup.timed
                  ? 'border-accent bg-accent text-accent-fg font-semibold'
                  : 'border-border bg-surface-2 text-text'
              }`}
            >
              Untimed
            </button>
            {([30, 60, 120] as const satisfies readonly SprintDurationSeconds[]).map((sec) => {
              const active = setup.timed && setup.durationSeconds === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSetup((s) => ({ ...s, timed: true, durationSeconds: sec }))}
                  aria-pressed={active}
                  className={`rounded-md border px-3 py-1.5 font-mono text-xs font-medium tabular-nums ${
                    active
                      ? 'border-accent bg-accent text-accent-fg font-semibold'
                      : 'border-border bg-surface-2 text-text'
                  }`}
                >
                  {sec}s
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={() => beginPractice(setup, mulSwitcher)}
            className="w-full rounded-md bg-accent py-2.5 text-sm font-semibold text-accent-fg sm:w-auto sm:px-6"
          >
            Start Practice (Enter)
          </button>
        </div>
      </div>
    </section>
  );
}
