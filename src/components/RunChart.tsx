import { useMemo, useState } from 'react';
import type { StudioSettings } from '../engine/settings';
import { problemSeries, runMetrics, type ProblemSample } from '../engine/telemetry';
import type { SessionRecord } from '../engine/types';

const METRICS = [
  { id: 'graphRaw', label: 'Raw PPM', color: 'var(--muted)', dash: '5 5', field: 'rawPpm' },
  { id: 'graphNet', label: 'Net PPM', color: 'var(--accent)', dash: '', field: 'netPpm' },
  { id: 'graphAccuracy', label: 'Accuracy', color: 'var(--success)', dash: '2 4', field: 'accuracy' },
  { id: 'graphConsistency', label: 'Consistency', color: 'var(--text)', dash: '12 5', field: 'consistency' },
  { id: 'graphLatency', label: 'Latency', color: 'var(--warn)', dash: '', field: 'latencyMs' },
] as const;

const seconds = (ms: number) => (ms / 1000).toFixed(2) + 's';
const percent = (n: number) => Math.round(n) + '%';

function Plot({ run, studio }: { run: SessionRecord; studio: StudioSettings }) {
  const [index, setIndex] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<Partial<Record<typeof METRICS[number]['id'], boolean>>>({});
  const series = useMemo(() => problemSeries(run), [run]);
  const totals = runMetrics(run);
  const selected = Math.min(index ?? series.length - 1, series.length - 1);
  const sample = series[selected];
  const enabled = METRICS.filter(({ id }) => overrides[id] ?? studio[id]);
  const solved = series.filter(p => p.latencyMs !== null);
  const average = solved.length ? solved.reduce((sum, p) => sum + (p.latencyMs ?? 0), 0) / solved.length : 0;
  const spike = (p: ProblemSample) => (p.latencyMs ?? 0) > average + totals.sigmaMs;
  const ceiling = Math.ceil(Math.max(10, ...series.map(p => p.rawPpm)) / 4) * 4;
  const peakMs = Math.max(1, ...series.map(p => p.latencyMs ?? 0));
  const x = (i: number) => series.length < 2 ? 400 : (i * 800) / (series.length - 1);
  const y = (n: number, max: number) => 200 * (1 - n / max);
  const values = {
    graphRaw: totals.rawPpm.toFixed(1),
    graphNet: totals.keys ? totals.netPpm.toFixed(1) : '—',
    graphAccuracy: totals.keys ? percent(totals.accuracy) : '—',
    graphConsistency: totals.samples > 1 ? percent(totals.consistency) : '—',
    graphLatency: sample?.latencyMs != null ? seconds(sample.latencyMs) : '—',
  };

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Graph overlays"
        className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
        {METRICS.map(metric => {
          const { id, label, color, dash } = metric;
          const pressed = enabled.includes(metric);
          return (
            <button key={id} type="button" aria-pressed={pressed} disabled={!sample}
              onClick={() => setOverrides(prev => ({ ...prev, [id]: !pressed }))}
              className={`rounded-lg border px-2 py-2 text-left sm:px-3 ${pressed
                ? 'border-border bg-bg' : 'border-transparent text-muted'}`}>
              <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
                <svg width="16" height="9" aria-hidden="true">
                  {id === 'graphLatency'
                    ? [0, 5, 10].map((v, i) => <rect key={i} x={v} y={i * 2} width="3" height={9 - i * 2} fill={color} />)
                    : <path d="M0 5 H16" stroke={color} strokeWidth="2" strokeDasharray={dash} />}
                </svg>
                <span className={pressed ? '' : 'line-through'}>{label}</span>
              </span>
              <span className="mt-1 block font-mono text-sm font-medium tabular-nums sm:text-lg">
                {values[id]}
              </span>
            </button>
          );
        })}
        <div className="grid content-center gap-1 px-2 font-mono text-[11px] text-muted sm:hidden">
          <span>σ {totals.samples > 1 ? seconds(totals.sigmaMs) : '—'}</span>
          <span>CV {totals.samples > 1 ? percent(100 * totals.cv) : '—'}</span>
        </div>
      </div>

      {sample && enabled.length ? (
        <div className="space-y-2">
          <div className="flex flex-wrap justify-between gap-1 font-mono text-[11px] text-muted">
            <span>{ceiling} PPM</span>
            <span className="hidden sm:inline">
              {totals.samples > 1 ? `σ ${seconds(totals.sigmaMs)} · CV ${percent(100 * totals.cv)}` : 'σ and CV need two solves'}
            </span>
            <span>100%</span>
          </div>
          <svg viewBox="0 0 800 200" className="h-40 w-full cursor-crosshair overflow-visible sm:h-48"
            preserveAspectRatio="none" role="img" data-testid="run-graph"
            aria-label={`Run graph by problem. ${enabled.map(m => m.label).join(', ')}. ${series.length} attempts.`}
            onPointerMove={event => {
              const rect = event.currentTarget.getBoundingClientRect();
              setIndex(Math.max(0, Math.round((event.clientX - rect.left) / rect.width * (series.length - 1))));
            }}>
            {[0, 50, 100, 150, 200].map(v =>
              <path key={v} d={`M0 ${v} H800`} stroke="var(--border)" strokeDasharray={v < 200 ? '3 4' : undefined} />,
            )}
            {enabled.some(m => m.id === 'graphLatency') && series.map((p, i) => (
              <line key={i} x1={x(i)} x2={x(i)} y1={200} y2={y(p.latencyMs ?? 0, peakMs)}
                stroke={spike(p) ? 'var(--danger)' : 'var(--warn)'}
                strokeWidth={Math.min(22, 390 / series.length)} opacity={spike(p) ? 0.65 : 0.2} />
            ))}
            <path d={`M${x(selected)} 0 V200`} stroke="var(--muted)" vectorEffect="non-scaling-stroke" />
            {enabled.map(({ id, field, color, dash }) => {
              if (field === 'latencyMs') return null;
              const scale = field === 'accuracy' || field === 'consistency' ? 100 : ceiling;
              const valid = (p: ProblemSample) => field === 'consistency' ? p.samples > 1 : field === 'rawPpm' || p.keys > 0;
              const coords = series.map((p, i) => valid(p) ? `${x(i)},${y(p[field], scale)}` : '').join(' ');
              return (
                <g key={id}>
                  <polyline points={coords} fill="none" stroke={color} strokeDasharray={dash}
                    strokeWidth={id === 'graphNet' ? 2.5 : 1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  {valid(sample) && (
                    <circle cx={x(selected)} cy={y(sample[field], scale)} r="4.5" fill={color}
                      stroke="var(--surface)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                  )}
                </g>
              );
            })}
          </svg>
          <div className="flex flex-wrap justify-between font-mono text-[11px] text-muted">
            <span>1</span>
            <span>Problem {solved.length > 0 && `· peak ${seconds(peakMs)}`}</span>
            <span>{series.length}</span>
          </div>
          {series.length > 1 && (
            <input type="range" className="block w-full accent-accent" min={1} max={series.length}
              value={selected + 1} onChange={e => setIndex(Number(e.target.value) - 1)}
              aria-label="Inspect problem"
              aria-valuetext={`Problem ${selected + 1} of ${series.length}. ${sample.problem.display}`} />
          )}
          <output className="block rounded-lg bg-surface-2 p-3 text-xs">
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-mono text-muted">#{selected + 1} · {seconds(sample.dtMs)}</span>
              <strong className="min-w-0 flex-auto break-words">{sample.problem.display}</strong>
              {spike(sample) && <span className="font-semibold text-danger">Latency spike</span>}
              {sample.missed && <span className="font-semibold text-danger">Mistake</span>}
              {sample.assisted && <span className="font-semibold text-warn">Assisted</span>}
            </span>
            <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-muted">
              <span>{sample.rawPpm.toFixed(1)} raw PPM</span>
              {sample.keys > 0 && <>
                <span>{sample.netPpm.toFixed(1)} net PPM</span>
                <span>{percent(sample.accuracy)} accurate</span>
              </>}
              {sample.samples > 1 && <span>{percent(sample.consistency)} consistent</span>}
              <span>{sample.latencyMs === null ? 'Unsolved' : seconds(sample.latencyMs)}</span>
            </span>
          </output>
        </div>
      ) : (
        <p className="text-xs text-muted">
          {!sample ? 'No recorded attempts for this run. Finish a problem with replays enabled to see the graph.'
            : 'Select a metric above to show it on the graph.'}
        </p>
      )}
      {run.replayTruncated && <p role="status" className="text-xs text-warn">Only part of this run was recorded.</p>}
      <details className="text-xs leading-relaxed text-muted">
        <summary className="cursor-pointer text-accent">How to read this graph</summary>
        <p className="mt-1">The buttons show totals for the run and latency for the selected problem.
          Each point shows your pace so far. Raw PPM counts solves per minute. Net PPM multiplies that
          pace by the share of correct answer keys. Edits are excluded.</p>
        <p className="mt-1">The left scale shows PPM. The right shows accuracy and consistency.
          Consistency is 100% minus the coefficient of variation (CV), with a floor of 0%.
          CV divides the standard deviation of solve times (σ) by their mean. Bars show solve time
          relative to the longest solve. Spikes exceed the mean by more than one σ.</p>
      </details>
    </div>
  );
}

export function RunChart({ runs, studio, runId, onSelect }: {
  runs: readonly SessionRecord[];
  studio: StudioSettings;
  runId: string;
  onSelect: (id: string) => void;
}) {
  const selected = runs.find(r => r.id === runId) ?? runs.find(r => r.replay?.length) ?? runs[0];
  return (
    <section id="run-analysis" aria-labelledby="run-analysis-heading" tabIndex={-1}
      className="min-w-0 scroll-mt-4 space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="run-analysis-heading" className="text-lg font-semibold tracking-tight">Run analysis</h2>
        {selected && (
          <select value={selected.id} onChange={e => onSelect(e.target.value)}
            aria-label="Run to analyze" className="max-w-full rounded-md border border-border bg-bg px-2 py-2 text-xs sm:max-w-md">
            {runs.map(run => (
              <option value={run.id} key={run.id}>
                {new Date(run.startedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {run.configLabel} · {run.solvedCount} solved
              </option>
            ))}
          </select>
        )}
      </div>
      {selected ? <Plot key={selected.id} run={selected} studio={studio} /> :
        <p className="text-sm text-muted">Finish a run to compare your speed, accuracy and solve times.</p>}
    </section>
  );
}
