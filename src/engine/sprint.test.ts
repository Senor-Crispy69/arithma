import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import {
  DEFAULT_SPRINT_CONFIG,
  SPRINT_PRESETS,
  computeSprintCardinality,
  detectPresetId,
  evaluateAnswerBuffer,
  generateSprintProblem,
  validateSprintConfig,
} from './sprint';
import type { ArithmeticProblem, SprintConfig } from './types';

describe('sprint engine', () => {
  it('validates config operations and bounds', () => {
    expect(validateSprintConfig(DEFAULT_SPRINT_CONFIG)).toEqual({ valid: true });
    expect(validateSprintConfig({ ...DEFAULT_SPRINT_CONFIG, operations: [] }).valid).toBe(false);
    expect(
      validateSprintConfig({
        ...DEFAULT_SPRINT_CONFIG,
        addRange: { minA: 10, maxA: 5, minB: 2, maxB: 10 },
      }).valid,
    ).toBe(false);
    expect(
      validateSprintConfig({
        ...DEFAULT_SPRINT_CONFIG,
        mulRange: { minA: 0, maxA: 10, minB: 2, maxB: 10 },
      }).valid,
    ).toBe(false);
    expect(
      validateSprintConfig({
        ...DEFAULT_SPRINT_CONFIG,
        addRange: { minA: 1, maxA: 10000, minB: 2, maxB: 10 },
      }).valid,
    ).toBe(false);
  });

  it('detects preset id accurately', () => {
    expect(detectPresetId(SPRINT_PRESETS.standard.addRange, SPRINT_PRESETS.standard.mulRange)).toBe('standard');
    expect(detectPresetId(SPRINT_PRESETS.gentle.addRange, SPRINT_PRESETS.gentle.mulRange)).toBe('gentle');
    expect(detectPresetId(SPRINT_PRESETS.heavy.addRange, SPRINT_PRESETS.heavy.mulRange)).toBe('heavy');
    expect(
      detectPresetId(
        { minA: 5, maxA: 50, minB: 2, maxB: 100 },
        SPRINT_PRESETS.standard.mulRange,
      ),
    ).toBe('custom');
  });

  it('generates 10,000 valid non-repeating problems per preset with exact integer arithmetic', { timeout: 15_000 }, () => {
    const presetConfigs: SprintConfig[] = (['standard', 'gentle', 'heavy'] as const).map((presetId) => ({
      durationSeconds: 120,
      operations: ['add', 'sub', 'mul', 'div'],
      ...SPRINT_PRESETS[presetId],
      presetId,
    }));

    for (const config of presetConfigs) {
      const rng = createRng(2026);
      let prev: ArithmeticProblem | null = null;
      for (let i = 0; i < 10_000; i++) {
        const p = generateSprintProblem(config, rng, prev);
        expect(Number.isInteger(p.answer)).toBe(true);
        expect(p.answer).toBeGreaterThanOrEqual(0);
        if (p.op === 'add') {
          expect(p.left + p.right).toBe(p.answer);
          expect(p.left).toBeGreaterThanOrEqual(config.addRange.minA);
          expect(p.left).toBeLessThanOrEqual(config.addRange.maxA);
          expect(p.right).toBeGreaterThanOrEqual(config.addRange.minB);
          expect(p.right).toBeLessThanOrEqual(config.addRange.maxB);
        } else if (p.op === 'sub') {
          expect(p.left - p.right).toBe(p.answer);
          expect(p.right).toBeGreaterThanOrEqual(config.addRange.minA);
          expect(p.right).toBeLessThanOrEqual(config.addRange.maxA);
          expect(p.answer).toBeGreaterThanOrEqual(config.addRange.minB);
          expect(p.answer).toBeLessThanOrEqual(config.addRange.maxB);
        } else if (p.op === 'mul') {
          expect(p.left * p.right).toBe(p.answer);
          expect(p.left).toBeGreaterThanOrEqual(config.mulRange.minA);
          expect(p.left).toBeLessThanOrEqual(config.mulRange.maxA);
          expect(p.right).toBeGreaterThanOrEqual(config.mulRange.minB);
          expect(p.right).toBeLessThanOrEqual(config.mulRange.maxB);
        } else {
          expect(p.right).toBeGreaterThan(0);
          expect(p.left % p.right).toBe(0);
          expect(p.left / p.right).toBe(p.answer);
          expect(p.right).toBeGreaterThanOrEqual(config.mulRange.minA);
          expect(p.right).toBeLessThanOrEqual(config.mulRange.maxA);
          expect(p.answer).toBeGreaterThanOrEqual(config.mulRange.minB);
          expect(p.answer).toBeLessThanOrEqual(config.mulRange.maxB);
        }
        if (prev) {
          const sameAsPrev =
            p.op === prev.op && p.left === prev.left && p.right === prev.right;
          expect(sameAsPrev).toBe(false);
        }
        prev = p;
      }
    }
  });

  it('handles degenerate cardinality-1 range without infinite loop', () => {
    const config: SprintConfig = {
      durationSeconds: 30,
      operations: ['div'],
      addRange: { minA: 2, maxA: 10, minB: 2, maxB: 10 },
      mulRange: { minA: 5, maxA: 5, minB: 7, maxB: 7 },
      presetId: 'custom',
    };
    expect(computeSprintCardinality(config)).toBe(1);
    const rng = createRng(1);
    const first = generateSprintProblem(config, rng, null);
    const second = generateSprintProblem(config, rng, first);
    expect(first.display).toBe('35 ÷ 5');
    expect(second.display).toBe('35 ÷ 5');
    expect(second.answer).toBe(7);
  });

  it('evaluates auto-submit answer buffer with leading-zero guard and digit cap', () => {
    expect(evaluateAnswerBuffer('42', 42)).toEqual({ buffer: '42', matched: true });
    expect(evaluateAnswerBuffer('042', 42)).toEqual({ buffer: '042', matched: false });
    expect(evaluateAnswerBuffer('0', 0)).toEqual({ buffer: '0', matched: true });
    expect(evaluateAnswerBuffer('00', 0)).toEqual({ buffer: '00', matched: false });
    expect(evaluateAnswerBuffer('123456789', 42)).toEqual({ buffer: '123456', matched: false });
    expect(evaluateAnswerBuffer('12a3b', 123)).toEqual({ buffer: '123', matched: true });
  });
});
