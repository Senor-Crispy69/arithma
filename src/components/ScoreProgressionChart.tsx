import { useMemo, useState } from 'react';
import { stepCalendarDateKey, toLocalDateKey } from '../engine/scoring';
import type { SessionRecord } from '../engine/types';

type DurationFilter = '300' | '180' | '120' | '60' | '30' | 'all';
type RangeFilter = '7' | '30' | '90' | 'all';

const DURATION_OPTIONS: readonly { id: DurationFilter; label: string }[] = [
  { id: '30', label: '30s' },
  { id: '60', label: '60s' },
  { id: '120', label: '120s' },
  { id: '180', label: '180s' },
  { id: '300', label: '300s' },
  { id: 'all', label: 'All' },
];

const RANGE_OPTIONS: readonly { id: RangeFilter; label: string }[] = [
  { id: '7', label: '7D' },
  { id: '30', label: '30D' },
  { id: '90', label: '90D' },
  { id: 'all', label: 'All Time' },
];

const WINDOW = 10;

function Segmented<T extends string>({
  options,
  value,
  onChange,
  mono = false,
  label,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  mono?: boolean;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-bg p-0.5">
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`relative rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              mono ? 'font-mono' : ''
            } ${active ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function ScoreProgressionChart({ runs, limit = 60 }: { runs: readonly SessionRecord[]; limit?: number }) {
  const [duration, setDuration] = useState<DurationFilter>('all');
  const [range, setRange] = useState<RangeFilter>('all');
  const [hovered, setHovered] = useState<number | null>(null);

  const points = useMemo(() => {
    const cutoff = range === 'all' ? '' : stepCalendarDateKey(toLocalDateKey(new Date()), 1 - Number(range));
    const filtered = [...runs]
      .filter((r) => r.mode === 'sprint' && !r.incomplete)
      .filter((r) => duration === 'all' || Math.round(r.durationMs / 1000) === Number(duration))
      .filter((r) => toLocalDateKey(new Date(r.startedAt)) >= cutoff)
      .reverse();
    return filtered.map((run, i) => {
      const windowRuns = filtered.slice(Math.max(0, i - WINDOW + 1), i + 1);
      const avg = windowRuns.reduce((s, r) => s + r.solvedCount, 0) / windowRuns.length;
      return { run, score: run.solvedCount, avg: Math.round(avg * 10) / 10 };
    }).slice(-limit);
  }, [runs, duration, range, limit]);

  const width = 720;
  const height = 220;
  const padL = 40;
  const padR = 40;
  const padT = 24;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxScore = Math.max(10, ...points.map((p) => p.score));
  const yMax = Math.ceil(maxScore / 4) * 4;

  const xAt = (i: number) =>
    points.length <= 1 ? padL + innerW / 2 : padL + (i / (points.length - 1)) * innerW;
  const yAt = (v: number) => padT + innerH - (v / yMax) * innerH;

  const avgPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.avg).toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 1
      ? `${avgPath} L ${xAt(points.length - 1).toFixed(1)} ${yAt(0)} L ${xAt(0).toFixed(1)} ${yAt(0)} Z`
      : '';

  const focus = points[hovered ?? -1] ?? points[points.length - 1];

  return (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Score Progression &amp; {WINDOW}-Run Rolling Average
          </h2>
          <div className="mt-1 flex items-center gap-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-muted/60" />
              Individual Runs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded bg-accent" />
              {WINDOW}-Run Rolling Avg
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Sprint duration" options={DURATION_OPTIONS} value={duration} onChange={setDuration} />
          <Segmented label="Time range" options={RANGE_OPTIONS} value={range} onChange={setRange} mono />
        </div>
      </div>

      <div className="mb-3 flex min-h-[24px] flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-bg px-3 py-1.5 font-mono text-[11px]">
        {focus ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-text">Score {focus.score}</span>
              <span className="text-accent">
                {WINDOW}-avg {focus.avg}
              </span>
              <span className="text-muted">
                {focus.run.avgMs > 0 ? `${(focus.run.avgMs / 1000).toFixed(2)}s/prob` : '—/prob'}
              </span>
            </div>
            <span className="text-muted">
              {new Date(focus.run.startedAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </>
        ) : (
          <span className="text-muted">No sprint runs match these filters yet.</span>
        )}
      </div>

      {points.length > 0 && <div className="rounded-lg border border-border bg-bg p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Score progression and ${WINDOW}-run rolling average chart, ${points.length} runs`}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const v = yMax * (1 - f);
            const y = padT + innerH * f;
            return (
              <g key={f}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeDasharray={f === 1 ? undefined : '3 3'}
                />
                {f % 0.5 === 0 && (
                  <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="var(--muted)" className="font-mono">
                    {Math.round(v)}
                  </text>
                )}
              </g>
            );
          })}

          {points.length > 1 && (
            <>
              <path d={areaPath} fill="var(--accent)" fillOpacity="0.08" />
              <path
                key={`${duration}-${range}-${points.length}`}
                d={avgPath}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {points.map((p, i) => (
            <g
              key={p.run.id}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(i)}
              onFocus={() => setHovered(i)}
            >
              <circle cx={xAt(i)} cy={yAt(p.score)} r="12" fill="transparent" />
              <circle
                cx={xAt(i)}
                cy={yAt(p.score)}
                r={hovered === i ? 4.5 : 2.8}
                fill={hovered === i ? 'var(--accent)' : 'var(--muted)'}
                fillOpacity={hovered === i ? 1 : 0.6}
              />
            </g>
          ))}

        </svg>
        {points.length > 1 && <input type="range" aria-label="Inspect sprint score"
          className="block w-full accent-accent" min={1} max={points.length}
          value={hovered !== null && points[hovered] ? hovered + 1 : points.length}
          aria-valuetext={`Score ${focus?.score}, rolling average ${focus?.avg}`}
          onChange={e => setHovered(Number(e.target.value) - 1)} />}
      </div>}
    </div>
  );
}
