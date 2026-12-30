import type { ReplayEvent } from './replay';
import type { SessionRecord } from './types';

export interface RunMetrics {
  rawPpm: number;
  netPpm: number;
  accuracy: number;
  consistency: number;
  sigmaMs: number;
  cv: number;
  keys: number;
  mistakes: number;
  samples: number;
}

export interface ProblemSample extends RunMetrics {
  problem: ReplayEvent;
  dtMs: number;
  latencyMs: number | null;
  missed: boolean;
  assisted: boolean;
}

export function isRunMetrics(value: unknown): value is RunMetrics {
  if (typeof value !== 'object' || !value || Array.isArray(value)) return false;
  const m = value as RunMetrics;
  return [m.rawPpm, m.netPpm, m.accuracy, m.consistency, m.sigmaMs, m.cv]
    .every(v => Number.isFinite(v) && v >= 0)
    && [m.keys, m.mistakes, m.samples].every(v => Number.isSafeInteger(v) && v >= 0)
    && m.mistakes <= m.keys && m.netPpm <= m.rawPpm && m.accuracy <= 100 && m.consistency <= 100;
}

/** Cumulative metrics after each attempt. Solve times use population variance.
 * Editing keys carry timing information but don't count as answers. */
function measure(run: SessionRecord, visit?: (sample: ProblemSample) => void): RunMetrics {
  let keys = 0;
  let mistakes = 0;
  let samples = 0;
  let mean = 0;
  let sumSquares = 0;
  let problem: ReplayEvent | undefined;
  let missed = false;
  let assisted = false;

  function metrics(dtMs: number, solved: number): RunMetrics {
    const rawPpm = dtMs > 0 ? solved * 60_000 / dtMs : 0;
    const correct = keys ? (keys - mistakes) / keys : 0;
    const sigmaMs = samples ? Math.sqrt(Math.max(0, sumSquares / samples)) : 0;
    const cv = mean > 0 ? sigmaMs / mean : 0;
    return {
      rawPpm, netPpm: keys ? rawPpm * correct : rawPpm,
      accuracy: correct * 100, consistency: samples >= 2 ? Math.max(0, (1 - cv) * 100) : 0,
      sigmaMs, cv, keys, mistakes, samples,
    };
  }

  for (const event of run.replay ?? []) {
    switch (event.type) {
      case 'problem':
        problem = event;
        missed = false;
        assisted = false;
        break;
      case 'key':
        if (event.key && event.key !== 'Backspace' && event.key !== 'Clear') {
          keys++;
          if (event.mistake) {
            missed = true;
            mistakes++;
          }
        }
        break;
      case 'hint':
        assisted = true;
        break;
      case 'solve':
      case 'reveal': {
        const solved = event.type === 'solve';
        const latencyMs = solved ? event.latencyMs ?? Math.max(0, event.dtMs - (problem?.dtMs ?? 0)) : null;
        if (latencyMs !== null) {
          // Welford's recurrence keeps every point O(1) without retaining prior latencies.
          samples++;
          const delta = latencyMs - mean;
          mean += delta / samples;
          sumSquares += delta * (latencyMs - mean);
        }
        if (problem) {
          visit?.({
            ...metrics(event.dtMs, samples), problem, dtMs: event.dtMs, latencyMs,
            missed, assisted: assisted || !solved,
          });
        }
        problem = undefined;
        break;
      }
    }
  }
  // The final, newly generated question is often untouched when the clock expires.
  // A wrong answer or request for a hint is still useful diagnostic evidence.
  if (problem && (missed || assisted)) {
    visit?.({
      ...metrics(run.durationMs, samples), problem, dtMs: run.durationMs,
      latencyMs: null, missed, assisted,
    });
  }
  return metrics(run.durationMs, run.solvedCount);
}

export function runMetrics(run: SessionRecord): RunMetrics {
  return run.metrics ?? measure(run);
}

export function problemSeries(run: SessionRecord): ProblemSample[] {
  const points: ProblemSample[] = [];
  measure(run, sample => points.push(sample));
  return points;
}
