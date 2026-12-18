import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { MasteryRing } from '../components/MasteryRing';
import { ProgressChart } from '../components/ProgressChart';
import {
  MAX_BACKUP_BYTES,
  parseAndValidateBackupJson,
  serializeBackupJson,
  serializeRunsCsv,
  type BackupImportSummary,
  type CalxBackupPayload,
} from '../engine/export';
import { computeMasteryPercent, mapSlowestOperationToPractice } from '../engine/mastery';
import { computeStreaks, getConfigFingerprint, toLocalDateKey } from '../engine/scoring';
import { DEFAULT_SPRINT_CONFIG } from '../engine/sprint';
import { TRICKS_BY_FAMILY, TRICK_FAMILIES } from '../engine/tricks';
import type {
  Operation,
  PracticeSetup,
  SprintDurationSeconds,
} from '../engine/types';
import { useCalxStore } from '../state/store';
import type { PersistedState } from '../state/storage';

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
  const { state, restoreBackup, resetAllData } = useCalxStore();

  const [showCustomPBs, setShowCustomPBs] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    payload: CalxBackupPayload;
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
    return ([30, 60, 120] as const satisfies readonly SprintDurationSeconds[]).map((dur) => {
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
    triggerDownload(`calx-runs-${todayKey}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    const json = serializeBackupJson(state);
    triggerDownload(`calx-backup-${todayKey}.json`, json, 'application/json');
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
        themeId: p.prefs.themeId as PersistedState['prefs']['themeId'],
      },
      runs: p.runs,
      pbs: p.pbs,
      opStats: p.opStats,
      mastery: p.mastery,
      activity: p.activity,
    };
    restoreBackup(restored);
    setImportSuccessNotice(
      `Restored ${pendingImport.summary.runsCount} runs, ${pendingImport.summary.pbsCount} PBs, and ${pendingImport.summary.practicedTricksCount} practiced tricks.`,
    );
    setPendingImport(null);
  };

  return (
    <section
      aria-label="Statistics Dashboard"
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-bold text-text">Telemetry &amp; Stats</h1>
          <p className="mt-0.5 text-xs text-muted">
            All streaks, personal bests, and trick mastery computed locally from browser storage.
          </p>
        </div>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Current Streak</div>
          <div
            data-testid="kpi-current-streak"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-accent"
          >
            {streaks.currentStreak} <span className="text-xs font-normal text-muted">days</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Longest Streak</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-text">
            {streaks.longestStreak} <span className="text-xs font-normal text-muted">days</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Total Solved</div>
          <div
            data-testid="kpi-total-solved"
            className="mt-1 font-mono text-2xl font-bold tabular-nums text-text"
          >
            {totalSolved}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Practice Clean Rate</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-success">
            {cleanRate !== null ? `${cleanRate}%` : '—'}
          </div>
        </div>
      </div>

      {/* Standard Personal Bests Showcase */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-text">Personal Bests (Standard Preset)</h2>
            <p className="text-xs text-muted">Canonical 4-operation Standard range records</p>
          </div>
          {customPBs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCustomPBs((v) => !v)}
              className="text-xs font-medium text-accent hover:underline"
            >
              {showCustomPBs ? 'Hide custom PBs' : `Show ${customPBs.length} custom PB(s)`}
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {standardFingerprints.map(({ durationSeconds, pb }) => (
            <div
              key={durationSeconds}
              data-testid={`pb-spotlight-${durationSeconds}`}
              className="rounded-lg border border-border bg-surface-2 p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-accent">
                  {durationSeconds}s Standard
                </span>
                {pb && (
                  <span className="font-mono text-[11px] text-muted">{pb.ppm} PPM</span>
                )}
              </div>
              {pb ? (
                <div className="mt-2">
                  <div className="font-mono text-2xl font-bold tabular-nums text-text">
                    {pb.solvedCount} <span className="text-xs font-normal text-muted">solved</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted">
                    {pb.avgTimeMs} ms/problem
                  </div>
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-muted">No record yet</span>
                  <button
                    type="button"
                    onClick={onGoSprint}
                    className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] text-text hover:border-accent"
                  >
                    Run →
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {showCustomPBs && customPBs.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Config</th>
                  <th className="px-3 py-2 font-medium">Solved</th>
                  <th className="px-3 py-2 font-medium">PPM</th>
                  <th className="px-3 py-2 font-medium">Avg ms</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customPBs.map((pb) => (
                  <tr key={pb.fingerprint}>
                    <td className="px-3 py-2 text-text">{pb.configLabel}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">{pb.solvedCount}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">{pb.ppm}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">{pb.avgTimeMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Progress Chart & Heatmap */}
      <ProgressChart runs={state.runs} />
      <CalendarHeatmap activity={state.activity} />

      {/* Per-Operation Speed Breakdown */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-bold text-text">Speed by Operation</h2>
        <p className="text-xs text-muted">Lifetime Sprint mean solve latency</p>
        <div className="mt-4 space-y-3">
          {opAverages.map(({ op, solved, avgMs }) => {
            const pct = avgMs !== null ? Math.max(8, Math.round((avgMs / maxOpAvgMs) * 100)) : 0;
            const mapping = mapSlowestOperationToPractice(op);
            return (
              <div key={op} className="flex flex-wrap items-center gap-3 text-xs">
                <div className="w-32 shrink-0 font-medium text-text">
                  <span className="mr-2 font-mono text-accent">{OP_LABELS[op].symbol}</span>
                  {OP_LABELS[op].name}
                </div>
                <div className="h-2.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-surface-2">
                  {avgMs !== null && (
                    <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                  )}
                </div>
                <div className="w-28 shrink-0 text-right font-mono tabular-nums text-text">
                  {avgMs !== null ? `${avgMs}ms (${solved})` : '—'}
                </div>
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
                  className="rounded border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-text hover:border-accent"
                >
                  Drill →
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Trick Mastery & Speed Breakdown */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-bold text-text">Mastery Across All 42 Tricks</h2>
        <p className="text-xs text-muted">Click any trick to launch targeted Practice</p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {TRICK_FAMILIES.map((fam) => (
            <div key={fam.id} className="rounded-lg border border-border bg-bg p-3">
              <div className="mb-2 flex items-center justify-between border-b border-border pb-1.5">
                <h3 className="text-xs font-bold text-text">
                  <span className="mr-1.5 font-mono text-accent">{fam.operationSymbol}</span>
                  {fam.title}
                </h3>
              </div>
              <ul className="space-y-1.5">
                {TRICKS_BY_FAMILY[fam.id].map((trick) => {
                  const rec = state.mastery[trick.id];
                  const pct = computeMasteryPercent(rec);
                  return (
                    <li key={trick.id}>
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchPractice(
                            {
                              scope: { kind: 'trick', trickId: trick.id },
                              timed: false,
                              durationSeconds: 60,
                            },
                            false,
                          )
                        }
                        className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-surface-2"
                      >
                        <span className="truncate text-text">{trick.title}</span>
                        <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-muted">
                          <span>
                            {rec.meanCleanMs !== null ? `${rec.meanCleanMs}ms` : '—'}
                          </span>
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
      </div>

      {/* Recent Runs Table */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-bold text-text">Recent Runs (Last 25)</h2>
        {recentRuns.length === 0 ? (
          <p className="mt-3 text-xs text-muted">No completed runs recorded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table
              data-testid="recent-runs-table"
              className="w-full text-left text-xs"
            >
              <thead className="border-b border-border text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Mode</th>
                  <th className="py-2 pr-3 font-medium">Config / Scope</th>
                  <th className="py-2 pr-3 font-medium">Solved</th>
                  <th className="py-2 pr-3 font-medium">Avg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {recentRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-2 pr-3 font-mono text-[11px] text-muted">
                      {new Date(run.startedAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2 pr-3 capitalize text-text">{run.mode}</td>
                    <td className="py-2 pr-3 text-text">
                      <span>{run.configLabel}</span>
                      {run.isPB && (
                        <span className="ml-2 rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-fg">
                          PB
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 font-mono tabular-nums text-text">
                      {run.solvedCount}
                    </td>
                    <td className="py-2 pr-3 font-mono tabular-nums text-muted">
                      {run.avgMs > 0 ? `${run.avgMs}ms` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Data Portability & Reset */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <h2 className="text-sm font-bold text-text">Data Export, Backup &amp; Reset</h2>
        <p className="mt-0.5 text-xs text-muted">
          Download CSV run logs, export a full JSON snapshot, restore from backup, or clear local data.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-accent"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-accent"
          >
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
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-accent"
          >
            Import JSON
          </button>

          <div className="ml-auto">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="rounded-md border border-danger/50 bg-surface-2 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger hover:text-bg"
              >
                Reset Data
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAllData();
                    setConfirmReset(false);
                    setImportSuccessNotice(null);
                  }}
                  className="rounded-md bg-danger px-3 py-1.5 text-xs font-semibold text-bg"
                >
                  Click again to permanently clear local history
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {importError && (
          <p role="alert" className="mt-3 text-xs font-medium text-danger">
            {importError}
          </p>
        )}

        {importSuccessNotice && (
          <p role="status" className="mt-3 text-xs font-medium text-success">
            {importSuccessNotice}
          </p>
        )}

        {pendingImport && (
          <div
            data-testid="import-confirm-card"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent bg-surface-2 p-3 text-xs"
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
              <button
                type="button"
                onClick={confirmRestore}
                className="rounded bg-accent px-3 py-1 font-semibold text-accent-fg"
              >
                Confirm Restore
              </button>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="rounded border border-border bg-surface px-2.5 py-1 text-text"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
