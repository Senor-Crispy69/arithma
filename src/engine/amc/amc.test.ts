import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import { evaluateAnswerBuffer } from '../sprint';
import type { ContestDifficulty } from '../types';
import {
  ALL_AMC_TOPIC_IDS,
  createInitialAmcMasteryMap,
  generateAmcProblem,
  generateTopicAmcProblem,
} from './index';

describe('AMC 10/12 Word Problems Parametric Curriculum & Property Suite', () => {
  it(
    'every archetype × contest tier produces exact safe non-negative integer answers, 3 progressive hints, and full worked derivations (5,400 draws)',
    () => {
      const rng = createRng(17292026);
      const tiers: readonly ContestDifficulty[] = ['early', 'mid', 'late'];

      for (const topicId of ALL_AMC_TOPIC_IDS) {
        for (const tier of tiers) {
          const seenIds = new Set<string>();
          for (let i = 0; i < 300; i++) {
            const p = generateTopicAmcProblem(topicId, tier, rng);
            seenIds.add(p.id);

            expect(p.statement.length).toBeGreaterThan(30);
            expect(p.questionPrompt.length).toBeGreaterThan(5);
            expect(Number.isInteger(p.answer)).toBe(true);
            expect(Number.isSafeInteger(p.answer)).toBe(true);
            expect(p.answer).toBeGreaterThanOrEqual(0);

            expect(p.hintSteps.length).toBe(3);
            for (const h of p.hintSteps) {
              expect(h.length).toBeGreaterThan(10);
            }
            expect(p.workedSteps.length).toBeGreaterThanOrEqual(2);

            // Auto-submit integer buffer evaluator matches exact answer string
            expect(evaluateAnswerBuffer(String(p.answer), p.answer).matched).toBe(true);
          }
          // Parametric variety check
          expect(seenIds.size).toBeGreaterThan(5);
        }
      }
    },
    15_000,
  );

  it('adaptive mixed AMC generator rotates archetypes without immediate repeats', () => {
    const rng = createRng(314159);
    const mastery = createInitialAmcMasteryMap();
    let recent: typeof ALL_AMC_TOPIC_IDS[number][] = [];
    let prevId: string | null = null;

    for (let i = 0; i < 36; i++) {
      const next = generateAmcProblem(
        { scope: { kind: 'all' }, difficulty: 'mixed' },
        mastery,
        recent,
        rng,
        prevId,
      );
      if (recent.length > 0) {
        expect(next.topicId).not.toBe(recent[0]);
      }
      expect(next.id).not.toBe(prevId);
      recent = [next.topicId, ...recent.slice(0, 4)];
      prevId = next.id;
    }
  });
});
