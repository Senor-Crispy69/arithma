import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ReplayButton } from './ReplayButton';
import {
  MAX_BACKUP_BYTES,
  parseAndValidateBackupJson,
  serializeBackupJson,
  serializeRunsCsv,
  type BackupImportSummary,
  type ArithmaBackupPayload,
} from '../engine/export';
import { toLocalDateKey } from '../engine/scoring';
import { normalizeStudio } from '../engine/settings';
import type { SessionMode } from '../engine/types';
import { useArithmaStore } from '../state/store';
import type { PersistedState } from '../state/storage';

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

const MODE_NAMES: Record<SessionMode, string> = {
  sprint: 'Sprint', practice: 'Practice', factoring: 'Factoring', carry: 'Carry', amc: 'AMC',
};
const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs font-medium text-muted hover:border-accent hover:text-text';

export function SessionArchive({ onAnalyze }: { onAnalyze: (runId: string) => void }) {
  const { state, restoreBackup, resetAllData } = useArithmaStore();
  const { studio } = state.prefs;
  const [archiveFilter, setArchiveFilter] = useState<'all' | SessionMode>(studio.historyFilter);
  const [search, setSearch] = useState('');
  const [visible, setVisible] = useState<number>(studio.archiveSize);
  const [importing, setImporting] = useState(false);

  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    payload: ArithmaBackupPayload;
    summary: BackupImportSummary;
  } | null>(null);
  const [importSuccessNotice, setImportSuccessNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => setArchiveFilter(studio.historyFilter), [studio.historyFilter]);
  useEffect(() => setVisible(studio.archiveSize), [studio.archiveSize, archiveFilter, search]);

  const todayKey = toLocalDateKey(new Date());
  const query = search.trim().toLowerCase();
  const matchingRuns = state.runs.filter(r =>
    (archiveFilter === 'all' || r.mode === archiveFilter) &&
    (!query || [r.configLabel, r.mode, r.isPB ? 'PB' : '', r.drill ? 'drill' : '', toLocalDateKey(new Date(r.startedAt))]
      .join(' ').toLowerCase().includes(query)),
  );
  const archiveRuns = matchingRuns.slice(0, visible);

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
    setPendingImport(null);
    setConfirmReset(false);

    if (file.size > MAX_BACKUP_BYTES) {
      setImportError('Backup file exceeds the 2 MB size limit.');
      return;
    }

    setImporting(true);
    try {
      const res = parseAndValidateBackupJson(await file.text(), file.size);
      if (res.ok) setPendingImport({ payload: res.payload, summary: res.summary });
      else setImportError(res.error);
    } catch {
      setImportError('Could not read this backup. Try a different JSON file.');
    } finally {
      setImporting(false);
    }
  };

  const confirmRestore = () => {
    if (!pendingImport) return;
    const p = pendingImport.payload;
    const restored: PersistedState = {
      meta: p.meta,
      prefs: {
        ...state.prefs,
        studio: normalizeStudio(p.prefs.studio),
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
    onAnalyze('');
    setSearch('');
    setArchiveFilter(restored.prefs.studio.historyFilter);
    setConfirmReset(false);
    setImportSuccessNotice(
      `Restored ${pendingImport.summary.runsCount} runs, ${pendingImport.summary.pbsCount} PBs, and ${pendingImport.summary.practicedTricksCount} practiced tricks.`,
    );
    setPendingImport(null);
  };

  return (
    <div id="archive" tabIndex={-1} className="scroll-mt-4 rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex max-w-full flex-wrap items-center gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Recent Runs ({matchingRuns.length})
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
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium ${
                  archiveFilter === id ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)}
            className="min-w-0 max-w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs placeholder:text-muted"
            placeholder="Date, config, PB, drill…" aria-label="Search run history" />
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
            hidden
            disabled={importing}
            aria-label="Import JSON backup file"
          />
          <button type="button" disabled={importing} onClick={() => fileInputRef.current?.click()} className={btn}>
            Import JSON
          </button>
          {!confirmReset ? (
            <button
              type="button"
              disabled={importing}
              onClick={() => { setConfirmReset(true); setPendingImport(null); }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-3 py-1.5 text-xs font-medium text-muted hover:border-danger hover:text-danger"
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
                  setSearch('');
                  onAnalyze('');
                  setArchiveFilter('all');
                  setImportError(null);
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

      {importing && <p role="status" className="p-4 text-xs text-muted">Reading backup…</p>}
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
                <strong className="text-text">Restore this backup?</strong>{' '}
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
        <p className="px-4 py-6 text-center text-xs text-muted">{state.runs.length ? 'No runs match your filters.' : 'No completed runs recorded yet.'}</p>
      ) : (
        <div className="overflow-x-auto" role="region" tabIndex={0} aria-label="Filtered history">
          <table data-testid="recent-runs-table" className="block w-full text-left text-xs lg:table">
            <thead className="hidden border-b border-border bg-bg/60 text-[11px] uppercase tracking-wider text-muted lg:table-header-group lg:[&_th]:px-2">
              <tr>
                <th className="px-4 py-2.5 font-medium">Review</th>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Config / Scope</th>
                <th className="px-4 py-2.5 font-medium">Duration</th>
                <th className="px-4 py-2.5 font-medium">Score</th>
                <th className="px-4 py-2.5 font-medium">Avg Solve</th>
                <th className="px-4 py-2.5 font-medium">Bottleneck</th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-border font-mono lg:table-row-group">
              {archiveRuns.map((run) => (
                <tr key={run.id} className="grid grid-cols-4 items-center gap-y-2 px-4 py-4 hover:bg-surface-2/40 lg:table-row lg:[&>td]:px-2 lg:[&>td]:py-2.5">
                  <td className="order-last col-span-4 font-sans">
                    <div className="flex items-center gap-2">
                      {run.replay?.length ? <ReplayButton run={run} /> : null}
                      <button type="button" className="py-1.5 text-xs text-accent hover:underline"
                        onClick={() => onAnalyze(run.id)}>Analyze</button>
                    </div>
                  </td>
                  <td className="col-span-2 text-muted">
                    {new Date(run.startedAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="col-span-2 text-right font-sans lg:text-left">
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                      {MODE_NAMES[run.mode]}
                    </span>
                    {run.incomplete && <span className="ml-1 text-warn">Partial</span>}
                    {run.drill && <span className="ml-1 text-muted">Drill</span>}
                    {run.isPB && (
                      <span className="ml-1.5 rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-fg">
                        PB
                      </span>
                    )}
                  </td>
                  <td className="col-span-4 break-words font-sans text-text lg:max-w-[14rem]" title={run.configLabel}>
                    {run.configLabel}
                  </td>
                  <td className="text-muted">
                    <span className="block text-[10px] lg:hidden">Duration</span>
                    {Math.round(run.durationMs / 1000)}s
                  </td>
                  <td className="font-semibold text-text">
                    <span className="block text-[10px] font-normal text-muted lg:hidden">Score</span>
                    {run.solvedCount}
                  </td>
                  <td className="text-muted">
                    <span className="block text-[10px] lg:hidden">Avg solve</span>
                    {run.avgMs > 0 ? `${(run.avgMs / 1000).toFixed(2)}s` : '—'}
                  </td>
                  <td className="text-muted">
                    <span className="block text-[10px] lg:hidden">Slowest</span>
                    {run.slowestOp?.toUpperCase() ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {matchingRuns.length > visible && (
        <button type="button" className="w-full border-t border-border p-3 text-xs text-accent hover:underline"
          onClick={() => setVisible(n => n + studio.archiveSize)}>
          Show more runs ({visible} of {matchingRuns.length})
        </button>
      )}
    </div>
  );
}
