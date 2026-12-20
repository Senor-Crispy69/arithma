import { useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { MasteryRing } from '../components/MasteryRing';
import { ScoreProgressionChart } from '../components/ScoreProgressionChart';
import { AMC_TOPICS } from '../engine/amc';
import { CARRY_RUNGS, resolveCarryStage } from '../engine/carry';
import {
  MAX_BACKUP_BYTES,
  parseAndValidateBackupJson,
  serializeBackupJson,
  serializeRunsCsv,
  type BackupImportSummary,
  type ArithmaBackupPayload,
} from '../engine/export';
import { FACTORING_TOPICS } from '../engine/factoring';
import { computeMasteryPercent, mapSlowestOperationToPractice } from '../engine/mastery';
import { computeStreaks, getConfigFingerprint, toLocalDateKey } from '../engine/scoring';
import { DEFAULT_SPRINT_CONFIG } from '../engine/sprint';
import { TRICKS_BY_FAMILY, TRICK_FAMILIES } from '../engine/tricks';
import type {
  Operation,
  PracticeSetup,
  SprintDurationSeconds,
} from '../engine/types';
import { useArithmaStore } from '../state/store';
import type { PersistedState } from '../state/storage';

const MASTERED_THRESHOLD = 80;

const OP_LABELS: Record<Operation, { name: string; symbol: string }> = {
  add: { name: 'Addition', symbol: '+' },
  sub: { name: 'Subtraction', symbol: '−' },
  mul: { name: 'Multiplication', symbol: '×' },
  div: { name: 'Division', symbol: '÷' },
};

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface StatsScreenProps {
  onGoSprint: () => void;
  onLaunchPractice: (setup: PracticeSetup, showMulSwitcher: boolean) => void;
}

export function StatsScreen({ onGoSprint, onLaunchPractice }: StatsScreenProps) {
  const { state, restoreBackup, resetAllData } = useArithmaStore();

  const [showCustomPBs, setShowCustomPBs] = useState(false);
  const [showTrickBreakdown, setShowTrickBreakdown] = useState(false);
  const [archiveFilter, setArchiveFilter] = useState<
    'all' | 'sprint' | 'practice' | 'carry' | 'factoring' | 'amc'
  >('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    payload: ArithmaBackupPayload;
    summary: BackupImportSummary;
  } | null>(null);
  const [importSuccessNotice, setImportSuccessNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const todayKey = toLocalDateKey(new Date());
  const streaks = useMemo(
    () => computeStreaks(state.activity, todayKey),
    [state.activity, todayKey],
  );

  const totalSolved = useMemo(() => {
    const runSum = state.runs.reduce((sum, r) => sum + r.solvedCount, 0);
    return runSum;
  }, [state.runs]);

  const cleanRate = useMemo(() => {
    const masteryRecords = Object.values(state.mastery);
    const totalAttempts = masteryRecords.reduce((s, m) => s + m.totalAttempts, 0);
    const cleanAttempts = masteryRecords.reduce((s, m) => s + m.cleanAttempts, 0);
    if (totalAttempts === 0) return null;
    return Math.round((cleanAttempts / totalAttempts) * 100);
  }, [state.mastery]);

  const standardFingerprints = useMemo(() => {
    return ([30, 60, 120, 180, 300] as const satisfies readonly SprintDurationSeconds[]).map((dur) => {
      const fp = getConfigFingerprint({ ...DEFAULT_SPRINT_CONFIG, durationSeconds: dur });
      return { durationSeconds: dur, fingerprint: fp, pb: state.pbs[fp] ?? null };
    });
  }, [state.pbs]);

  const customPBs = useMemo(() => {
    const stdSet = new Set(standardFingerprints.map((s) => s.fingerprint));
    return Object.values(state.pbs)
      .filter((pb) => !stdSet.has(pb.fingerprint))
      .sort((a, b) => b.achievedAt.localeCompare(a.achievedAt));
  }, [state.pbs, standardFingerprints]);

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

  const recentRuns = state.runs.slice(0, 25);

  const handleExportCsv = () => {
    const csv = serializeRunsCsv(state.runs);
    triggerDownload(`arithma-runs-${todayKey}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    const json = serializeBackupJson(state);
    triggerDownload(`arithma-backup-${todayKey}.json`, json, 'application/json');
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSuccessNotice(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_BACKUP_BYTES) {
      setImportError('Backup file exceeds the 2 MB size limit.');
      return;
    }

    const text = await file.text();
    const res = parseAndValidateBackupJson(text, file.size);
    if (!res.ok) {
      setImportError(res.error);
      setPendingImport(null);
      return;
    }
    setPendingImport({ payload: res.payload, summary: res.summary });
  };

  const confirmRestore = () => {
    if (!pendingImport) return;
    const p = pendingImport.payload;
    const restored: PersistedState = {
      meta: p.meta,
      prefs: {
        ...state.prefs,
        sound: p.prefs.sound,
        reducedMotion: p.prefs.reducedMotion,
        keypad: p.prefs.keypad,
        lastSprintConfig: p.prefs.lastSprintConfig,
        lastPracticeSetup: p.prefs.lastPracticeSetup,
        lastFactoringSetup:
          p.prefs.lastFactoringSetup ?? state.prefs.lastFactoringSetup,
        lastAmcSetup: p.prefs.lastAmcSetup ?? state.prefs.lastAmcSetup,
        lastCarrySetup: p.prefs.lastCarrySetup ?? state.prefs.lastCarrySetup,
        themeId: p.prefs.themeId as PersistedState['prefs']['themeId'],
      },
      runs: p.runs,
      pbs: p.pbs,
      opStats: p.opStats,
      mastery: p.mastery,
      factoringMastery: p.factoringMastery,
      amcMastery: p.amcMastery,
      carryMastery: p.carryMastery,
      activity: p.activity,
    };
    restoreBackup(restored);
    setImportSuccessNotice(
      `Restored ${pendingImport.summary.runsCount} runs, ${pendingImport.summary.pbsCount} PBs, and ${pendingImport.summary.practicedTricksCount} practiced tricks.`,
    );
    setPendingImport(null);
  };

  const sprintRuns = state.runs.filter((r) => r.mode === 'sprint');
  const totalPracticeMs = state.runs.reduce((sum, r) => sum + r.durationMs, 0);
  const practicedLabel = (() => {
    const mins = Math.round(totalPracticeMs / 60_000);
    if (mins < 60) return `${mins}m`;
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  })();
  const masteredCount = Object.values(state.mastery).filter(
    (m) => computeMasteryPercent(m) >= MASTERED_THRESHOLD,
  ).length;
  const masteryRingLen = 2 * Math.PI * 40;
  const archiveRuns = recentRuns.filter((r) => archiveFilter === 'all' || r.mode === archiveFilter);
  const marqueeItems = [
    `${sprintRuns.length} SPRINTS`,
    `${totalSolved} SOLVED`,
    `${streaks.longestStreak}D PEAK STREAK`,
    `${masteredCount}/42 TRICKS`,
    `${practicedLabel.toUpperCase()} PRACTICED`,
  ];
  const btn =
    'inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-text';

  return (
    <section aria-label="Statistics Dashboard" className="w-full overflow-x-clip">
      <div className="mx-auto w-full max-w-5xl space-y-7 px-4 py-6 sm:px-6">
        <SectionRule index="01" title="Telemetry & Progression" note="Local-only · stored in this browser" />

        <div className="lp-rise flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-0.5">
            <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-5xl">Performance</h1>
            <p className="text-2xl font-medium tracking-tight text-muted sm:text-4xl">&amp; Progression Hub.</p>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
            {state.runs.length} runs logged
          </span>
        </div>

        {/* Profile + KPI card */}
        <div className="lp-rise rounded-xl border border-border bg-surface p-5 sm:p-6" style={{ '--delay': '0.08s' } as CSSProperties}>
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-2 font-mono text-lg font-semibold text-accent">
                L
              </div>
              <div>
                <div className="text-lg font-semibold tracking-tight text-text">Local Player</div>
                <p className="mt-0.5 text-xs text-muted">
                  Practice clean rate {cleanRate !== null ? `${cleanRate}%` : '—'} · Export a backup below
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div>
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent" aria-hidden="true">
                    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
                  </svg>
                  <span>Daily Streak</span>
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-text">
                  <span data-testid="kpi-current-streak">{streaks.currentStreak}</span>
                  <span className="ml-1 text-xs font-normal text-muted">/ best {streaks.longestStreak}</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted">Sprints</div>
                <div className="mt-1 font-mono text-xl font-bold text-text">{sprintRuns.length}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted">Problems Solved</div>
                <div data-testid="kpi-total-solved" className="mt-1 font-mono text-xl font-bold text-accent">
                  {totalSolved}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted">Time Practiced</div>
                <div className="mt-1 font-mono text-xl font-bold text-text">{practicedLabel}</div>
              </div>
            </div>
          </div>
        </div>

        <SectionRule index="02" title="Personal Bests Matrix" note="30s — 300s" />

        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Personal Bests Matrix</h2>
            <span className="font-mono text-[11px] text-muted">All-4-Ops · Standard Ranges</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {standardFingerprints.map(({ durationSeconds, pb }, i) => {
              const featured = durationSeconds === 120;
              return (
                <div
                  key={durationSeconds}
                  data-testid={`pb-spotlight-${durationSeconds}`}
                  className={`lp-rise flex flex-col justify-between rounded-lg border p-3.5 text-center transition-transform hover:-translate-y-0.5 ${
                    featured ? 'border-accent/50 bg-surface-2' : 'border-border bg-bg'
                  }`}
                  style={{ '--delay': `${0.1 + i * 0.06}s` } as CSSProperties}
                >
                  <div className="flex items-center justify-center gap-1.5 font-mono text-[11px] text-muted">
                    <span>{durationSeconds}s</span>
                    {featured && (
                      <span className="rounded bg-accent/15 px-1 py-0.5 text-[9px] font-medium text-accent">Default</span>
                    )}
                  </div>
                  <div className="my-2 font-mono text-3xl font-bold tracking-tight text-text">
                    {pb ? pb.solvedCount : '—'}
                  </div>
                  <div className="space-y-0.5 font-mono text-[10px] text-muted">
                    {pb ? (
                      <>
                        <div>
                          {(pb.avgTimeMs / 1000).toFixed(2)}s / prob · {pb.ppm} PPM
                        </div>
                        <div className="opacity-75">
                          {new Date(pb.achievedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </div>
                      </>
                    ) : (
                      <>
                        <div>No runs</div>
                        <button type="button" onClick={onGoSprint} className="text-accent hover:underline">
                          Run one →
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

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

        {/* Full-bleed ticker */}
        <div className="relative left-1/2 w-screen -translate-x-1/2">
          <div aria-hidden="true" className="stats-marquee-mask select-none overflow-hidden border-y border-border bg-surface/40 py-2.5">
            <div className="lp-marquee font-mono text-xs text-muted" style={{ '--dur': '40s' } as CSSProperties}>
              {[0, 1, 2, 3].flatMap((rep) =>
                marqueeItems.map((item) => (
                  <span key={`${rep}-${item}`} className="flex shrink-0 items-center">
                    <span>{item}</span>
                    <span className="mx-4 opacity-40">/</span>
                  </span>
                )),
              )}
            </div>
          </div>
        </div>

        <SectionRule index="03" title="Progression Curve" note="Rolling 10-Run Average" />
        <ScoreProgressionChart runs={state.runs} />

        <SectionRule index="04" title="Consistency Cadence" note="52 Weeks" />
        <CalendarHeatmap activity={state.activity} />

        <SectionRule index="05" title="Operation Breakdown & Mastery" note="Weighted Telemetry" />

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
                          <span className="ml-2 text-[11px] opacity-75">({solved} solved)</span>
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
                          className="rounded-md border border-border px-2 py-0.5 font-sans text-[11px] text-muted transition-colors hover:border-accent hover:text-text"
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
                  strokeDashoffset={masteryRingLen * (1 - masteredCount / 42)}
                  transform="rotate(-90 54 54)"
                  className="stats-ring"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="font-mono text-xl font-bold text-text">
                  {masteredCount}
                  <span className="text-xs font-normal text-muted">/42</span>
                </span>
                <span className="font-mono text-[10px] text-accent">{Math.round((masteredCount / 42) * 100)}%</span>
              </div>
            </div>
            <p className="text-[11px] text-muted">
              {42 - masteredCount} techniques left to reach {MASTERED_THRESHOLD}%+ mastery.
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

        <SectionRule index="06" title="Session Archive" note={`${state.runs.length} entries`} />

        <div className="rounded-xl border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div className="flex max-w-full flex-wrap items-center gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Recent Runs ({archiveRuns.length})
              </h2>
              <div
                role="group"
                aria-label="Filter runs"
                className="flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-border bg-bg p-0.5"
              >
                {(
                  [
                    ['all', 'All Runs'],
                    ['sprint', 'Sprints'],
                    ['practice', 'Practice'],
                    ['carry', 'Carry'],
                    ['factoring', 'Factoring'],
                    ['amc', 'AMC'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={archiveFilter === id}
                    onClick={() => setArchiveFilter(id)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      archiveFilter === id ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleExportCsv} className={btn}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 15V3" />
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <path d="m7 10 5 5 5-5" />
                </svg>
                Export CSV
              </button>
              <button type="button" onClick={handleExportJson} className={btn}>
                Export JSON
              </button>
              <input
                ref={fileInputRef}
                data-testid="import-json-input"
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Import JSON backup file"
              />
              <button type="button" onClick={() => fileInputRef.current?.click()} className={btn}>
                Import JSON
              </button>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-danger hover:text-danger"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  </svg>
                  Reset Data
                </button>
              ) : (
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetAllData();
                      setConfirmReset(false);
                      setImportSuccessNotice(null);
                    }}
                    className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-bg"
                  >
                    Click again to permanently clear local history
                  </button>
                  <button type="button" onClick={() => setConfirmReset(false)} className={btn}>
                    Cancel
                  </button>
                </span>
              )}
            </div>
          </div>

          {(importError || importSuccessNotice || pendingImport) && (
            <div className="border-b border-border px-4 py-3">
              {importError && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {importError}
                </p>
              )}
              {importSuccessNotice && (
                <p role="status" className="text-xs font-medium text-success">
                  {importSuccessNotice}
                </p>
              )}
              {pendingImport && (
                <div
                  data-testid="import-confirm-card"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent bg-surface-2 p-3 text-xs"
                >
                  <div>
                    <strong className="text-text">Ready to restore backup:</strong>{' '}
                    <span className="font-mono text-accent">
                      {pendingImport.summary.runsCount} runs, {pendingImport.summary.pbsCount} PBs,{' '}
                      {pendingImport.summary.practicedTricksCount} tricks
                    </span>
                    <span className="ml-1 text-muted">— replaces current local state.</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={confirmRestore} className="rounded bg-accent px-3 py-1 font-semibold text-accent-fg">
                      Confirm Restore
                    </button>
                    <button type="button" onClick={() => setPendingImport(null)} className="rounded border border-border bg-surface px-2.5 py-1 text-text">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {archiveRuns.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted">No completed runs recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table data-testid="recent-runs-table" className="w-full text-left text-xs">
                <thead className="border-b border-border bg-bg/60 text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Date</th>
                    <th className="px-4 py-2.5 font-medium">Type</th>
                    <th className="px-4 py-2.5 font-medium">Config / Scope</th>
                    <th className="px-4 py-2.5 font-medium">Duration</th>
                    <th className="px-4 py-2.5 font-medium">Score</th>
                    <th className="px-4 py-2.5 font-medium">Avg Solve</th>
                    <th className="px-4 py-2.5 font-medium">Bottleneck</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono">
                  {archiveRuns.map((run) => (
                    <tr key={run.id} className="transition-colors hover:bg-surface-2/40">
                      <td className="whitespace-nowrap px-4 py-2.5 text-muted">
                        {new Date(run.startedAt).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-sans">
                        <span className="rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                          {run.mode === 'sprint'
                            ? 'Sprint'
                            : run.mode === 'practice'
                              ? 'Practice'
                              : run.mode === 'carry'
                                ? 'Carry'
                                : run.mode === 'factoring'
                                  ? 'Factoring'
                                  : 'AMC'}
                        </span>
                        {run.isPB && (
                          <span className="ml-1.5 rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-fg">
                            PB
                          </span>
                        )}
                      </td>
                      <td className="max-w-[16rem] truncate px-4 py-2.5 font-sans text-text" title={run.configLabel}>
                        {run.configLabel}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-muted">{Math.round(run.durationMs / 1000)}s</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-text">{run.solvedCount}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-muted">
                        {run.avgMs > 0 ? `${(run.avgMs / 1000).toFixed(2)}s` : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-muted">
                        {run.slowestOp ? `${OP_LABELS[run.slowestOp].symbol} ${OP_LABELS[run.slowestOp].name.slice(0, 3)}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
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
