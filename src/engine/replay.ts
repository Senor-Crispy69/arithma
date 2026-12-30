import type {
  AmcProblem, ArithmeticProblem, CarryProblem, FactoringProblem, Operation, SessionRecord, TrickProblem,
} from './types';

export interface ReplayEvent {
  dtMs: number;
  problemId: number;
  type: 'problem' | 'key' | 'solve' | 'reveal' | 'hint' | 'beat';
  key?: string;
  display?: string;
  mistake?: boolean;
  latencyMs?: number;
  topic?: string;
  op?: Operation;
  left?: number;
  right?: number;
  /** Only edits away from the end need a cursor position. */
  at?: number;
}

export const MAX_EVENTS = 4096;
const EVENT_TYPES = ['problem', 'key', 'solve', 'reveal', 'hint', 'beat'];
const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

export function isReplay(value: unknown): value is ReplayEvent[] {
  if (!Array.isArray(value) || value.length > MAX_EVENTS) return false;
  let problem = 0;
  let last = 0;
  for (const entry of value as unknown[]) {
    if (!entry || typeof entry !== 'object') return false;
    const e = entry as Partial<ReplayEvent>;
    if (typeof e.type !== 'string' || !EVENT_TYPES.includes(e.type)) return false;
    if (!isCount(e.dtMs) || e.dtMs < last) return false;
    last = e.dtMs;
    if (e.type === 'problem') {
      problem++;
      if (!e.display) return false;
    }
    if (problem === 0 || e.problemId !== problem) return false;
    if (e.display !== undefined && (typeof e.display !== 'string' || e.display.length > 2000)) return false;
    if (e.key !== undefined && (typeof e.key !== 'string' || !/^(Backspace|Clear|[0-9xXyY+*^()²³⁴\s-])$/.test(e.key))) return false;
    if (e.type === 'key' && !e.key) return false;
    if (e.type === 'solve' && !isCount(e.latencyMs)) return false;
    if (e.mistake !== undefined && typeof e.mistake !== 'boolean') return false;
    if (e.topic !== undefined && (typeof e.topic !== 'string' || e.topic.length > 100)) return false;
    if (e.op !== undefined && !['add','sub','mul','div'].includes(e.op)) return false;
    if ([e.left,e.right,e.latencyMs,e.at].some(v => v !== undefined && !isCount(v))) return false;
  }
  return true;
}

type Prompt = AmcProblem | ArithmeticProblem | CarryProblem | FactoringProblem | TrickProblem;
export function describePrompt(p: Prompt) {
  if ('questionPrompt' in p) return { display: p.statement + ' ' + p.questionPrompt, topic: p.topicId };
  if ('promptDisplay' in p) return { display: p.promptDisplay, topic: p.topicId };
  if ('trickId' in p) return { display: p.display, topic: p.trickId };
  if ('rungId' in p) return { display: p.display, topic: p.rungId };
  return { display: p.display, left: p.left, right: p.right, op: p.op };
}

/** A buffer diff covers keypad taps, native edits, selections and pasted digits.
 * Only accepted answer characters enter the log, never global keyboard events. */
export function edits(before: string, after: string, clear = false) {
  const keys: Pick<ReplayEvent, 'key' | 'at'>[] = [];
  if (clear && !after) return [{ key: 'Clear' }];
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  let b = before.length, a = after.length;
  while (b > start && a > start && before[b-1] === after[a-1]) { b--; a--; }
  const middle = b < before.length;
  while (b > start) {
    b--;
    keys.push(middle ? {key: 'Backspace', at: b} : {key: 'Backspace'});
  }
  for (let i = start; i < a; i++) {
    keys.push(middle ? { key: after[i], at: i } : { key: after[i] });
  }
  return keys;
}

export function applyEdit(buffer: string, event: Pick<ReplayEvent, 'key' | 'at'>) {
  if (event.key === 'Clear') return '';
  if (event.key === 'Backspace') {
    const i = event.at ?? Math.max(0, buffer.length - 1);
    return buffer.slice(0, i) + buffer.slice(i+1);
  }
  const i = event.at ?? buffer.length;
  return buffer.slice(0, i) + (event.key ?? '') + buffer.slice(i);
}

export function replayFrame(events: readonly ReplayEvent[], atMs: number, lastIndex = Infinity) {
  let answer = '', display = '', solved = 0, latency = 0, start = 0;
  let index = -1;
  for (const event of events) {
    if (event.dtMs > atMs || index >= lastIndex) break;
    index++;
    switch (event.type) {
      case 'problem':
        start = event.dtMs;
        display = event.display ?? '';
        answer = '';
        break;
      case 'beat':
        display = event.display ?? display;
        answer = '';
        break;
      case 'key': answer = applyEdit(answer, event); break;
      case 'solve':
        solved++;
        latency = event.latencyMs ?? 0;
        break;
    }
  }
  return { index, answer, display, solved, latency, thinking: atMs - start,
    ppm: atMs ? 60000 * solved / atMs : 0 };
}

// Budget for all recordings, leaving room for 500 summaries, mastery, PBs
// and preferences in a compact 2 MiB backup. Evict recordings oldest first.
export function limitReplays(runs: readonly SessionRecord[], budget = 850_000): SessionRecord[] {
  return runs.map(run => {
    if (!run.replay) return run;
    budget -= JSON.stringify(run.replay).length;
    if (budget >= 0) return run;
    const copy = { ...run };
    delete copy.replay;
    return copy;
  });
}
