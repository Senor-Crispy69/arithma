import { describe, expect, it } from 'vitest';
import { createBackupPayload, parseAndValidateBackupJson, serializeBackupJson } from './export';
import { createInitialMasteryMap } from './mastery';
import {
  applyEdit,
  describePrompt,
  edits,
  isReplay,
  limitReplays,
  MAX_EVENTS,
  replayFrame,
  type ReplayEvent,
} from './replay';
import { DEFAULT_SPRINT_CONFIG } from './sprint';
import type {
  AmcProblem,
  ArithmeticProblem,
  CarryProblem,
  FactoringProblem,
  SessionRecord,
  TrickProblem,
} from './types';

function makeRun(id: string, replay?: ReplayEvent[]): SessionRecord {
  return {
    id,
    mode: 'sprint',
    startedAt: '2026-12-30T12:00:00.000Z',
    durationMs: 30_000,
    configLabel: '30s • + − × ÷ • Standard',
    solvedCount: 1,
    avgMs: 2000,
    isPB: false,
    replay,
  };
}

describe('replay serialization and playback', () => {
  it('diffs and applies appends, backspaces, middle edits, pastes, and clears', () => {
    expect(edits('', '12')).toEqual([{ key: '1' }, { key: '2' }]);
    expect(edits('123', '12')).toEqual([{ key: 'Backspace' }]);
    expect(edits('14', '1234')).toEqual([
      { key: '2', at: 1 },
      { key: '3', at: 2 },
    ]);
    expect(edits('1234', '14')).toEqual([
      { key: 'Backspace', at: 2 },
      { key: 'Backspace', at: 1 },
    ]);
    expect(edits('123', '193')).toEqual([
      { key: 'Backspace', at: 1 },
      { key: '9', at: 1 },
    ]);
    expect(edits('987', '', true)).toEqual([{ key: 'Clear' }]);

    const scenarios: Array<[string, string, boolean]> = [
      ['', '42', false],
      ['42', '4', false],
      ['14', '1234', false],
      ['1234', '14', false],
      ['123', '193', false],
      ['987', '', true],
      ['(x+1)', '(x-2)(x+1)', false],
    ];
    for (const [before, after, clear] of scenarios) {
      let buf = before;
      for (const step of edits(before, after, clear)) {
        buf = applyEdit(buf, step);
      }
      expect(buf).toBe(after);
    }
  });

  it('reconstructs replay frames across problem, beat, key, and solve events with lastIndex stepping', () => {
    const events: ReplayEvent[] = [
      { type: 'problem', dtMs: 0, problemId: 1, display: '68 + 57', op: 'add', left: 68, right: 57 },
      { type: 'beat', dtMs: 100, problemId: 1, display: '68 + 50 =' },
      { type: 'key', dtMs: 500, problemId: 1, key: '1' },
      { type: 'key', dtMs: 700, problemId: 1, key: '1' },
      { type: 'key', dtMs: 900, problemId: 1, key: '8' },
      { type: 'beat', dtMs: 1000, problemId: 1, display: '118 + 7 =' },
      { type: 'key', dtMs: 1500, problemId: 1, key: '1' },
      { type: 'key', dtMs: 1700, problemId: 1, key: '2' },
      { type: 'key', dtMs: 2000, problemId: 1, key: '4', mistake: true },
      { type: 'key', dtMs: 2200, problemId: 1, key: 'Backspace' },
      { type: 'key', dtMs: 2500, problemId: 1, key: '5' },
      { type: 'solve', dtMs: 2500, problemId: 1, latencyMs: 2500 },
    ];

    expect(replayFrame(events, 700)).toEqual({
      index: 3,
      answer: '11',
      display: '68 + 50 =',
      solved: 0,
      latency: 0,
      thinking: 700,
      ppm: 0,
    });
    expect(replayFrame(events, 2000)).toMatchObject({
      index: 8,
      answer: '124',
      display: '118 + 7 =',
      solved: 0,
    });
    expect(replayFrame(events, 2500, 9)).toMatchObject({
      index: 9,
      answer: '12',
      solved: 0,
    });
    expect(replayFrame(events, 2500)).toMatchObject({
      index: 11,
      answer: '125',
      solved: 1,
      latency: 2500,
      thinking: 2500,
      ppm: 24,
    });
  });

  it('validates replay event streams strictly and rejects malformed payloads', () => {
    const valid: ReplayEvent[] = [
      { type: 'problem', dtMs: 0, problemId: 1, display: '7 × 8', op: 'mul', left: 7, right: 8 },
      { type: 'key', dtMs: 300, problemId: 1, key: '5' },
      { type: 'key', dtMs: 500, problemId: 1, key: '6' },
      { type: 'solve', dtMs: 500, problemId: 1, latencyMs: 500 },
      { type: 'problem', dtMs: 500, problemId: 2, display: 'x² − 9', topic: 'fac-diff-squares-quartic' },
      { type: 'hint', dtMs: 900, problemId: 2 },
      { type: 'key', dtMs: 1100, problemId: 2, key: '(' },
      { type: 'key', dtMs: 1200, problemId: 2, key: 'x' },
      { type: 'reveal', dtMs: 1500, problemId: 2 },
    ];
    expect(isReplay(valid)).toBe(true);
    expect(isReplay([])).toBe(true);
    expect(isReplay('nope')).toBe(false);
    expect(isReplay(Array.from({ length: MAX_EVENTS + 1 }, () => valid[0]!))).toBe(false);
    expect(isReplay([valid[1]!])).toBe(false);
    expect(isReplay([{ ...valid[0]!, display: '' }])).toBe(false);
    expect(isReplay([valid[0]!, { ...valid[1]!, problemId: 2 }])).toBe(false);
    expect(isReplay([valid[0]!, valid[2]!, valid[1]!])).toBe(false);
    expect(isReplay([valid[0]!, { ...valid[1]!, key: '<script>' }])).toBe(false);
    expect(isReplay([valid[0]!, { type: 'key', dtMs: 100, problemId: 1 }])).toBe(false);
    expect(isReplay([valid[0]!, { type: 'solve', dtMs: 100, problemId: 1 }])).toBe(false);
    expect(isReplay([{ ...valid[0]!, op: 'mod' }])).toBe(false);
    expect(isReplay([{ ...valid[0]!, type: 'unknown' }])).toBe(false);
  });

  it('evicts oldest replays first when over budget while keeping run summaries', () => {
    const heavyReplay: ReplayEvent[] = [
      { type: 'problem', dtMs: 0, problemId: 1, display: '12 × 12', op: 'mul', left: 12, right: 12 },
      { type: 'solve', dtMs: 1000, problemId: 1, latencyMs: 1000 },
    ];
    const size = JSON.stringify(heavyReplay).length;
    const newest = makeRun('newest', heavyReplay);
    const middle = makeRun('middle', heavyReplay);
    const oldest = makeRun('oldest', heavyReplay);

    const trimmed = limitReplays([newest, middle, oldest], size * 2);
    expect(trimmed).toHaveLength(3);
    expect(trimmed[0]?.replay).toEqual(heavyReplay);
    expect(trimmed[1]?.replay).toEqual(heavyReplay);
    expect(trimmed[2]?.replay).toBeUndefined();
    expect(trimmed[2]?.solvedCount).toBe(1);
    expect(trimmed[2]?.id).toBe('oldest');
  });

  it('describes all five protocol prompts and round-trips replays through backup JSON validation', () => {
    const sprintPrompt: ArithmeticProblem = {
      op: 'mul', left: 7, right: 8, operatorSymbol: '×', display: '7 × 8', answer: 56,
    };
    const trickPrompt: TrickProblem = {
      trickId: 'mul-by-11', familyId: 'special-multipliers', display: '35 × 11',
      operands: [35, 11], operatorSymbol: '×', answer: 385, hintSteps: [],
    };
    const carryPrompt: CarryProblem = {
      id: 'c1', rungId: 'carry-clean-10', rungTitle: 'Clean 10', left: 68, right: 57,
      display: '68 + 57', answer: 125, carryTargets: ['tens'],
      anchorBeats: [], lookAheadBeats: [], hintSteps: [], workedSteps: [],
    };
    const factoringPrompt: FactoringProblem = {
      id: 'f1', topicId: 'fac-grouping', topicTitle: 'Grouping', difficulty: 'mid',
      tierBadge: 'Mid', promptDisplay: 'x³ + x² + x + 1', canonicalFactored: '(x+1)(x^2+1)',
      expectation: {
        kind: 'polynomial', expandedTarget: 'x^3+x^2+x+1',
        expectedFactorDegrees: [1, 2], expectedIntegerContent: 1,
      },
      hintSteps: [], workedSteps: [],
    };
    const amcPrompt: AmcProblem = {
      id: 'a1', topicId: 'amc-rates-work', topicTitle: 'Rates', difficulty: 'early',
      tierBadge: 'Q1–10', statement: 'A train travels 60 miles.', questionPrompt: 'What is its speed?',
      answer: 60, hintSteps: [], workedSteps: [],
    };

    expect(describePrompt(sprintPrompt)).toEqual({ display: '7 × 8', left: 7, right: 8, op: 'mul' });
    expect(describePrompt(trickPrompt)).toEqual({ display: '35 × 11', topic: 'mul-by-11' });
    expect(describePrompt(carryPrompt)).toEqual({ display: '68 + 57', topic: 'carry-clean-10' });
    expect(describePrompt(factoringPrompt)).toEqual({ display: 'x³ + x² + x + 1', topic: 'fac-grouping' });
    expect(describePrompt(amcPrompt)).toEqual({
      display: 'A train travels 60 miles. What is its speed?',
      topic: 'amc-rates-work',
    });

    const replay: ReplayEvent[] = [
      { type: 'problem', dtMs: 0, problemId: 1, display: '7 × 8', op: 'mul', left: 7, right: 8 },
      { type: 'key', dtMs: 250, problemId: 1, key: '5' },
      { type: 'key', dtMs: 400, problemId: 1, key: '6' },
      { type: 'solve', dtMs: 400, problemId: 1, latencyMs: 400 },
    ];
    const zeroOp = { solved: 0, totalMs: 0 };
    const payload = createBackupPayload({
      meta: { schemaVersion: 1, createdAt: '2026-12-30T12:00:00.000Z' },
      prefs: {
        themeId: 'paper-slate',
        sound: 'off',
        reducedMotion: 'auto',
        keypad: 'auto',
        lastSprintConfig: DEFAULT_SPRINT_CONFIG,
        lastPracticeSetup: { scope: { kind: 'all' }, timed: false, durationSeconds: 60 },
      },
      runs: [makeRun('r1', replay)],
      pbs: {},
      opStats: { add: zeroOp, sub: zeroOp, mul: zeroOp, div: zeroOp },
      mastery: createInitialMasteryMap(),
      activity: {},
    });

    const roundTrip = parseAndValidateBackupJson(serializeBackupJson(payload));
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) {
      expect(roundTrip.payload.runs[0]?.replay).toEqual(replay);
    }

    const corrupt = {
      ...payload,
      runs: [makeRun('r1', [{ type: 'solve', dtMs: 100, problemId: 1, latencyMs: 100 }])],
    };
    expect(parseAndValidateBackupJson(JSON.stringify(corrupt)).ok).toBe(false);
  });
});
