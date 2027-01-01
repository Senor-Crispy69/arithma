import { useEffect, useMemo, useState } from 'react';
import { SessionArchive } from '../components/SessionArchive';
import { LevelProgress } from '../components/LevelProgress';
import { RunChart } from '../components/RunChart';
import { WeaknessFinder } from '../components/WeaknessFinder';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { MasteryRing } from '../components/MasteryRing';
import { ScoreProgressionChart } from '../components/ScoreProgressionChart';
import { AMC_TOPICS } from '../engine/amc';
import { CARRY_RUNGS, resolveCarryStage } from '../engine/carry';
import { FACTORING_TOPICS } from '../engine/factoring';
import { computeMasteryPercent, mapSlowestOperationToPractice } from '../engine/mastery';
import { computeStreaks, getConfigFingerprint, toLocalDateKey } from '../engine/scoring';
import type { DrillTarget } from '../engine/weakness';
import { DEFAULT_SPRINT_CONFIG, SPRINT_PRESETS } from '../engine/sprint';
import { ALL_TRICKS, TRICKS_BY_FAMILY, TRICK_FAMILIES } from '../engine/tricks';
import type {
  Operation,
  PracticeSetup,
} from '../engine/types';
import { useCloudSync } from '../state/cloudSync';
import { useArithmaStore } from '../state/store';

const MASTERED_THRESHOLD = 80;

const OP_LABELS: Record<Operation, { name: string; symbol: string }> = {
  add: { name: 'Addition', symbol: '+' },
  sub: { name: 'Subtraction', symbol: '−' },
  mul: { name: 'Multiplication', symbol: '×' },
  div: { name: 'Division', symbol: '÷' },
};

function jumpTo(id: string) {
  const section = document.getElementById(id);
  section?.focus({ preventScroll: true });
  section?.scrollIntoView?.({ block: 'start' });
}

function formatTime(ms: number) {
  const seconds = Math.round(ms / 1000);
  const mins = Math.floor(seconds / 60);
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m`
    : mins === 0 ? `${seconds}s` : `${mins}m ${seconds % 60}s`;
}

interface StatsScreenProps {
  onDrill: (target: DrillTarget) => void;
  onGoSprint: () => void;
  onLaunchPractice: (setup: PracticeSetup, showMulSwitcher: boolean) => void;
}

export function StatsScreen({ onGoSprint, onLaunchPractice, onDrill }: StatsScreenProps) {
  const { state, updatePrefs } = useArithmaStore();
  const cloud = useCloudSync();
  const { studio } = state.prefs;
  const [showCustomPBs, setShowCustomPBs] = useState(studio.expandPBs);
  const [showTrickBreakdown, setShowTrickBreakdown] = useState(studio.expandMastery);
  const [runId, setRunId] = useState('');

  useEffect(() => setShowCustomPBs(studio.expandPBs), [studio.expandPBs]);
  useEffect(() => setShowTrickBreakdown(studio.expandMastery), [studio.expandMastery]);

  const todayKey = toLocalDateKey(new Date());
  const streaks = useMemo(
    () => computeStreaks(state.activity, todayKey),
    [state.activity, todayKey],
  );

  const cleanRate = useMemo(() => {
    const masteryRecords = Object.values(state.mastery);
    const totalAttempts = masteryRecords.reduce((s, m) => s + m.totalAttempts, 0);
    const cleanAttempts = masteryRecords.reduce((s, m) => s + m.cleanAttempts, 0);
    if (totalAttempts === 0) return null;
    return Math.round((cleanAttempts / totalAttempts) * 100);
  }, [state.mastery]);

  const records = useMemo(() => {
    const presets = ['gentle', 'standard', 'heavy'] as const;
    const durations = [30, 60, 120, 180, 300] as const;
    return presets.map(presetId => ({
      presetId,
      cells: durations.map(durationSeconds => {
        const config = { ...DEFAULT_SPRINT_CONFIG, ...SPRINT_PRESETS[presetId], presetId, durationSeconds };
        const fingerprint = getConfigFingerprint(config);
        return { config, fingerprint, pb: state.pbs[fingerprint] };
      }),
    }));
  }, [state.pbs]);

  const customPBs = useMemo(() => {
    const known = new Set(records.flatMap(row => row.cells.map(cell => cell.fingerprint)));
    return Object.values(state.pbs)
      .filter(pb => !known.has(pb.fingerprint))
      .sort((a, b) => b.achievedAt.localeCompare(a.achievedAt));
  }, [state.pbs, records]);

  const opAverages = useMemo(() => {
    return (['add', 'sub', 'mul', 'div'] as const).map((op) => {
      const stat = state.opStats[op];
      const avgMs = stat.solved > 0 ? Math.round(stat.totalMs / stat.solved) : null;
      return { op, solved: stat.solved, avgMs };
    });
  }, [state.opStats]);

  const maxOpAvgMs = Math.max(
    1,
    ...opAverages.map((o) => o.avgMs ?? 0),
  );

  const { totalSolved, totalPracticeMs, todayMs } = useMemo(() => {
    let totalSolved = 0;
    let totalPracticeMs = 0;
    let todayMs = 0;
    for (const run of state.runs) {
      totalSolved += run.solvedCount;
      totalPracticeMs += run.durationMs;
      if (toLocalDateKey(new Date(run.startedAt)) === todayKey) todayMs += run.durationMs;
    }
    return { totalSolved, totalPracticeMs, todayMs };
  }, [state.runs, todayKey]);
  const masteredCount = Object.values(state.mastery).filter(
    (m) => computeMasteryPercent(m) >= MASTERED_THRESHOLD,
  ).length;
  const masteryRingLen = 2 * Math.PI * 40;
  const btn =
    'inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs font-medium text-muted hover:border-accent hover:text-text';

  return (
    <section aria-label="Statistics Dashboard" className="w-full overflow-x-clip">
      <div className="stage-px w-full space-y-5 pb-16 pt-6 sm:space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Statistics</h1>
            <p className="mt-1 text-xs text-muted">
              {state.runs.length} saved {state.runs.length === 1 ? 'run' : 'runs'} ·{' '}
              {cloud.user
                ? `${cleanRate !== null ? `${cleanRate}% clean practice solves · ` : ''}${cloud.profile?.handle ? `@${cloud.profile.handle}` : 'Cloud profile'}`
                : cleanRate !== null
                  ? `${cleanRate}% clean practice solves`
                  : 'Local profile'}
            </p>
          </div>
          <nav aria-label="Statistics sections" className="flex flex-wrap gap-1 sm:gap-2">
            <button type="button" className={btn} onClick={() => jumpTo('weakness-finder')}>Weaknesses</button>
            <button type="button" className={btn} onClick={() => jumpTo('run-analysis')}>Analysis</button>
            <button type="button" className={btn} onClick={() => jumpTo('archive')}>History<span className="hidden sm:inline"> &amp; backups</span></button>
          </nav>
        </div>

        <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
          <dl className="grid grid-cols-2 items-center gap-4 rounded-xl border border-border bg-surface p-4 sm:grid-cols-4 sm:p-5">
            <div>
              <dt className="text-xs text-muted">Problems solved</dt>
              <dd data-testid="kpi-total-solved" className="mt-1 font-mono text-xl font-semibold tabular-nums text-accent">{totalSolved}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Daily streak</dt>
              <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">
                <span data-testid="kpi-current-streak">{streaks.currentStreak}</span>
                <span className="ml-1 text-[11px] font-normal text-muted">/ best {streaks.longestStreak}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Today</dt>
              <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatTime(todayMs)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Total time</dt>
              <dd className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatTime(totalPracticeMs)}</dd>
            </div>
          </dl>
          <LevelProgress />
        </div>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <WeaknessFinder onDrill={onDrill} />
          <RunChart runs={state.runs} studio={studio} runId={runId} onSelect={setRunId} />
        </div>

        <SectionRule index="01" title="Personal bests" note="Sprint · All four operations" />
        <div className="rounded-xl border border-border bg-surface p-3 sm:p-5">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <h2 className="text-lg font-semibold tracking-tight">Personal bests matrix</h2>
            <span className="text-xs text-muted">Select a cell to set up that sprint</span>
          </div>
          <table className="w-full table-fixed text-center text-xs tabular-nums">
            <thead className="font-mono text-[11px] text-muted sm:text-xs">
              <tr>
                <th className="w-[23%] text-left font-normal sm:w-1/6">Preset</th>
                {records[0]?.cells.map(({ config }) => (
                  <th key={config.durationSeconds} className="pb-1 font-normal">{config.durationSeconds}s</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map(({ presetId, cells }) => (
                <tr key={presetId}>
                  <th scope="row" className="text-left text-[11px] font-medium capitalize sm:text-sm">{presetId}</th>
                  {cells.map(({ config, fingerprint, pb }) => (
                    <td key={fingerprint} className="p-0.5">
                      <button type="button"
                        data-testid={presetId === 'standard' ? `pb-spotlight-${config.durationSeconds}` : undefined}
                        aria-label={`${presetId} ${config.durationSeconds}s, ${pb ? `${pb.solvedCount} solved, ${pb.ppm} PPM` : 'no runs'}`}
                        onClick={() => { updatePrefs({ lastSprintConfig: config }); onGoSprint(); }}
                        title={pb ? `${pb.ppm} PPM · ${(pb.avgTimeMs / 1000).toFixed(2)}s avg · ${new Date(pb.achievedAt).toLocaleDateString()}` : 'No runs'}
                        className={`min-h-11 w-full rounded-md border border-transparent font-mono text-sm hover:border-accent sm:min-h-16 sm:text-lg ${pb ? 'bg-surface-2 font-semibold text-accent' : 'bg-bg text-muted'}`}>
                        {pb ? pb.solvedCount : '—'}
                        {pb && <span className="hidden text-[11px] font-normal text-muted sm:block">{pb.ppm} PPM</span>}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {customPBs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCustomPBs((v) => !v)}
              className="mt-3 text-xs font-medium text-accent hover:underline"
            >
              {showCustomPBs ? 'Hide custom-config PBs' : `Show ${customPBs.length} custom-config PB(s)`}
            </button>
          )}
          {showCustomPBs && customPBs.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-bg/60 text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Config</th>
                    <th className="px-3 py-2 font-medium">Solved</th>
                    <th className="px-3 py-2 font-medium">PPM</th>
                    <th className="px-3 py-2 font-medium">Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono">
                  {customPBs.map((pb) => (
                    <tr key={pb.fingerprint}>
                      <td className="px-3 py-2 font-sans text-text">{pb.configLabel}</td>
                      <td className="px-3 py-2 tabular-nums">{pb.solvedCount}</td>
                      <td className="px-3 py-2 tabular-nums">{pb.ppm}</td>
                      <td className="px-3 py-2 tabular-nums">{(pb.avgTimeMs / 1000).toFixed(2)}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {studio.showTrends && <>
          <SectionRule index="02" title="Sprint trends" note="Rolling 10-run average" />
          <ScoreProgressionChart runs={state.runs} limit={studio.graphPoints} />
        </>}

        <SectionRule index={studio.showTrends ? '03' : '02'} title="Activity" note="52 weeks" />
        <CalendarHeatmap activity={state.activity} weekStartsMonday={studio.weekStartsMonday} />

        <SectionRule index={studio.showTrends ? '04' : '03'} title="Operations & mastery" note="Weighted Telemetry" />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Operation Speed Breakdown</h2>
              <span className="font-mono text-[11px] text-muted">Weighted avg across all runs</span>
            </div>
            <div className="space-y-3.5">
              {opAverages.map(({ op, solved, avgMs }, i) => {
                const pct = avgMs !== null ? Math.max(6, Math.round((avgMs / maxOpAvgMs) * 100)) : 0;
                const mapping = mapSlowestOperationToPractice(op);
                return (
                  <div key={op} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-medium text-text">
                        <span className="flex h-5 w-5 items-center justify-center rounded bg-surface-2 font-mono text-xs font-semibold text-accent">
                          {OP_LABELS[op].symbol}
                        </span>
                        <span>{OP_LABELS[op].name}</span>
                      </span>
                      <span className="flex items-center gap-3 font-mono text-xs text-muted">
                        <span>
                          <strong className="text-text">{avgMs !== null ? `${(avgMs / 1000).toFixed(2)}s` : '—'}</strong>
                          <span className="ml-2 text-[11px]">({solved} solved)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchPractice(
                              {
                                scope: { kind: 'family', familyId: mapping.familyId },
                                timed: false,
                                durationSeconds: 60,
                              },
                              mapping.showMulFamilySwitcher,
                            )
                          }
                          className="rounded-md border border-border px-2 py-0.5 font-sans text-[11px] text-muted hover:border-accent hover:text-text"
                        >
                          Drill →
                        </button>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-bg">
                      {avgMs !== null && (
                        <div
                          className="stats-bar h-full rounded-full bg-accent"
                          style={{ width: `${pct}%`, animationDelay: `${i * 0.08}s` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col items-center justify-between rounded-xl border border-border bg-surface p-5 text-center">
            <h2 className="w-full text-left text-xs font-semibold uppercase tracking-wider text-muted">Trick Mastery</h2>
            <div className="relative my-4 flex items-center justify-center">
              <svg width="116" height="116" viewBox="0 0 108 108" aria-hidden="true">
                <circle cx="54" cy="54" r="40" fill="none" stroke="var(--border)" strokeWidth="7" />
                <circle
                  cx="54"
                  cy="54"
                  r="40"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={masteryRingLen}
                  strokeDashoffset={masteryRingLen * (1 - masteredCount / ALL_TRICKS.length)}
                  transform="rotate(-90 54 54)"
                  className="stats-ring"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="font-mono text-xl font-bold text-text">
                  {masteredCount}
                  <span className="text-xs font-normal text-muted">/{ALL_TRICKS.length}</span>
                </span>
                <span className="font-mono text-[10px] text-accent">{Math.round((masteredCount / ALL_TRICKS.length) * 100)}%</span>
              </div>
            </div>
            <p className="text-[11px] text-muted">
              {ALL_TRICKS.length - masteredCount} techniques left to reach {MASTERED_THRESHOLD}%+ mastery.
            </p>
            <button
              type="button"
              onClick={() => setShowTrickBreakdown((v) => !v)}
              aria-expanded={showTrickBreakdown}
              className="mt-3 text-xs font-medium text-accent hover:underline"
            >
              {showTrickBreakdown ? 'Hide per-trick breakdown' : 'Show per-trick breakdown'}
            </button>
          </div>
        </div>

        {showTrickBreakdown && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {TRICK_FAMILIES.map((fam) => (
              <div key={fam.id} className="rounded-xl border border-border bg-surface p-3">
                <h3 className="mb-2 border-b border-border pb-1.5 text-xs font-semibold text-text">
                  <span className="mr-1.5 font-mono text-accent">{fam.operationSymbol}</span>
                  {fam.title}
                </h3>
                <ul className="space-y-1">
                  {TRICKS_BY_FAMILY[fam.id].map((trick) => {
                    const rec = state.mastery[trick.id];
                    const pct = computeMasteryPercent(rec);
                    return (
                      <li key={trick.id}>
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchPractice(
                              { scope: { kind: 'trick', trickId: trick.id }, timed: false, durationSeconds: 60 },
                              false,
                            )
                          }
                          className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-surface-2"
                        >
                          <span className="truncate text-text">{trick.title}</span>
                          <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-muted">
                            <span>{rec.meanCleanMs !== null ? `${(rec.meanCleanMs / 1000).toFixed(2)}s` : '—'}</span>
                            <MasteryRing percent={pct} size={24} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="mb-2.5 flex items-center justify-between border-b border-border pb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Carry Ladder (5)
              </h3>
              <span className="font-mono text-[11px] text-muted">Auto-Fade</span>
            </div>
            <ul className="space-y-1.5">
              {CARRY_RUNGS.map((rung) => {
                const rec = state.carryMastery[rung.id];
                const pct = computeMasteryPercent(rec);
                const stage = resolveCarryStage('auto', pct);
                const stageTag =
                  stage === 'split' ? 'Split' : stage === 'ghost' ? 'Ghost' : 'Raw';
                return (
                  <li
                    key={rung.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate text-text">
                      <span className="mr-1.5 font-mono text-accent">
                        0{rung.order}
                      </span>
                      {rung.title}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-muted">
                      <span className="text-[10px]">{stageTag}</span>
                      <MasteryRing percent={pct} size={22} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="mb-2.5 flex items-center justify-between border-b border-border pb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Factoring Identities (7)
              </h3>
              <span className="font-mono text-[11px] text-muted">Symbolic Z[x, y]</span>
            </div>
            <ul className="space-y-1.5">
              {FACTORING_TOPICS.map((topic) => {
                const rec = state.factoringMastery[topic.id];
                const pct = computeMasteryPercent(rec);
                return (
                  <li
                    key={topic.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate text-text">
                      <span className="mr-1.5 font-mono text-accent">{topic.symbol}</span>
                      {topic.title}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-muted">
                      <span>
                        {rec.meanCleanMs !== null
                          ? `${(rec.meanCleanMs / 1000).toFixed(2)}s`
                          : '—'}
                      </span>
                      <MasteryRing percent={pct} size={22} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="mb-2.5 flex items-center justify-between border-b border-border pb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                AMC 10/12 Archetypes (6)
              </h3>
              <span className="font-mono text-[11px] text-muted">Q1–10 · Q11–18 · Q19–25</span>
            </div>
            <ul className="space-y-1.5">
              {AMC_TOPICS.map((topic) => {
                const rec = state.amcMastery[topic.id];
                const pct = computeMasteryPercent(rec);
                return (
                  <li
                    key={topic.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate text-text">
                      <span className="mr-1.5 font-mono text-accent">{topic.symbol}</span>
                      {topic.title}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-muted">
                      <span>
                        {rec.meanCleanMs !== null
                          ? `${(rec.meanCleanMs / 1000).toFixed(1)}s`
                          : '—'}
                      </span>
                      <MasteryRing percent={pct} size={22} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <SectionRule index={studio.showTrends ? '05' : '04'} title="Session archive" note={`${state.runs.length} ${state.runs.length === 1 ? 'entry' : 'entries'}`} />

        <SessionArchive onAnalyze={id => {
          setRunId(id);
          if (id) jumpTo('run-analysis');
        }} />
      </div>
    </section>
  );
}

function SectionRule({ index, title, note }: { index: string; title: string; note?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[11px] font-semibold text-accent">{index}</span>
      <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
        {title}
      </span>
      <span className="relative h-px flex-1 overflow-hidden">
        <span className="stats-rule absolute inset-0 bg-border" />
      </span>
      {note && <span className="hidden whitespace-nowrap font-mono text-[11px] text-muted sm:inline">{note}</span>}
    </div>
  );
}
