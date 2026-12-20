import { describe, expect, it } from 'vitest';
import {
  createBackupPayload,
  parseAndValidateBackupJson,
  serializeBackupJson,
  serializeRunsCsv,
} from './export';
import { createInitialMasteryMap } from './mastery';
import type { SessionRecord } from './types';

const SAMPLE_STATE = {
  meta: { schemaVersion: 1 as const, createdAt: '2026-12-17T08:00:00.000Z' },
  prefs: {
    themeId: 'obsidian-amber' as const,
    sound: 'subtle' as const,
    reducedMotion: 'auto' as const,
    keypad: 'auto' as const,
    lastSprintConfig: {
      durationSeconds: 60 as const,
      operations: ['add', 'sub', 'mul', 'div'] as const,
      addRange: { minA: 2, maxA: 100, minB: 2, maxB: 100 },
      mulRange: { minA: 2, maxA: 12, minB: 2, maxB: 100 },
      presetId: 'standard' as const,
    },
    lastPracticeSetup: {
      scope: { kind: 'all' as const },
      timed: false,
      durationSeconds: 60 as const,
    },
  },
  runs: [
    {
      id: 'run-1',
      mode: 'sprint' as const,
      startedAt: '2026-12-17T10:00:00.000Z',
      durationMs: 60000,
      configLabel: '60s • + − × ÷ • "Quoted, Label"',
      fingerprint: 'dur:60|ops:add,div,mul,sub|add:2-100x2-100|mul:2-12x2-100',
      solvedCount: 34,
      avgMs: 1764,
      slowestOp: 'mul' as const,
      isPB: true,
    },
  ] satisfies SessionRecord[],
  pbs: {
    'dur:60|ops:add,div,mul,sub|add:2-100x2-100|mul:2-12x2-100': {
      fingerprint: 'dur:60|ops:add,div,mul,sub|add:2-100x2-100|mul:2-12x2-100',
      configLabel: '60s • + − × ÷ • Standard',
      durationSeconds: 60 as const,
      solvedCount: 34,
      ppm: 34,
      avgTimeMs: 1764,
      achievedAt: '2026-12-17T10:00:00.000Z',
    },
  },
  opStats: {
    add: { solved: 10, totalMs: 12000 },
    sub: { solved: 8, totalMs: 11000 },
    mul: { solved: 9, totalMs: 22000 },
    div: { solved: 7, totalMs: 15000 },
  },
  mastery: createInitialMasteryMap(),
  activity: {
    '2026-12-17': { problems: 34, sessions: 1 },
  },
};

describe('export and import engine', () => {
  it('escapes commas, quotes, and newlines in CSV output per RFC 4180', () => {
    const csv = serializeRunsCsv([
      {
        ...SAMPLE_STATE.runs[0]!,
        configLabel: '60s, "Standard"\nLine2',
      },
    ]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(
      'id,startedAt,mode,durationMs,configLabel,solvedCount,avgMs,slowestOp,hintsUsed,reveals,isPB',
    );
    expect(csv).toContain('"60s, ""Standard""\nLine2"');
  });

  it('round-trips backup JSON export -> import to an identical deep-equal state', () => {
    const stateCopy = structuredClone(SAMPLE_STATE);
    // Avoid readonly literal mismatch by passing plain arrays
    const payload = createBackupPayload({
      ...stateCopy,
      prefs: {
        ...stateCopy.prefs,
        lastSprintConfig: {
          ...stateCopy.prefs.lastSprintConfig,
          operations: [...stateCopy.prefs.lastSprintConfig.operations],
        },
      },
    });
    const json = serializeBackupJson(payload);
    const parsed = parseAndValidateBackupJson(json, json.length);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.summary).toEqual({
        runsCount: 1,
        pbsCount: 1,
        practicedTricksCount: 0,
      });
      expect(parsed.payload.runs).toEqual(SAMPLE_STATE.runs);
      expect(parsed.payload.pbs).toEqual(SAMPLE_STATE.pbs);
      expect(parsed.payload.activity).toEqual(SAMPLE_STATE.activity);
      expect(Object.keys(parsed.payload.factoringMastery)).toHaveLength(7);
      expect(Object.keys(parsed.payload.amcMastery)).toHaveLength(6);
      expect(Object.keys(parsed.payload.carryMastery)).toHaveLength(5);
    }
  });

  it('rejects oversized files (>2MB), malformed JSON, wrong schemaVersion, and invalid nested records', () => {
    expect(parseAndValidateBackupJson('{}', 2 * 1024 * 1024 + 1).ok).toBe(false);
    expect(parseAndValidateBackupJson('{broken', 7).ok).toBe(false);
    expect(parseAndValidateBackupJson(JSON.stringify({ schemaVersion: 2 }), 20).ok).toBe(false);
    expect(
      parseAndValidateBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          meta: { schemaVersion: 1, createdAt: '2026-12-17T00:00:00.000Z' },
          prefs: SAMPLE_STATE.prefs,
          runs: [{ bad: true }],
          pbs: {},
          opStats: SAMPLE_STATE.opStats,
          mastery: SAMPLE_STATE.mastery,
          activity: {},
        }),
      ).ok,
    ).toBe(false);
  });
});
