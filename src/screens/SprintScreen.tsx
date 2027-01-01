import { useCapture, useRunControls, type QuickLaunch } from '../hooks/useRunControls';
import { AnswerSlot } from '../components/AnswerSlot';
import { MathPrompt } from '../components/MathText';
import { LiveMetrics, RunResults } from '../components/RunResults';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createRng, type Rng } from '../engine/rng';
import {
  formatSprintConfigLabel,
  getConfigFingerprint,
  summarizeSprintRun,
} from '../engine/scoring';
import {
  SPRINT_PRESETS,
  detectPresetId,
  evaluateAnswerBuffer,
  generateSprintProblem,
  validateSprintConfig,
} from '../engine/sprint';
import { ALL_TRICKS } from '../engine/tricks';
import type {
  ArithmeticProblem,
  Operation,
  PracticeSetup,
  SolvedAttempt,
  SprintConfig,
  SprintDurationSeconds,
  SprintSummary,
  TrickFamilyId,
} from '../engine/types';
import { NumericKeypad } from '../components/NumericKeypad';
import { useKeypadVisible } from '../hooks/useKeypadVisible';
import { useArithmaStore } from '../state/store';
import { readSeedFromUrl } from '../utils/seed';
import { isKeyboardNavigating } from '../utils/inputModality';
import { soundEngine } from '../utils/sound';

type SprintPhase = 'setup' | 'running' | 'summary';

const OP_META: Record<Operation, { label: string; symbol: string }> = {
  add: { label: 'Addition', symbol: '+' },
  sub: { label: 'Subtraction', symbol: '−' },
  mul: { label: 'Multiplication', symbol: '×' },
  div: { label: 'Division', symbol: '÷' },
};

const SLOWEST_TO_FAMILY: Record<Operation, { familyId: TrickFamilyId; mulSwitcher: boolean }> = {
  add: { familyId: 'addition', mulSwitcher: false },
  sub: { familyId: 'subtraction', mulSwitcher: false },
  mul: { familyId: 'multiplication-patterns', mulSwitcher: true },
  div: { familyId: 'division', mulSwitcher: false },
};

interface SprintScreenProps {
  launch?: QuickLaunch;
  zen: boolean;
  onExitZen: () => void;
  onRunActiveChange: (active: boolean) => void;
  onNavigatePractice: (setup: PracticeSetup, showMulSwitcher: boolean) => void;
}

export function SprintScreen({
  launch,
  zen,
  onExitZen,
  onRunActiveChange,
  onNavigatePractice,
}: SprintScreenProps) {
  const { state, updatePrefs, recordSprintRun } = useArithmaStore();
  const capture = useCapture();
  const showKeypad = useKeypadVisible(state.prefs.keypad);

  const [config, setConfig] = useState<SprintConfig>(() => launch?.target.mode === 'sprint' ? launch.target.config : state.prefs.lastSprintConfig);
  const [showRanges, setShowRanges] = useState(false);
  const [phase, setPhase] = useState<SprintPhase>('setup');

  // Active run state
  const [problem, setProblem] = useState<ArithmeticProblem | null>(null);
  const [buffer, setBuffer] = useState('');
  const [solvedCount, setSolvedCount] = useState(0);
  const [remainingMs, setRemainingMs] = useState(config.durationSeconds * 1000);
  const [summary, setSummary] = useState<{ data: SprintSummary; isPB: boolean; runId: string } | null>(null);

  const rngRef = useRef<Rng>(createRng(readSeedFromUrl()));
  const attemptsRef = useRef<SolvedAttempt[]>([]);
  const runStartPerfRef = useRef<number>(0);
  const problemStartPerfRef = useRef<number>(0);
  const runStartedAtIsoRef = useRef<string>('');
  const finishingRef = useRef<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const configRef = useRef<SprintConfig>(config);
  configRef.current = config;
  const activeLaunch = launch?.target.mode === 'sprint' && launch.target.config === config ? launch : undefined;

  const validation = useMemo(() => validateSprintConfig(config), [config]);
  const fingerprint = useMemo(() => getConfigFingerprint(config), [config]);
  const currentPB = state.pbs[fingerprint] ?? null;

  useLayoutEffect(() => {
    onRunActiveChange(phase === 'running');
  }, [phase, onRunActiveChange]);

  useEffect(() => () => onRunActiveChange(false), [onRunActiveChange]);

  const finishRun = useCallback(() => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const activeConfig = configRef.current;
    const attempts = [...attemptsRef.current];
    const runSummary = summarizeSprintRun(
      activeConfig,
      attempts,
      capture.failure ? Math.max(1, Math.round(capture.elapsed)) : activeConfig.durationSeconds * 1000,
    );
    const { isPB, runId } = recordSprintRun(
      activeConfig,
      runSummary,
      runStartedAtIsoRef.current,
      capture.snapshot(),
    );
    soundEngine.playFinish(state.prefs.sound, isPB);
    setSummary({ data: runSummary, isPB, runId });
    setPhase('summary');
  }, [capture, recordSprintRun, state.prefs.sound]);

  const startSprint = useCallback(() => {
    if (!validateSprintConfig(configRef.current).valid) return;
    if (!activeLaunch?.drill) updatePrefs({ lastSprintConfig: configRef.current });
    rngRef.current = createRng(readSeedFromUrl());
    const first = generateSprintProblem(configRef.current, rngRef.current, null);
    const now = performance.now();
    finishingRef.current = false;
    attemptsRef.current = [];
    capture.reset(now);
    runStartPerfRef.current = now;
    problemStartPerfRef.current = now;
    runStartedAtIsoRef.current = new Date().toISOString();
    setProblem(first);
    setBuffer('');
    setSolvedCount(0);
    setRemainingMs(configRef.current.durationSeconds * 1000);
    setSummary(null);
    setPhase('running');
  }, [capture, updatePrefs, activeLaunch]);

  // Focus input immediately when entering running phase (desktop hardware keyboard)
  useEffect(() => {
    if (phase === 'running' && !showKeypad) {
      inputRef.current?.focus();
    }
  }, [phase, showKeypad]);

  // RAF countdown timer derived strictly from performance.now() delta
  useEffect(() => {
    if (phase !== 'running') return;
    const totalMs = configRef.current.durationSeconds * 1000;
    let rafId = 0;

    const tick = () => {
      const elapsed = performance.now() - runStartPerfRef.current;
      const left = Math.max(0, totalMs - elapsed);
      setRemainingMs(left);
      if (left <= 0) {
        finishRun();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    const onVisibility = () => {
      if (!document.hidden) {
        const elapsed = performance.now() - runStartPerfRef.current;
        if (elapsed >= totalMs) {
          finishRun();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [phase, finishRun]);

  const applyBufferInput = useCallback(
    (nextRaw: string, clear = false) => {
      if (phase !== 'running' || !problem || finishingRef.current) return;
      const { buffer: nextBuf, matched } = evaluateAnswerBuffer(nextRaw, problem.answer);
      if (!capture.input(nextBuf, problem.answer, clear)) return;
      if (matched) {
        const now = performance.now();
        const elapsedMs = Math.max(1, now - problemStartPerfRef.current);
        capture.commit(false, elapsedMs);
        attemptsRef.current.push({ op: problem.op, elapsedMs });
        if (!state.prefs.studio.blind) soundEngine.playSolve(state.prefs.sound);
        const nextProblem = generateSprintProblem(
          configRef.current,
          rngRef.current,
          problem,
        );
        problemStartPerfRef.current = now;
        setSolvedCount(attemptsRef.current.length);
        setBuffer('');
        setProblem(nextProblem);
      } else {
        if (nextBuf.length > buffer.length) {
          soundEngine.playKey(state.prefs.sound);
        }
        setBuffer(nextBuf);
      }
    },
    [capture, phase, problem, buffer.length, state.prefs.sound, state.prefs.studio.blind],
  );

  useRunControls(capture, {
    prefs: state.prefs, launch: activeLaunch, active: phase === 'running', restart: startSprint,
    finish: finishRun, deadline: config.durationSeconds * 1000,
    abort: () => { setPhase('setup'); setProblem(null); setBuffer(''); },
  }, problem);

  // Keyboard shortcuts across setup, running, and summary
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || document.querySelector('dialog[open], [role="dialog"]')) return;
      if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLElement && e.target.closest('button, a') && isKeyboardNavigating(e.target)) return;
      const target = e.target as HTMLElement | null;
      const isOtherInput =
        target !== null &&
        target !== inputRef.current &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isOtherInput) return;

      if (phase === 'setup' || phase === 'summary') {
        if (e.key === 'Enter') {
          e.preventDefault();
          startSprint();
        }
        return;
      }

      if (phase === 'running') {
        // Global digit capture when input is not directly focused (or readOnly keypad mode)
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
  }, [phase, startSprint, applyBufferInput, buffer, showKeypad]);

  const toggleOperation = (op: Operation) => {
    setConfig((prev) => {
      const exists = prev.operations.includes(op);
      const nextOps = exists
        ? prev.operations.filter((item) => item !== op)
        : [...prev.operations, op];
      return { ...prev, operations: nextOps };
    });
  };

  const applyPreset = (presetId: 'standard' | 'gentle' | 'heavy') => {
    const preset = SPRINT_PRESETS[presetId];
    setConfig((prev) => ({
      ...prev,
      presetId,
      addRange: { ...preset.addRange },
      mulRange: { ...preset.mulRange },
    }));
  };

  const updateRangeField = (
    group: 'addRange' | 'mulRange',
    field: 'minA' | 'maxA' | 'minB' | 'maxB',
    rawValue: string,
  ) => {
    const parsed = rawValue === '' ? 0 : Number.parseInt(rawValue, 10);
    const num = Number.isFinite(parsed) ? parsed : 0;
    setConfig((prev) => {
      const nextGroup = { ...prev[group], [field]: num };
      const nextAdd = group === 'addRange' ? nextGroup : prev.addRange;
      const nextMul = group === 'mulRange' ? nextGroup : prev.mulRange;
      return {
        ...prev,
        addRange: nextAdd,
        mulRange: nextMul,
        presetId: detectPresetId(nextAdd, nextMul),
      };
    });
  };

  if (phase === 'running' && problem) {
    const totalMs = config.durationSeconds * 1000;
    const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
    const remainingSec = Math.ceil(remainingMs / 1000);
    const clock = `${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(2, '0')}`;
    const abortToSetup = () => {
      setPhase('setup');
      setProblem(null);
      setBuffer('');
    };
    const kbd =
      'rounded-md border border-border bg-surface px-2 py-0.5 font-mono text-xs text-muted';

    return (
      <section
        data-running=""
        aria-label="Active Sprint"
        className={`flex flex-col overflow-hidden ${zen ? 'fixed inset-0 z-30 bg-bg' : 'min-h-0 w-full flex-1'}`}
      >
        {/* Hairline progress bar across the very top */}
        <div data-hud-bar="timed" className="h-[2px] w-full shrink-0 bg-surface-2">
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
          <div data-hud="" className="stage-px flex w-full shrink-0 items-end justify-between pt-2 pb-1 sm:pt-5">
            <div data-hud-time="">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Time</div>
              <div
                data-testid="sprint-timer"
                aria-label={`${remainingSec} seconds remaining`}
                className={`mt-1 font-mono text-3xl font-semibold tabular-nums ${
                  remainingSec <= 10 ? 'text-danger' : 'text-text'
                }`}
              >
                {clock}
              </div>
            </div>
            <div data-hud-score="" className="text-right">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Score</div>
              <div
                data-testid="sprint-solved-count"
                className="mt-1 font-mono text-3xl font-semibold tabular-nums text-text"
              >
                {solvedCount}
              </div>
            </div>
          </div>
        )}

        {/* Centered run column */}
        <div className="flex min-h-0 flex-1 items-center justify-center px-6">
          <div className="w-full max-w-[40rem]">

            {/* Prompt (fixed height for zero layout shift) */}
            <div className="mt-14 flex h-24 items-center justify-center">
              <div
                key={`${problem.display}-${solvedCount}`}
                data-testid="problem-display"
                className="lp-pop whitespace-nowrap font-mono text-6xl font-semibold tracking-tight tabular-nums text-text sm:text-7xl"
              >
                <MathPrompt text={problem.display} />
              </div>
            </div>

            {/* Underlined answer slot */}
            <div className="mx-auto mt-8 w-full max-w-[20rem]">
              <label htmlFor="sprint-answer-input" className="sr-only">
                Answer
              </label>
              <AnswerSlot value={buffer}>
                <input
                  ref={inputRef}
                  id="sprint-answer-input"
                  data-testid="answer-input"
                  type="text"
                  inputMode={showKeypad ? 'none' : 'numeric'}
                  readOnly={showKeypad}
                  autoComplete="off"
                  aria-label="Arithmetic answer"
                  placeholder="?"
                  value={buffer}
                  onChange={(e) => applyBufferInput(e.target.value)}
                  className="h-20 w-full border-0 border-b-2 border-border bg-transparent text-center font-mono text-5xl font-semibold tabular-nums text-text caret-accent placeholder:text-muted/40 focus:border-accent focus:outline-none"
                />
              </AnswerSlot>
            </div>

            {showKeypad && !zen && (
              <button type="button" className="mx-auto mt-3 block px-3 py-1 text-xs text-muted" onClick={abortToSetup}>End sprint</button>
            )}
            {!zen && !showKeypad && (
              <div className="mt-14 flex flex-col items-center gap-4 text-sm text-muted">
                <div data-focus-help="" className="flex flex-wrap items-center justify-center gap-2">
                  <kbd className={kbd}>Tab</kbd>
                  <span>+</span>
                  <kbd className={kbd}>Enter</kbd>
                  <span>to {state.prefs.studio.restartKey === 'escape' ? 'setup' : 'restart'}</span>
                  <span className="px-1">·</span>
                  <kbd className={kbd}>Esc</kbd>
                  <span>to {state.prefs.studio.restartKey === 'escape' ? 'restart' : 'setup'}</span>
                </div>
                <div className="flex items-center gap-6">
                  <button
                    type="button"
                    onClick={startSprint}
                    className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 hover:text-text"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 12a9 9 0 1 0 3-6.7" />
                      <path d="M3 4v5h5" />
                    </svg>
                    Restart
                  </button>
                  <button
                    type="button"
                    onClick={abortToSetup}
                    className="rounded px-1 py-0.5 hover:text-text"
                  >
                    Setup
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {showKeypad && (
          <NumericKeypad
            onDigit={(digit) => applyBufferInput(buffer + digit)}
            onBackspace={() => applyBufferInput(buffer.slice(0, -1))}
            onClear={() => applyBufferInput('', true)}
          />
        )}
      </section>
    );
  }

  if (phase === 'summary' && summary) {
    const { data, isPB } = summary;
    const activeOps = (['add', 'sub', 'mul', 'div'] as const).filter(
      (op) => data.perOpStats[op].solved > 0,
    );
    const maxAvgMs = Math.max(
      1,
      ...activeOps.map((op) => data.perOpStats[op].avgMs ?? 0),
    );
    const slowestMapping = data.slowestOp ? SLOWEST_TO_FAMILY[data.slowestOp] : null;

    return (
      <section
        aria-label="Sprint Summary"
        className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10"
      >
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                {capture.failure ? 'Sprint ended' : 'Sprint Complete'} · {Math.round(data.durationMs / 1000)}s
              </p>
              <h1 className="mt-1 text-2xl font-bold text-text tabular-nums">
                {data.solvedCount} Problems Solved
              </h1>
            </div>
            {isPB && (
              <span
                data-testid="new-pb-badge"
                className="rounded-full bg-accent px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-accent-fg"
              >
                New PB
              </span>
            )}
          </div>

          <RunResults runId={summary.runId} reason={capture.failure} />
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Speed</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-text">
                {data.ppm} <span className="text-xs font-normal text-muted">PPM</span>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Average</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-text">
                {data.avgTimeMs} <span className="text-xs font-normal text-muted">ms</span>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-2 p-3">
              <div className="text-xs text-muted">Fastest</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-text">
                {data.fastestMs !== null ? `${Math.round(data.fastestMs)}` : '—'}{' '}
                {data.fastestMs !== null && (
                  <span className="text-xs font-normal text-muted">ms</span>
                )}
              </div>
            </div>
          </div>

          {activeOps.length > 0 && (
            <div className="mt-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Average Time per Operation
              </h2>
              <div className="mt-3 space-y-2.5">
                {activeOps.map((op) => {
                  const stat = data.perOpStats[op];
                  const avg = stat.avgMs ?? 0;
                  const pct = Math.max(8, Math.round((avg / maxAvgMs) * 100));
                  const isSlowest = op === data.slowestOp;
                  return (
                    <div key={op} className="flex items-center gap-3 text-xs">
                      <span className="w-28 shrink-0 font-medium text-text">
                        <span className="mr-1.5 font-mono text-accent">{OP_META[op].symbol}</span>
                        {OP_META[op].label}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                        <div
                          className={`h-full rounded-full ${isSlowest ? 'bg-warn' : 'bg-accent'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-24 shrink-0 text-right font-mono tabular-nums text-text">
                        {avg}ms ({stat.solved})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {data.slowestOp && slowestMapping && (
            <div
              data-testid="slowest-op-card"
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 p-4"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-warn">
                  Slowest Operation: {OP_META[data.slowestOp].label} ({OP_META[data.slowestOp].symbol})
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Average {data.perOpStats[data.slowestOp].avgMs} ms — drill targeted mental-math tricks for this operation.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigatePractice(
                    {
                      scope: { kind: 'family', familyId: slowestMapping.familyId },
                      timed: false,
                      durationSeconds: 60,
                    },
                    slowestMapping.mulSwitcher,
                  )
                }
                className="rounded-md bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg"
              >
                Drill this →
              </button>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={startSprint}
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-fg"
            >
              Restart (Enter)
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="rounded-md border border-border bg-surface-2 px-4 py-2 text-sm font-medium text-text hover:border-accent"
            >
              Change Setup
            </button>
          </div>
        </div>
      </section>
    );
  }

  const protocolSummary = validation.valid
    ? formatSprintConfigLabel(config).replaceAll('•', '·')
    : `${config.durationSeconds}s · Select operations`;
  const isOfficialPreset =
    config.presetId === 'standard' && config.operations.length === 4;
  const pbCaption = isOfficialPreset
    ? `Standard ${config.durationSeconds}s Best`
    : `Config ${config.durationSeconds}s Best`;

  return (
    <section
      aria-label="Sprint Setup"
      className="flex w-full flex-1 flex-col overflow-x-clip"
    >
      <div className="stage-px flex w-full flex-1 flex-col py-6">
        {/* Compact Protocol Control Bar */}
        <div className="mb-4">
          <div className="mx-auto w-full max-w-2xl">
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2">
              {/* Duration Pills */}
              <div
                className="flex items-center gap-0.5"
                role="group"
                aria-label="Sprint duration"
              >
                {(
                  [30, 60, 120, 180, 300] as const satisfies readonly SprintDurationSeconds[]
                ).map((sec) => {
                  const selected = config.durationSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, durationSeconds: sec }))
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

              {/* Enabled Operations */}
              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Enabled operations"
              >
                {(['add', 'sub', 'mul', 'div'] as const).map((op) => {
                  const active = config.operations.includes(op);
                  return (
                    <button
                      key={op}
                      type="button"
                      title={`${active ? 'Disable' : 'Enable'} ${OP_META[op].label}`}
                      aria-pressed={active}
                      onClick={() => toggleOperation(op)}
                      className={`flex h-7 w-7 items-center justify-center rounded-md border font-mono text-sm font-semibold transition-colors ${
                        active
                          ? 'border-border bg-surface-2 text-text'
                          : 'border-transparent bg-bg text-muted hover:border-border hover:text-text'
                      }`}
                    >
                      <span aria-hidden="true">{OP_META[op].symbol}</span>
                      <span className="sr-only">{OP_META[op].label}</span>
                    </button>
                  );
                })}
              </div>

              <span
                className="hidden h-4 w-px bg-border sm:inline-block"
                aria-hidden="true"
              />

              {/* Ranges Toggle */}
              <button
                type="button"
                aria-expanded={showRanges}
                onClick={() => setShowRanges((prev) => !prev)}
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
                <span>Ranges</span>
                <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] capitalize text-accent">
                  {config.presetId}
                </span>
              </button>
            </div>

            {showRanges && (
              <div className="mt-2.5 space-y-3 rounded-xl border border-border bg-surface p-3.5 text-xs shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-wider text-muted">
                    Range Preset
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['standard', 'gentle', 'heavy'] as const).map((presetId) => {
                      const active = config.presetId === presetId;
                      return (
                        <button
                          key={presetId}
                          type="button"
                          onClick={() => applyPreset(presetId)}
                          aria-pressed={active}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                            active
                              ? 'border-accent bg-accent text-accent-fg font-semibold'
                              : 'border-border bg-surface-2 text-text hover:border-accent'
                          }`}
                        >
                          {presetId}
                        </button>
                      );
                    })}
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                        config.presetId === 'custom'
                          ? 'border-accent bg-surface-2 font-semibold text-accent'
                          : 'border-border bg-bg text-muted'
                      }`}
                    >
                      Custom
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                  <div>
                    <div className="font-semibold text-text">
                      Addition &amp; Subtraction (inverse)
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {(
                        [
                          ['minA', 'Left Min'],
                          ['maxA', 'Left Max'],
                          ['minB', 'Right Min'],
                          ['maxB', 'Right Max'],
                        ] as const
                      ).map(([field, label]) => (
                        <label key={field} className="block">
                          <span className="text-[11px] text-muted">{label}</span>
                          <input
                            type="number"
                            min={1}
                            max={9999}
                            value={config.addRange[field]}
                            onChange={(e) =>
                              updateRangeField('addRange', field, e.target.value)
                            }
                            className="mt-0.5 w-full rounded border border-border bg-bg px-2 py-1 font-mono text-xs text-text"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="font-semibold text-text">
                      Multiplication &amp; Division (inverse)
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {(
                        [
                          ['minA', 'Left Min'],
                          ['maxA', 'Left Max'],
                          ['minB', 'Right Min'],
                          ['maxB', 'Right Max'],
                        ] as const
                      ).map(([field, label]) => (
                        <label key={field} className="block">
                          <span className="text-[11px] text-muted">{label}</span>
                          <input
                            type="number"
                            min={1}
                            max={9999}
                            value={config.mulRange[field]}
                            onChange={(e) =>
                              updateRangeField('mulRange', field, e.target.value)
                            }
                            className="mt-0.5 w-full rounded border border-border bg-bg px-2 py-1 font-mono text-xs text-text"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!validation.valid && (
              <p
                role="alert"
                className="mt-2.5 text-center text-xs font-medium text-danger"
              >
                {validation.error}
              </p>
            )}
          </div>
        </div>

        {/* Centered Sprint Protocol Hero & Dual Marquee */}
        <div className="relative flex w-full flex-1 flex-col items-center justify-center">
          <div className="flex w-full flex-col items-center pb-10 pt-6">
            <div className="w-full">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-semibold text-accent">
                  00
                </span>
                <span className="overflow-hidden">
                  <span className="block whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                    Sprint Protocol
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
                Zero-latency arithmetic.
              </h1>
              <p
                className="lp-rise mt-2 text-2xl font-medium tracking-tight text-muted sm:text-4xl"
                style={{ '--delay': '0.06s' } as CSSProperties}
              >
                Type the answer. It submits itself.
              </p>
              <div
                className="lp-rise mt-6 max-w-md"
                style={{ '--delay': '0.12s' } as CSSProperties}
              >
                <p className="text-sm leading-relaxed text-muted">
                  Answers lock in the instant your digits match. No Enter key, no
                  friction — just raw recall against the clock.
                </p>
              </div>

              <div
                className="lp-rise mt-9"
                style={{ '--delay': '0.18s' } as CSSProperties}
              >
                <button
                  type="button"
                  disabled={!validation.valid}
                  onClick={startSprint}
                  className="group relative inline-flex items-center gap-3 overflow-hidden rounded-lg bg-accent px-7 py-3.5 text-sm font-semibold text-accent-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>Start Sprint</span>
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
                  <span className="font-mono tabular-nums">
                    {pbCaption}:{' '}
                    <span className="font-semibold text-text">
                      {currentPB ? currentPB.solvedCount : '—'}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-bleed Dual Counter-Scrolling Equation & Technique Marquees */}
      <div
        aria-hidden="true"
        data-testid="sprint-protocol-marquee"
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
                  {ALL_TRICKS.map((trick) => {
                    const ex = trick.workedExamples[0];
                    return (
                      <span
                        key={`${copy}-${trick.id}`}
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
                  {ALL_TRICKS.map((trick) => (
                    <span
                      key={`${copy}-${trick.id}`}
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
