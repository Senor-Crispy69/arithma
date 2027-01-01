import { useArithmaStore } from '../state/store';
import { ReplayButton } from './ReplayButton';
import type { useCapture } from '../hooks/useRunControls';

export function LiveMetrics({ zen, capture }: {zen: boolean; capture: ReturnType<typeof useCapture>}) {
  const { state: { prefs: { studio } } } = useArithmaStore();
  if (studio.blind || (!studio.showPPM && !studio.showAccuracy)) return null;
  return (
    <div className="flex shrink-0 justify-center gap-5 pt-2 font-mono text-xs tabular-nums text-muted"
      style={{ opacity: zen ? 1 - studio.zenDim / 100 : 1 }}>
      {studio.showPPM && <span>{capture.ppm.toFixed(1)} PPM</span>}
      {studio.showAccuracy && <span>{capture.keys ? Math.round(capture.accuracy) + '%' : '—'} accuracy</span>}
    </div>
  );
}

export function RunResults({reason, runId}: {reason: string; runId: string}) {
  const {state} = useArithmaStore();
  const run = state.runs.find(record => record.id === runId);
  if (!run) return null;
  const m = run.metrics;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
      {reason && <p className="w-full text-warn">{reason} · Run ended early</p>}
      <strong className="font-mono text-accent">+{run.xp} XP{run.drill && ' · Drill'}</strong>
      {m && m.keys > 0 && <span>{Math.round(m.accuracy)}% accuracy</span>}
      {m && m.samples > 1 && <span>{Math.round(m.consistency)}% consistent</span>}
      <ReplayButton run={run} />
    </div>
  );
}
