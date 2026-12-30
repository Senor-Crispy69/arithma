import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { applyEdit, describePrompt, edits, MAX_EVENTS, type ReplayEvent } from '../engine/replay';
import type { DrillTarget } from '../engine/weakness';
import type { UserPrefs } from '../state/storage';
import { soundEngine } from '../utils/sound';

export interface QuickLaunch {
  target: DrillTarget;
  drill: boolean;
}

interface RunControls {
  prefs: UserPrefs;
  restart: () => void;
  finish: () => void;
  abort?: () => void;
  active: boolean;
  deadline?: number;
  launch?: QuickLaunch;
}

// Mutable, run-local bookkeeping keeps the timer and the input hot path independent
// of React renders. No document-wide key listener is used for recording.
class Capture {
  options!: RunControls;
  start = 0;
  since = 0;
  keys = 0;
  mistakes = 0;
  solved = 0;
  failure = '';
  private buffer = '';
  private id = 0;
  private events: ReplayEvent[] = [];
  private truncated = false;
  private previous?: Parameters<typeof describePrompt>[0];
  private beat?: string;
  private flashTimer?: number;

  reset(now: number) {
    this.start = this.since = now;
    this.id = this.keys = this.mistakes = this.solved = 0;
    this.failure = this.buffer = '';
    this.previous = undefined;
    this.beat = undefined;
    this.events = [];
    this.truncated = false;
    this.clearFlash();
  }

  prompt(problem: Parameters<typeof describePrompt>[0], beat?: string) {
    if (problem !== this.previous) {
      this.id++;
      this.buffer = '';
      this.since = this.id === 1 ? this.start : performance.now();
      this.log({ type: 'problem', ...describePrompt(problem) }, this.since);
    }
    if (beat !== this.beat || (beat && problem !== this.previous)) {
      this.buffer = '';
      this.log({ type: 'beat', display: beat ?? describePrompt(problem).display });
    }
    this.previous = problem;
    this.beat = beat;
  }

  private log(event: Omit<ReplayEvent,'dtMs'|'problemId'>, now = performance.now()) {
    if (this.events.length >= MAX_EVENTS) {
      this.truncated = true;
      return;
    }
    const dtMs = Math.max(0, Math.round(now - this.start));
    this.events.push({ dtMs, problemId: this.id, ...event });
  }

  commit(revealed: boolean, elapsed: number) {
    this.log({ type: revealed ? 'reveal' : 'solve', latencyMs: Math.round(elapsed) });
    if (!revealed) this.solved++;
  }

  hint() { this.log({ type: 'hint' }); }

  get accuracy() { return this.keys ? (this.keys - this.mistakes) * 100 / this.keys : 100; }
  get elapsed() { return Math.max(1, performance.now() - this.start); }
  get ppm() { return 60_000 * this.solved / this.elapsed; }

  clearFlash() {
    window.clearTimeout(this.flashTimer);
    document.querySelector('[data-running]')?.removeAttribute('data-error');
  }

  private fail(reason: string) {
    this.failure = reason;
    this.options.finish();
  }

  checkPace() {
    const { prefs: { studio }, deadline, restart } = this.options;
    if (deadline && this.elapsed >= deadline) return;
    if (studio.autoRestartSlow && performance.now() - this.since >= studio.slowSeconds * 1000) {
      restart();
    } else if (studio.minPPM > 0 && this.elapsed >= Math.max(5000, 60000 / studio.minPPM) && this.ppm < studio.minPPM) {
      this.fail('Below minimum PPM');
    }
  }

  // Factoring accepts equivalent answers, so the caller only flags a failed
  // complete expression. Numeric modes can reject a wrong prefix immediately.
  input(next: string, expected: number | boolean, clear = false) {
    const { prefs: { studio, sound }, restart, deadline, finish } = this.options;
    if (deadline && this.elapsed >= deadline) {
      finish();
      return false;
    }
    const changes = edits(this.buffer, next, clear);
    if (studio.confidence && changes.some(c => c.key === 'Backspace' || c.key === 'Clear')) return false;
    let wrong = false;
    for (const edit of changes) {
      this.buffer = applyEdit(this.buffer, edit);
      const typed = edit.key !== 'Clear' && edit.key !== 'Backspace';
      const mistake = typed && (typeof expected === 'number'
        ? !String(expected).startsWith(this.buffer)
        : expected && this.buffer === next);
      if (typed) this.keys++;
      if (mistake) {
        this.mistakes++;
        wrong = true;
      }
      this.log({ type: 'key', ...edit, mistake: mistake || undefined });
    }
    if (!wrong) return true;
    if (!studio.blind) {
      soundEngine.playError(sound);
      const section = document.querySelector('[data-running]');
      this.clearFlash();
      section?.setAttribute('data-error', [studio.errorShake && 'shake', studio.errorFlash && 'flash'].filter(Boolean).join(' '));
      this.flashTimer = window.setTimeout(() => this.clearFlash(), 240);
    }
    if (studio.autoRestartMistake) restart();
    else if (studio.suddenDeath) this.fail('Sudden death');
    else if (this.accuracy < studio.minAccuracy) this.fail('Below minimum accuracy');
    else return true;
    return false;
  }

  snapshot(incomplete = false) {
    return {
      replay: this.events,
      replayTruncated: this.truncated || undefined,
      incomplete: incomplete || Boolean(this.failure) || undefined,
      drill: this.options.launch?.drill || undefined,
    };
  }
}

export function useCapture() {
  const [capture] = useState(() => new Capture());
  return capture;
}

export function useRunControls(
  capture: Capture,
  options: RunControls,
  problem: Parameters<typeof describePrompt>[0] | null,
  beat?: string,
) {
  const launched = useRef(false);
  useLayoutEffect(() => {
    capture.options = options;
    if (options.launch && !launched.current) {
      launched.current = true;
      options.restart();
    }
    if (options.active && problem) capture.prompt(problem, beat);
  });

  useEffect(() => {
    if (!options.active) return;
    let tab = -Infinity;
    const keydown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open], [role="dialog"]')) return;
      const { prefs, restart, abort, finish } = capture.options;
      const escRestart = prefs.studio.restartKey === 'escape';
      // Let Tab move focus normally. A quick Enter after Tab forms the shortcut.
      if (e.key === 'Tab') tab = e.shiftKey ? -Infinity : performance.now();
      else if (e.key === 'Escape' || (e.key === 'Enter' && performance.now() - tab < 1000)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        tab = -Infinity;
        if ((e.key === 'Escape') === escRestart) restart();
        else (abort ?? finish)();
        document.querySelector<HTMLInputElement>('[data-testid="answer-input"]:not([readonly])')?.focus();
      } else tab = -Infinity;
    };
    window.addEventListener('keydown', keydown, true);
    const timer = window.setInterval(() => capture.checkPace(), 200);
    return () => {
      window.removeEventListener('keydown', keydown, true);
      window.clearInterval(timer);
      capture.clearFlash();
    };
  }, [options.active, capture]);
}
