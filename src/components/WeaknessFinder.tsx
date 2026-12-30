import { useMemo, useState } from 'react';
import { findWeaknesses, type DrillTarget } from '../engine/weakness';
import { useArithmaStore } from '../state/store';

export function WeaknessFinder({ onDrill }: { onDrill: (target: DrillTarget) => void }) {
  const { state } = useArithmaStore();
  const [expanded, setExpanded] = useState(false);
  const weaknesses = useMemo(() => findWeaknesses(state), [state]);
  const count = state.prefs.studio.weaknessCount;
  return (
    <section data-testid="weakness-finder" id="weakness-finder" tabIndex={-1} aria-labelledby="weakness-heading"
      className="min-w-0 scroll-mt-4 rounded-xl border border-border bg-surface">
      <div className="flex items-center gap-3 p-4 sm:p-5">
        <svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="currentColor"
          strokeWidth="1.8" className="shrink-0 text-accent" aria-hidden="true">
          <circle r="11" cx="16" cy="16" />
          <circle r="3" cx="16" cy="16" fill="currentColor" />
          <path d="M16 1v8M16 23v8M1 16h8M23 16h8" />
        </svg>
        <div>
          <h2 id="weakness-heading" className="text-lg font-semibold tracking-tight">Weakness finder</h2>
          <p className="text-xs leading-relaxed text-muted">
            {weaknesses.length ? 'Your slowest operation and the patterns that needed the most corrections or help.'
              : 'Solve a few problems to find patterns in your speed and mistakes.'}
          </p>
        </div>
      </div>
      {weaknesses.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {weaknesses.slice(0, expanded ? undefined : count).map(w => (
            <li key={w.category}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:px-5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted">{w.category}</p>
                <h3 className="text-sm font-semibold">{w.label}</h3>
              </div>
              <div className="col-span-2 flex flex-wrap gap-x-2 font-mono text-[11px] text-muted sm:col-span-1">
                {w.avgMs !== null && <span className="text-text">{(w.avgMs / 1000).toFixed(2)}s avg</span>}
                <span>{w.attempts} {w.attempts === 1 ? 'attempt' : 'attempts'}</span>
                {w.difficult > 0 && <span className="text-danger">{w.difficult} with errors or help</span>}
              </div>
              <button type="button" onClick={() => onDrill(w.target)}
                aria-label={`Drill this weakness · ${w.label}`}
                className="col-start-2 row-start-1 flex items-center gap-1 rounded-md border border-border px-2 py-2 text-[11px] font-medium text-accent hover:border-accent focus-visible:border-accent sm:col-start-3 sm:px-3 sm:text-xs">
                Drill this weakness
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
                  <path d="M2 8h12m-5-5 5 5-5 5" strokeWidth="1.5" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      {weaknesses.length > count && (
        <button type="button" onClick={() => setExpanded(v => !v)} aria-expanded={expanded}
          className="w-full border-t border-border p-3 text-xs text-accent hover:underline">
          {expanded ? 'Show fewer' : `Show all ${weaknesses.length} patterns`}
        </button>
      )}
    </section>
  );
}
