import { useMemo, useState } from 'react';
import type { SessionRecord } from '../engine/types';

interface ProgressChartProps {
  runs: readonly SessionRecord[];
}

export function ProgressChart({ runs }: ProgressChartProps) {
  const [modeFilter, setModeFilter] = useState<'sprint' | 'practice'>('sprint');
  const [metric, setMetric] = useState<'ppm' | 'avgMs'>('ppm');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const points = useMemo(() => {
    const chronological = [...runs]
      .filter((r) => r.mode === modeFilter && r.solvedCount > 0)
      .reverse()
      .slice(-30);

    return chronological.map((run, index) => {
      const ppm =
        run.durationMs > 0 ? Number(((run.solvedCount / run.durationMs) * 60_000).toFixed(1)) : 0;
      const value = metric === 'ppm' ? ppm : run.avgMs;
      return {
        index,
        run,
        value,
        label: new Date(run.startedAt).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        }),
      };
    });
  }, [runs, modeFilter, metric]);

  const width = 640;
  const height = 200;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const minVal = points.length > 0 ? Math.min(...points.map((p) => p.value)) : 0;
  const maxVal = points.length > 0 ? Math.max(...points.map((p) => p.value)) : 100;
  const span = Math.max(1, maxVal - minVal);
  const yMin = Math.max(0, minVal - span * 0.15);
  const yMax = maxVal + span * 0.15;

  const coords = points.map((pt, i) => {
    const x =
      points.length === 1
        ? padL + innerW / 2
        : padL + (i / (points.length - 1)) * innerW;
    const normY = (pt.value - yMin) / Math.max(1, yMax - yMin);
    const y = padT + innerH - normY * innerH;
    return { ...pt, x, y };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1]!.x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${coords[0]!.x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const hovered = hoveredIdx !== null ? coords[hoveredIdx] ?? null : null;

  return (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-text">Performance Trend</h2>
          <p className="text-xs text-muted">Last 30 completed runs</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['sprint', 'practice'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setModeFilter(m);
                setHoveredIdx(null);
              }}
              aria-pressed={modeFilter === m}
              className={`rounded border px-2.5 py-1 text-xs capitalize ${
                modeFilter === m
                  ? 'border-accent bg-accent text-accent-fg font-semibold'
                  : 'border-border bg-surface-2 text-text'
              }`}
            >
              {m}
            </button>
          ))}
          <span className="mx-1 text-border">|</span>
          {(
            [
              ['ppm', 'PPM'],
              ['avgMs', 'Avg ms'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMetric(m);
                setHoveredIdx(null);
              }}
              aria-pressed={metric === m}
              className={`rounded border px-2.5 py-1 text-xs ${
                metric === m
                  ? 'border-accent bg-surface-2 font-semibold text-accent'
                  : 'border-border bg-bg text-muted hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {coords.length < 2 ? (
        <div className="mt-4 flex h-40 items-center justify-center rounded-lg border border-dashed border-border bg-surface-2 text-xs text-muted">
          Complete at least 2 {modeFilter} runs to plot a trend line.
        </div>
      ) : (
        <div className="mt-3">
          <div className="mb-1 flex h-5 items-center justify-between text-xs text-muted">
            <span>
              {metric === 'ppm' ? 'Problems per minute (higher is faster)' : 'Mean solve latency ms (lower is faster)'}
            </span>
            {hovered && (
              <span className="font-mono text-text">
                {hovered.label}: {hovered.value} {metric === 'ppm' ? 'PPM' : 'ms'} ({hovered.run.solvedCount} solved)
              </span>
            )}
          </div>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto"
            role="img"
            aria-label={`${modeFilter} ${metric === 'ppm' ? 'problems per minute' : 'average latency'} trend over ${coords.length} runs`}
          >
            {[0, 0.5, 1].map((t) => {
              const y = padT + innerH * t;
              const val = Math.round(yMax - t * (yMax - yMin));
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padL - 6}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--muted)"
                    className="font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {areaPath && (
              <path d={areaPath} fill="var(--accent)" opacity="0.14" />
            )}
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {coords.map((c, idx) => (
              <circle
                key={c.run.id}
                cx={c.x}
                cy={c.y}
                r={hoveredIdx === idx ? 5 : 3.4}
                fill={c.run.isPB ? 'var(--success)' : 'var(--accent)'}
                stroke="var(--surface)"
                strokeWidth="1.5"
                tabIndex={0}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
              >
                <title>
                  {`${c.label}: ${c.value} ${metric === 'ppm' ? 'PPM' : 'ms'} (${c.run.solvedCount} solved)`}
                </title>
              </circle>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}
