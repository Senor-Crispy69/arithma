import { describe, expect, it } from 'vitest';
import type { FactorExpectation } from '../types';
import {
  evaluateFactoredAnswer,
  parsePolynomial,
  polyContentGcd,
  polyEquals,
  polyTotalDegree,
} from './polynomial';

describe('Sparse Z[x, y] Polynomial Engine & Factored Evaluator', () => {
  it('parses implicit juxtaposition, superscripts, and multivariate expansions identically', () => {
    const a = parsePolynomial('(x - 3)(x + 7)');
    const b = parsePolynomial('x² + 4x − 21');
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(polyEquals(a!, b!)).toBe(true);
    expect(polyTotalDegree(a!)).toBe(2);
    expect(polyContentGcd(a!)).toBe(1);
  });

  it('handles mid-keystroke incomplete syntax safely without throwing', () => {
    const exp: FactorExpectation = {
      kind: 'polynomial',
      expandedTarget: 'x^2 + 4x - 21',
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: 1,
    };

    for (const partial of ['', '(', '(x-', '(x-3)(', '(x-3)(x+', '2x^']) {
      const res = evaluateFactoredAnswer(partial, exp);
      expect(res.validSyntax).toBe(false);
      expect(res.matched).toBe(false);
    }
  });

  it('accepts commuted, spaced, explicit-mul, and sign-flipped quadratic factorizations while rejecting echoes', () => {
    const exp: FactorExpectation = {
      kind: 'polynomial',
      expandedTarget: 'x^2 + 4x - 21',
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: 1,
    };

    expect(evaluateFactoredAnswer('(x-3)(x+7)', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('(x + 7)(x - 3)', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('(x−3)*(x+7)', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('(-x+3)(-x-7)', exp).matched).toBe(true);

    // Reject unfactored or trivially wrapped echoes
    expect(evaluateFactoredAnswer('x^2 + 4x - 21', exp).matched).toBe(false);
    expect(evaluateFactoredAnswer('1*(x^2 + 4x - 21)', exp).matched).toBe(false);
    expect(evaluateFactoredAnswer('(x - 2)^2 + 8x - 25', exp).matched).toBe(false);
  });

  it('enforces full integer GCF and monomial variable extraction', () => {
    const exp: FactorExpectation = {
      kind: 'polynomial',
      expandedTarget: '2x^3 + 10x^2',
      expectedFactorDegrees: [1, 1, 1],
      expectedIntegerContent: 2,
    };

    expect(evaluateFactoredAnswer('2x^2(x + 5)', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('2*x*x*(x+5)', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('(x+5)*2x²', exp).matched).toBe(true);

    // Reject unextracted scalar or variable GCF
    expect(evaluateFactoredAnswer('x^2(2x + 10)', exp).matched).toBe(false);
    expect(evaluateFactoredAnswer('2x(x^2 + 5x)', exp).matched).toBe(false);
    expect(evaluateFactoredAnswer('2(x^3 + 5x^2)', exp).matched).toBe(false);
    expect(evaluateFactoredAnswer('2x^3 + 10x^2', exp).matched).toBe(false);
  });

  it('accepts squared binomials written either with exponent or repeated factors', () => {
    const exp: FactorExpectation = {
      kind: 'polynomial',
      expandedTarget: 'x^2 + 6x + 9',
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: 1,
    };

    expect(evaluateFactoredAnswer('(x+3)^2', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('(x+3)²', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('(x+3)(x+3)', exp).matched).toBe(true);
    expect(evaluateFactoredAnswer('x^2+6x+9', exp).matched).toBe(false);
  });

  it('validates multivariate SFFT, sum/difference of cubes, and Sophie Germain quartics', () => {
    const sfft: FactorExpectation = {
      kind: 'polynomial',
      expandedTarget: 'xy + 3x - 5y - 15',
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: 1,
    };
    expect(evaluateFactoredAnswer('(x-5)(y+3)', sfft).matched).toBe(true);
    expect(evaluateFactoredAnswer('(y+3)(x-5)', sfft).matched).toBe(true);
    expect(evaluateFactoredAnswer('x(y+3) - 5(y+3)', sfft).matched).toBe(false);

    const cubes: FactorExpectation = {
      kind: 'polynomial',
      expandedTarget: '8x^3 + 27y^3',
      expectedFactorDegrees: [1, 2],
      expectedIntegerContent: 1,
    };
    expect(evaluateFactoredAnswer('(2x+3y)(4x^2-6xy+9y^2)', cubes).matched).toBe(true);
    expect(evaluateFactoredAnswer('(4x^2-6xy+9y^2)(2x+3y)', cubes).matched).toBe(true);

    const germain: FactorExpectation = {
      kind: 'polynomial',
      expandedTarget: 'x^4 + 64',
      expectedFactorDegrees: [2, 2],
      expectedIntegerContent: 1,
    };
    expect(evaluateFactoredAnswer('(x^2-4x+8)(x^2+4x+8)', germain).matched).toBe(true);
    expect(evaluateFactoredAnswer('(x^2+8)^2 - 16x^2', germain).matched).toBe(false);
  });

  it('validates number-theoretic integer-product factorizations and rejects trivial 1*N', () => {
    const numExp: FactorExpectation = {
      kind: 'integer-product',
      expandedTarget: '9991',
      expectedFactorDegrees: [],
      expectedIntegerContent: 9991,
      minIntegerFactors: 2,
    };

    expect(evaluateFactoredAnswer('97*103', numExp).matched).toBe(true);
    expect(evaluateFactoredAnswer('103 * 97', numExp).matched).toBe(true);
    expect(evaluateFactoredAnswer('(100-3)(100+3)', numExp).matched).toBe(true);
    expect(evaluateFactoredAnswer('9991', numExp).matched).toBe(false);
    expect(evaluateFactoredAnswer('1*9991', numExp).matched).toBe(false);
    expect(evaluateFactoredAnswer('(-1)*(-9991)', numExp).matched).toBe(false);
  });
});
