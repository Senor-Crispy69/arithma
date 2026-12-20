import { describe, expect, it } from 'vitest';
import { evaluateFactoredAnswer } from '../algebra/polynomial';
import { createRng } from '../rng';
import type { ContestDifficulty } from '../types';
import {
  ALL_FACTORING_TOPIC_IDS,
  createInitialFactoringMasteryMap,
  generateFactoringProblem,
  generateTopicFactoringProblem,
} from './index';

describe('Factoring Parametric Curriculum & Property Suite', () => {
  it(
    'every topic × tier generates valid irreducible factorizations that auto-match canonicalFactored and reject unfactored prompts (6,300 draws)',
    () => {
      const rng = createRng(20261220);
      const tiers: readonly ContestDifficulty[] = ['early', 'mid', 'late'];

      for (const topicId of ALL_FACTORING_TOPIC_IDS) {
        for (const tier of tiers) {
          for (let i = 0; i < 300; i++) {
            const p = generateTopicFactoringProblem(topicId, tier, rng);

            expect(p.promptDisplay.length).toBeGreaterThan(0);
            expect(p.canonicalFactored.length).toBeGreaterThan(0);
            expect(p.hintSteps.length).toBeGreaterThanOrEqual(2);
            expect(p.hintSteps.length).toBeLessThanOrEqual(4);
            expect(p.workedSteps.length).toBeGreaterThanOrEqual(2);

            // Guarantee zero shortcut-colliding variables (only x and y allowed)
            expect(/[a-wzA-WZ]/.test(p.canonicalFactored.replace(/[xyXY]/g, ''))).toBe(
              false,
            );

            // Canonical answer MUST match immediately
            const ok = evaluateFactoredAnswer(p.canonicalFactored, p.expectation);
            if (!ok.matched) {
              throw new Error(
                `Canonical answer failed match for ${topicId} (${tier}): prompt="${p.promptDisplay}" canonical="${p.canonicalFactored}"`,
              );
            }

            // Unfactored prompt MUST NEVER match
            const echo = evaluateFactoredAnswer(p.promptDisplay, p.expectation);
            if (echo.matched) {
              throw new Error(
                `Unfactored echo matched for ${topicId} (${tier}): prompt="${p.promptDisplay}"`,
              );
            }
          }
        }
      }
    },
    15_000,
  );

  it('adaptive mixed generator avoids back-to-back topic repetition and cycles cleanly', () => {
    const rng = createRng(99);
    const mastery = createInitialFactoringMasteryMap();
    let recent: typeof ALL_FACTORING_TOPIC_IDS[number][] = [];
    let prevPrompt: string | null = null;

    for (let i = 0; i < 40; i++) {
      const next = generateFactoringProblem(
        { scope: { kind: 'all' }, difficulty: 'mixed' },
        mastery,
        recent,
        rng,
        prevPrompt,
      );
      if (recent.length > 0) {
        expect(next.topicId).not.toBe(recent[0]);
      }
      expect(next.promptDisplay).not.toBe(prevPrompt);
      recent = [next.topicId, ...recent.slice(0, 5)];
      prevPrompt = next.promptDisplay;
    }
  });
});
