import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRng, type Rng } from '../engine/rng';
import {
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
import { useCalxStore } from '../state/store';
import { readSeedFromUrl } from '../utils/seed';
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
  zen: boolean;
  onExitZen: () => void;
  onRunActiveChange: (active: boolean) => void;
  onNavigatePractice: (setup: PracticeSetup, showMulSwitcher: boolean) => void;
}

export function SprintScreen({
  zen,
  onExitZen,
  onRunActiveChange,
  onNavigatePractice,
}: SprintScreenProps) {
  const { state, updatePrefs, recordSprintRun } = useCalxStore();
  const showKeypad = useKeypadVisible(state.prefs.keypad);

  const [config, setConfig] = useState<SprintConfig>(() => state.prefs.lastSprintConfig);
  const [showRanges, setShowRanges] = useState(false);
  const [phase, setPhase] = useState<SprintPhase>('setup');

  // Active run state
  const [problem, setProblem] = useState<ArithmeticProblem | null>(null);
  const [buffer, setBuffer] = useState('');
  const [solvedCount, setSolvedCount] = useState(0);
  const [remainingMs, setRemainingMs] = useState(config.durationSeconds * 1000);
  const [summary, setSummary] = useState<{ data: SprintSummary; isPB: boolean } | null>(null);

  const rngRef = useRef<Rng>(createRng(readSeedFromUrl()));
  const attemptsRef = useRef<SolvedAttempt[]>([]);
  const runStartPerfRef = useRef<number>(0);
  const problemStartPerfRef = useRef<number>(0);
  const runStartedAtIsoRef = useRef<string>('');
  const finishingRef = useRef<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const configRef = useRef<SprintConfig>(config);
  configRef.current = config;

  const validation = useMemo(() => validateSprintConfig(config), [config]);
  const fingerprint = useMemo(() => getConfigFingerprint(config), [config]);
  const currentPB = state.pbs[fingerprint] ?? null;

  useEffect(() => {
    onRunActiveChange(phase === 'running');
  }, [phase, onRunActiveChange]);

  const finishRun = useCallback(() => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const activeConfig = configRef.current;
    const attempts = [...attemptsRef.current];
    const runSummary = summarizeSprintRun(
      activeConfig,
      attempts,
      activeConfig.durationSeconds * 1000,
    );
    const { isPB } = recordSprintRun(
      activeConfig,
      runSummary,
      runStartedAtIsoRef.current,
    );
    soundEngine.playFinish(state.prefs.sound, isPB);
    setSummary({ data: runSummary, isPB });
    setPhase('summary');
  }, [recordSprintRun, state.prefs.sound]);

  const startSprint = useCallback(() => {
    if (!validateSprintConfig(configRef.current).valid) return;
    updatePrefs({ lastSprintConfig: configRef.current });
    rngRef.current = createRng(readSeedFromUrl());
    const first = generateSprintProblem(configRef.current, rngRef.current, null);
    const now = performance.now();
    finishingRef.current = false;
    attemptsRef.current = [];
    runStartPerfRef.current = now;
    problemStartPerfRef.current = now;
    runStartedAtIsoRef.current = new Date().toISOString();
    setProblem(first);
    setBuffer('');
    setSolvedCount(0);
    setRemainingMs(configRef.current.durationSeconds * 1000);
    setSummary(null);
    setPhase('running');
  }, [updatePrefs]);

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
    (nextRaw: string) => {
      if (phase !== 'running' || !problem || finishingRef.current) return;
      const { buffer: nextBuf, matched } = evaluateAnswerBuffer(nextRaw, problem.answer);
      if (matched) {
        const now = performance.now();
        const elapsedMs = Math.max(1, now - problemStartPerfRef.current);
        attemptsRef.current.push({ op: problem.op, elapsedMs });
        soundEngine.playSolve(state.prefs.sound);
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
    [phase, problem, buffer.length, state.prefs.sound],
  );

  // Keyboard shortcuts across setup, running, and summary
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
          startSprint();
        }
        return;
      }

      if (phase === 'running') {
        if (e.key === 'Escape') {
          e.preventDefault();
          setPhase('setup');
          setProblem(null);
          setBuffer('');
          return;
        }
        // Global digit capture when input is not directly focused (or readOnly keypad mode)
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

    return (
      <section
        aria-label="Active Sprint"
        className={`flex flex-col justify-between ${
          zen
            ? 'fixed inset-0 z-30 bg-bg'
            : showKeypad
              ? 'h-[calc(100dvh-3.25rem)] overflow-hidden'
              : 'mx-auto w-full max-w-2xl py-8 px-4'
        }`}
      >
        {/* Top progress bar */}
        <div className="w-full">
          <div className="h-[3px] w-full bg-surface-2 overflow-hidden">
            <div
              className="h-full bg-accent"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {!zen ? (
            <div className="mx-auto flex max-w-2xl items-center justify-between px-4 pt-3 pb-1">
              <div className="flex items-baseline gap-2">
                <span className="text-xs uppercase tracking-wider text-muted">Time</span>
                <span
                  data-testid="sprint-timer"
                  className="font-mono text-2xl font-bold tabular-nums text-text"
                >
                  {remainingSec}s
                </span>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs uppercase tracking-wider text-muted">Solved</span>
                  <span
                    data-testid="sprint-solved-count"
                    className="font-mono text-2xl font-bold tabular-nums text-accent"
                  >
                    {solvedCount}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPhase('setup');
                    setProblem(null);
                    setBuffer('');
                  }}
                  className="rounded border border-border bg-surface-2 px-2.5 py-1 text-xs text-muted hover:text-text"
                >
                  Abort (Esc)
                </button>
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

        {/* Center Prompt + Answer Slot (fixed height for zero layout shift) */}
        <div className="flex flex-1 flex-col items-center justify-center px-4">
          <div className="flex h-20 items-center justify-center">
            <div
              data-testid="problem-display"
              className="font-mono text-4xl font-bold tracking-tight tabular-nums text-text sm:text-5xl"
            >
              {problem.display}
            </div>
          </div>

          <div className="mt-4 flex h-16 w-full max-w-[16rem] items-center justify-center">
            <label htmlFor="sprint-answer-input" className="sr-only">
              Answer
            </label>
            <input
              ref={inputRef}
              id="sprint-answer-input"
              data-testid="answer-input"
              type="text"
              inputMode={showKeypad ? 'none' : 'numeric'}
              readOnly={showKeypad}
              autoComplete="off"
              aria-label="Arithmetic answer"
              value={buffer}
              onChange={(e) => applyBufferInput(e.target.value)}
              className="h-14 w-full rounded-lg border-2 border-border bg-surface text-center font-mono text-3xl font-bold tabular-nums text-text focus:border-accent focus:outline-none"
            />
          </div>

          {!zen && !showKeypad && (
            <p className="mt-3 text-xs text-muted">
              Auto-submits on exact match — no Enter needed
            </p>
          )}
        </div>

        {showKeypad && (
          <NumericKeypad
            onDigit={(digit) => applyBufferInput(buffer + digit)}
            onBackspace={() => setBuffer((prev) => prev.slice(0, -1))}
            onClear={() => setBuffer('')}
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
                Sprint Complete • {config.durationSeconds}s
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

  return (
    <section
      aria-label="Sprint Setup"
      className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10"
    >
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h1 className="text-xl font-bold text-text">Arithmetic Sprint</h1>
            <p className="mt-0.5 text-xs text-muted">
              Instant auto-submit on correct digits. Clock starts with problem 1.
            </p>
          </div>
          {currentPB ? (
            <div className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-right">
              <div className="text-[11px] uppercase tracking-wider text-muted">Config PB</div>
              <div className="font-mono text-sm font-bold tabular-nums text-accent">
                {currentPB.solvedCount} solved ({currentPB.ppm} PPM)
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs text-muted">
              No PB yet for this config
            </div>
          )}
        </div>

        {/* Duration */}
        <div className="mt-5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Duration
          </span>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {([30, 60, 120] as const satisfies readonly SprintDurationSeconds[]).map((sec) => {
              const selected = config.durationSeconds === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, durationSeconds: sec }))}
                  aria-pressed={selected}
                  className={`rounded-md border py-2 font-mono text-sm font-semibold tabular-nums ${
                    selected
                      ? 'border-accent bg-accent text-accent-fg'
                      : 'border-border bg-surface-2 text-text hover:border-accent'
                  }`}
                >
                  {sec}s
                </button>
              );
            })}
          </div>
        </div>

        {/* Operations */}
        <div className="mt-5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Operations
          </span>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['add', 'sub', 'mul', 'div'] as const).map((op) => {
              const active = config.operations.includes(op);
              return (
                <button
                  key={op}
                  type="button"
                  onClick={() => toggleOperation(op)}
                  aria-pressed={active}
                  className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium ${
                    active
                      ? 'border-accent bg-surface-2 text-text'
                      : 'border-border bg-bg text-muted opacity-70'
                  }`}
                >
                  <span>{OP_META[op].label}</span>
                  <span className="font-mono text-base font-bold text-accent">
                    {OP_META[op].symbol}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Range Presets */}
        <div className="mt-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Number Ranges
            </span>
            <button
              type="button"
              onClick={() => setShowRanges((prev) => !prev)}
              className="text-xs font-medium text-accent hover:underline"
            >
              {showRanges ? 'Hide custom ranges' : 'Customize ranges'}
            </button>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {(['standard', 'gentle', 'heavy'] as const).map((presetId) => {
              const active = config.presetId === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => applyPreset(presetId)}
                  aria-pressed={active}
                  className={`rounded-md border py-1.5 text-xs font-medium capitalize ${
                    active
                      ? 'border-accent bg-accent text-accent-fg font-semibold'
                      : 'border-border bg-surface-2 text-text hover:border-accent'
                  }`}
                >
                  {presetId}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowRanges(true)}
              aria-pressed={config.presetId === 'custom'}
              className={`rounded-md border py-1.5 text-xs font-medium ${
                config.presetId === 'custom'
                  ? 'border-accent bg-accent text-accent-fg font-semibold'
                  : 'border-border bg-surface-2 text-muted'
              }`}
            >
              Custom
            </button>
          </div>

          {showRanges && (
            <div className="mt-3 space-y-3 rounded-lg border border-border bg-surface-2 p-3 text-xs">
              <div>
                <div className="font-semibold text-text">
                  Addition &amp; Subtraction (inverse)
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                        onChange={(e) => updateRangeField('addRange', field, e.target.value)}
                        className="mt-0.5 w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-text"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-semibold text-text">
                  Multiplication &amp; Division (inverse)
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                        onChange={(e) => updateRangeField('mulRange', field, e.target.value)}
                        className="mt-0.5 w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-text"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {!validation.valid && (
          <p role="alert" className="mt-4 text-xs font-medium text-danger">
            {validation.error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={!validation.valid}
            onClick={startSprint}
            className="w-full rounded-md bg-accent py-2.5 text-sm font-semibold text-accent-fg hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:px-6"
          >
            Start Sprint (Enter)
          </button>
          <span className="hidden text-xs text-muted sm:inline">
            Press <kbd className="rounded border border-border bg-surface-2 px-1 font-mono">Z</kbd> for Zen mode
          </span>
        </div>
      </div>
    </section>
  );
}
