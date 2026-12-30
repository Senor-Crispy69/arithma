import { useMemo, useState } from 'react';
import { stepCalendarDateKey, toLocalDateKey } from '../engine/scoring';
import type { DailyActivityMap } from '../engine/types';

interface CalendarHeatmapProps {
  activity: DailyActivityMap;
  weekStartsMonday?: boolean;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function CalendarHeatmap({ activity, weekStartsMonday = false }: CalendarHeatmapProps) {
  const [date, setDate] = useState('');
  const todayKey = toLocalDateKey(new Date());
  const { weeks, monthLabels } = useMemo(() => {
    const todayDow = (new Date(todayKey).getUTCDay() + (weekStartsMonday ? 6 : 0)) % 7;
    const startKey = stepCalendarDateKey(todayKey, -(51 * 7 + todayDow));

    const cols: { key: string; problems: number; sessions: number; inFuture: boolean }[][] = [];
    const labels: { col: number; label: string }[] = [];
    let lastMonth = -1;

    for (let w = 0; w < 52; w++) {
      const col: { key: string; problems: number; sessions: number; inFuture: boolean }[] = [];
      for (let d = 0; d < 7; d++) {
        const key = stepCalendarDateKey(startKey, w * 7 + d);
        const inFuture = key > todayKey;
        const entry = activity[key];
        col.push({
          key,
          problems: entry?.problems ?? 0,
          sessions: entry?.sessions ?? 0,
          inFuture,
        });
        if (d === 0) {
          const monthIdx = Number.parseInt(key.slice(5, 7), 10) - 1;
          if (monthIdx !== lastMonth) {
            labels.push({ col: w, label: MONTH_NAMES[monthIdx] ?? '' });
            lastMonth = monthIdx;
          }
        }
      }
      cols.push(col);
    }

    return { weeks: cols, monthLabels: labels };
  }, [activity, todayKey, weekStartsMonday]);

  const totals = useMemo(() => {
    let sessions = 0;
    let days = 0;
    for (const col of weeks) {
      for (const cell of col) {
        if (!cell.inFuture && (cell.sessions > 0 || cell.problems > 0)) {
          days += 1;
          sessions += cell.sessions;
        }
      }
    }
    return { sessions, days };
  }, [weeks]);

  const cellSize = 11;
  const gap = 3;
  const padL = 24;
  const padT = 18;
  const svgWidth = padL + 52 * (cellSize + gap);
  const svgHeight = padT + 7 * (cellSize + gap);

  const cellStyle = (problems: number, inFuture: boolean) => {
    if (inFuture) return { fill: 'transparent', opacity: 0 };
    if (problems <= 0) return { fill: 'var(--surface-2)', opacity: 1 };
    if (problems < 15) return { fill: 'var(--accent)', opacity: 0.3 };
    if (problems < 40) return { fill: 'var(--accent)', opacity: 0.55 };
    if (problems < 80) return { fill: 'var(--accent)', opacity: 0.8 };
    return { fill: 'var(--accent)', opacity: 1 };
  };

  return (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Daily activity</h2>
          <p className="mt-0.5 font-mono text-[11px] text-muted">
            {totals.sessions} sessions across {totals.days} active days in the last 52 weeks
          </p>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-muted">
          <span>Less</span>
          {[0, 5, 25, 60, 100].map((sample) => {
            const st = cellStyle(sample, false);
            return (
              <span
                key={sample}
                className="inline-block h-2.5 w-2.5 rounded-[2px] border border-border/40"
                style={{ backgroundColor: st.fill, opacity: st.opacity }}
              />
            );
          })}
          <span>More</span>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto" dir="rtl" role="region" tabIndex={0} aria-label="Weekly activity">
        <svg
          data-testid="calendar-heatmap"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="min-w-[660px] w-full h-auto"
          role="img"
          aria-label="52-week daily practice heatmap"
        >
          {monthLabels.filter((m, i) => m.col < 51 && (i || (monthLabels[1]?.col ?? 0) > 2)).map((m) => (
            <text
              key={`${m.col}-${m.label}`}
              x={padL + m.col * (cellSize + gap)}
              y={11}
              fontSize="9"
              fill="var(--muted)"
              className="font-mono"
              direction="ltr"
            >
              {m.label}
            </text>
          ))}

          {[
            [1, 'M'],
            [3, 'W'],
            [5, 'F'],
          ].map(([row, text]) => (
            <text
              key={text}
              x={2}
              y={padT + (Number(row) - Number(weekStartsMonday)) * (cellSize + gap) + 9}
              direction="ltr"
              fontSize="9"
              fill="var(--muted)"
              className="font-mono"
            >
              {text}
            </text>
          ))}

          {weeks.map((col, w) =>
            col.map((cell, d) => {
              const st = cellStyle(cell.problems, cell.inFuture);
              return (
                <rect
                  key={cell.key}
                  x={padL + w * (cellSize + gap)}
                  y={padT + d * (cellSize + gap)}
                  width={cellSize}
                  height={cellSize}
                  rx={2}
                  fill={st.fill}
                  opacity={st.opacity}
                  onPointerEnter={() => !cell.inFuture && setDate(cell.key)}
                >
                  {!cell.inFuture && (
                    <title>
                      {`${cell.key}: ${cell.problems} problems across ${cell.sessions} sessions`}
                    </title>
                  )}
                </rect>
              );
            }),
          )}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
        <input type="date" aria-label="Inspect activity date"
          className="rounded border border-border bg-bg p-1"
          min={weeks[0]?.[0]?.key} max={todayKey} value={date || todayKey}
          onChange={e => setDate(e.target.value)} />
        <output>
          {activity[date || todayKey]?.problems ?? 0} solved · {activity[date || todayKey]?.sessions ?? 0} sessions
        </output>
      </div>
    </div>
  );
}
