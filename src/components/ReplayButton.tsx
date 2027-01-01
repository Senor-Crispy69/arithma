import { useEffect, useId, useMemo, useState } from 'react';
import { replayFrame, type ReplayEvent } from '../engine/replay';
import type { SessionRecord } from '../engine/types';
import { useDialog } from '../hooks/useDialog';

function time(ms: number) {
  const ticks = Math.round(ms / 10);
  return Math.floor(ticks / 6000) + ':' + ((ticks % 6000) / 100).toFixed(2).padStart(5, '0');
}

const keyLabel = (e: ReplayEvent) =>
  e.type === 'key' ? (e.key === 'Backspace' ? '⌫' : e.key) : e.type;

const smallButton = 'min-h-9 rounded-lg px-2 text-xs font-medium hover:bg-surface-2 disabled:opacity-40';

function ReplayViewer({run, events, close}: {run: SessionRecord; events: ReplayEvent[]; close: () => void}) {
  const dialog = useDialog();
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState({ms: 0, index: Infinity});
  const duration = run.replayTruncated ? events.at(-1)!.dtMs : Math.max(run.durationMs, events.at(-1)!.dtMs);
  const {ms} = cursor;
  const frame = useMemo(() => replayFrame(events, ms, cursor.index), [cursor, events, ms]);
  const current = events[frame.index];
  const marks = useMemo(() => events.flatMap((event, index) => {
    if (event.mistake || event.type === 'reveal') return [{index, label: event.mistake ? 'Mistake' : 'Reveal', color: 'var(--danger)'}];
    if (event.dtMs - (events[index-1]?.dtMs ?? 0) >= 2000) return [{index, label:'Hesitation', color: 'var(--warn)'}];
    return [];
  }), [events]);

  // Keep the timeline DOM bounded even for a full 4,096-event recording.
  const paint = useId();
  const ticks = useMemo(() => events.map(e =>
    'M' + (1 + 598 * e.dtMs / (duration || 1)) + ' 20v-' + (e.type === 'solve' ? 14 : 7),
  ).join(''), [duration, events]);
  const markers = useMemo(() => marks.map(m => (
    <rect key={m.index} x={597 * events[m.index]!.dtMs / (duration || 1)} width="3" height="20" fill={m.color}/>
  )), [marks, events, duration]);
  const progress = ms / (duration || 1);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const advance = Math.max(0, now - last) * speed;
      last = now;
      setCursor(c => ({ ms: Math.min(duration, c.ms + advance), index: Infinity }));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [duration, playing, speed]);

  useEffect(() => {
    if (ms >= duration) setPlaying(false);
  }, [ms, duration]);

  function jump(index: number) {
    setPlaying(false);
    setCursor({ms: events[index]?.dtMs ?? 0, index});
  }
  function toggle() {
    if (ms >= duration) setCursor({ms: 0, index: Infinity});
    setPlaying(!playing);
  }

  return (
    <dialog ref={dialog} data-testid="replay-viewer" aria-labelledby="replay-title" onCancel={close}
      onClick={e => { if (e.currentTarget === e.target) close(); }}
      className="studio-dialog w-[min(42rem,94vw)] whitespace-normal p-4 text-left font-sans sm:p-7"
      onKeyDown={e => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          jump(Math.max(0,Math.min(events.length-1,frame.index + (e.key === 'ArrowRight' ? 1 : -1))));
        }
      }}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id="replay-title" className="text-xl font-semibold tracking-tight">Run replay</h2>
          <p className="mt-1 truncate text-xs text-muted">{run.configLabel}</p>
        </div>
        <button type="button" onClick={close} className={smallButton} aria-label="Close replay">Close ×</button>
      </div>
      <div className="mt-5 rounded-xl border border-border bg-bg p-4 text-center">
        <div className="flex justify-between font-mono text-[11px] tabular-nums text-muted">
          <span>#{current?.problemId ?? 1}</span>
          <span>{frame.ppm.toFixed(1)} PPM</span>
          <span>Last {frame.latency ? frame.latency + ' ms' : '—'}</span>
        </div>
        <div className="flex min-h-32 flex-col items-center justify-center gap-2 py-3 font-mono font-semibold tabular-nums">
          <p className={'max-w-full [overflow-wrap:anywhere] ' + (frame.display.length > 26 ? 'text-sm' : 'text-2xl sm:text-4xl')}>{frame.display}</p>
          <p className={'max-w-full break-all text-2xl sm:text-3xl ' + (current?.mistake ? 'text-danger' : 'text-accent')}>{frame.answer || '＿'}</p>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
          <span>{frame.solved} solved</span>
          <kbd className="rounded border border-border bg-surface px-2 py-1">{current && keyLabel(current)}</kbd>
          <span className="font-mono">{Math.round(frame.thinking)} ms</span>
        </div>
      </div>
      <div className="relative mt-6">
        <svg className="block h-5 w-full" viewBox="0 0 600 20" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={paint} gradientUnits="userSpaceOnUse" x2="600">
              <stop offset={progress} stopColor="var(--accent)" />
              <stop offset={progress} stopColor="var(--border)" />
            </linearGradient>
          </defs>
          <path d={ticks} stroke={'url(#' + paint + ')'} strokeWidth="2" />
          {markers}
        </svg>
        <input type="range" aria-label="Replay timeline" min={0} max={duration} step={1} value={ms}
          onChange={e => { setPlaying(false); setCursor({ms: Number(e.target.value), index: Infinity}); }}
          className="block w-full accent-accent" />
        <div className="mt-1 flex justify-between font-mono text-[11px] text-muted">
          <span>{time(ms)}</span><span>{time(duration)}</span>
        </div>
      </div>
      <div className="my-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button type="button" className={smallButton} aria-label="Previous event" disabled={frame.index <= 0} onClick={() => jump(frame.index-1)}>❮</button>
          <button type="button" className="min-h-10 w-20 rounded-lg bg-accent text-sm font-semibold text-accent-fg" onClick={toggle}>{playing ? 'Pause' : 'Play'}</button>
          <button type="button" className={smallButton} aria-label="Next event" disabled={frame.index >= events.length-1} onClick={() => jump(frame.index+1)}>❯</button>
        </div>
        <div className="flex items-center font-mono" role="group" aria-label="Playback speed">
          {[0.5,1,2,4].map(rate => <button key={rate} type="button" onClick={() => setSpeed(rate)} aria-pressed={rate===speed}
            className={smallButton + ' aria-pressed:bg-surface-2 aria-pressed:text-accent'}>{rate}x</button>)}
        </div>
      </div>
      {run.replayTruncated && <p className="text-xs text-warn">Recording stopped at the event limit.</p>}
      <div className="border-t border-border pt-3 text-xs">
        <div className="mb-2 flex items-center justify-between gap-1"><strong>Moments</strong><span className="text-muted">Hesitations ≥ 2s</span></div>
        <div className="flex max-h-24 flex-wrap gap-1.5 overflow-auto p-1">
          {!marks.length && <p className="text-muted">No long pauses or mistakes.</p>}
          {marks.map(m => <button type="button" key={m.index} style={{color:m.color}} onClick={() => jump(m.index)}
            className="rounded-md border border-border px-2 py-1.5 hover:bg-surface-2">{m.label} · {time(events[m.index]!.dtMs)}</button>)}
        </div>
      </div>
    </dialog>
  );
}

export function ReplayButton({run}: {run: SessionRecord}) {
  const [open,setOpen] = useState(false);
  if (!run.replay?.length) return null;
  return <>
    <button type="button" data-testid="replay-button" onClick={() => setOpen(true)}
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-3 py-2 font-sans text-xs font-medium text-text hover:border-accent">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 1l9 5-9 5z"/></svg>Replay
    </button>
    {open && <ReplayViewer run={run} events={run.replay} close={() => setOpen(false)} />}
  </>;
}
