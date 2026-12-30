import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import { generateSprintProblem } from './sprint';
import { isRunMetrics, problemSeries, runMetrics } from './telemetry';
import type { Operation, SessionRecord } from './types';
import { findWeaknesses } from './weakness';

const run: SessionRecord = {
  id: 'recorded', mode: 'sprint', startedAt: '2026-02-11T12:00:00Z', durationMs: 6000,
  avgMs: 2000, solvedCount: 2, isPB: false, configLabel: 'Sprint',
  replay: [
    { type: 'problem', dtMs: 0, problemId: 1, display: '7 × 8', op: 'mul', left: 7, right: 8 },
    { type: 'key', dtMs: 500, problemId: 1, key: '4', mistake: true },
    { type: 'key', dtMs: 600, problemId: 1, key: 'Backspace' },
    { type: 'key', dtMs: 650, problemId: 1, key: '5' },
    { type: 'key', dtMs: 3000, problemId: 1, key: '6' },
    { type: 'solve', dtMs: 3000, problemId: 1, latencyMs: 3000 },
    { type: 'problem', dtMs: 3000, problemId: 2, display: '2 + 3', op: 'add', left: 2, right: 3 },
    { type: 'key', dtMs: 4000, problemId: 2, key: '5' },
    { type: 'solve', dtMs: 4000, problemId: 2, latencyMs: 1000 },
    { type: 'problem', dtMs: 4000, problemId: 3, display: '9 × 8', op: 'mul', left: 9, right: 8 },
  ],
};

describe('Run metrics', () => {
  it('uses all elapsed time, excludes edits and computes population σ, CV and net PPM', () => {
    expect(runMetrics(run)).toEqual({
      rawPpm: 20, netPpm: 15, keys: 4, mistakes: 1, accuracy: 75,
      samples: 2, sigmaMs: 1000, cv: 0.5, consistency: 50,
    });
    const points = problemSeries(run);
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ rawPpm: 20, missed: true, latencyMs: 3000 });
    expect(points[1]).toMatchObject({ rawPpm: 30, missed: false, netPpm: 22.5, accuracy: 75 });
  });

  it('keeps saved metrics after replay eviction, rejects invalid metrics and handles legacy runs', () => {
    const metrics = runMetrics(run);
    expect(isRunMetrics(metrics)).toBe(true);
    expect(isRunMetrics({ ...metrics, keys: -1 })).toBe(false);
    expect(isRunMetrics({ ...metrics, consistency: 101 })).toBe(false);
    expect(isRunMetrics({ ...metrics, cv: NaN })).toBe(false);
    expect(isRunMetrics({ ...metrics, netPpm: 21 })).toBe(false);
    expect(runMetrics({ ...run, replay: undefined, metrics })).toEqual(metrics);
    expect(runMetrics({ ...run, replay: undefined, durationMs: 0 })).toMatchObject({ rawPpm: 0, keys: 0 });
  });
});

describe('Weakness finder', () => {
  it('ranks the slowest operation and most difficult pair and range without counting the untouched prompt', () => {
    const findings = findWeaknesses({ runs: [run] });
    expect(findings.find(f => f.category === 'Operation')).toMatchObject({ label: '× Multiplication', attempts: 1 });
    expect(findings.find(f => f.category === 'Pair')).toMatchObject({ label: '7 × 8', difficult: 1 });
    expect(findings.find(f => f.category === 'Range')).toMatchObject({ label: '1–9 × 1–9', avgMs: 3000 });
    expect(findWeaknesses({ runs: [] })).toEqual([]);
  });

  it.each<[Operation, number, number]>([['mul', 7, 8], ['sub', 77, 38], ['div', 504, 7], ['add', 78, 89]])(
    'generates a matching drill for %s, including inverse operations',
    (op, left, right) => {
      const findings = findWeaknesses({
        runs: [{ ...run, replay: [
          { type: 'problem', problemId: 1, display: 'pair', dtMs: 0, op, left, right },
          { type: 'key', key: '0', mistake: true, problemId: 1, dtMs: 500 },
        ] }],
      });
      const target = findings.find(f => f.category === 'Pair')?.target;
      if (target?.mode !== 'sprint') throw new Error('Missing sprint target');
      expect(generateSprintProblem(target.config, createRng(42))).toMatchObject({ op, left, right });
      if (op === 'add') {
        expect(findings.find(f => f.category === 'Carry')?.target)
          .toMatchObject({ mode: 'carry', setup: { scope: { rungId: 'carry-double-chain' } } });
      }
    },
  );

  it('identifies families and contest topics with hints, reveals and corrected mistakes', () => {
    const runs = ['mul-by-11', 'fac-grouping', 'amc-mixtures-percents'].map((topic, i): SessionRecord => ({
      ...run, mode: i === 0 ? 'practice' : i === 1 ? 'factoring' : 'amc',
      replay: [
        { type: 'problem', problemId: 1, display: topic, topic, dtMs: 0 },
        { type: 'hint', problemId: 1, dtMs: 20 },
        { type: 'reveal', problemId: 1, dtMs: 3000 },
      ],
    }));
    const findings = findWeaknesses({ runs: [...runs, {
      ...run, mode: 'amc', replay: [
        { type: 'problem', problemId: 1, display: 'rates', topic: 'amc-rates-work', dtMs: 0 },
        { type: 'solve', problemId: 1, dtMs: 4000, latencyMs: 4000 },
      ],
    }] });
    expect(findings.map(f => f.target)).toMatchObject([
      { mode: 'practice', setup: { scope: { familyId: 'special-multipliers' } } },
      { mode: 'factoring', setup: { scope: { topicId: 'fac-grouping' } } },
      { mode: 'amc', setup: { scope: { topicId: 'amc-mixtures-percents' } } },
    ]);
  });
});
