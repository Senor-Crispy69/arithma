import { describe, expect, it } from 'vitest';
import { isPureMathExpression, tokenizeMathText, toLatexFormula } from './latex';

describe('latex engine', () => {
  it('converts Unicode operators, scripts, roots, and floors to KaTeX LaTeX', () => {
    expect(toLatexFormula('N ÷ 125 = (N × 8) ÷ 1000')).toBe(
      'N \\div 125 = (N \\times 8) \\div 1000',
    );
    expect(toLatexFormula('x⁴ + 4b⁴ = (x² − 2bx + 2b²)(x² + 2bx + 2b²)')).toBe(
      'x^{4} + 4b^{4} = (x^{2} - 2bx + 2b^{2})(x^{2} + 2bx + 2b^{2})',
    );
    expect(toLatexFormula('√(a² + b²) · ⌊360/60⌋')).toBe(
      '\\sqrt{a^{2} + b^{2}} \\cdot \\lfloor 360/60 \\rfloor',
    );
    expect(toLatexFormula('v_avg = 2v₁v₂ / (v₁ + v₂)')).toBe(
      'v_{\\text{avg}} = 2v_{1}v_{2} / (v_{1} + v_{2})',
    );
  });

  it('distinguishes pure mathematical formulas from prose rules', () => {
    expect(isPureMathExpression('N ÷ 5 = (N × 2) ÷ 10')).toBe(true);
    expect(isPureMathExpression('x² + (p+q)x + pq = (x+p)(x+q)')).toBe(true);
    expect(isPureMathExpression('v_avg = 2ab/(a+b)')).toBe(true);
    expect(isPureMathExpression('Add hundreds, then tens, then ones')).toBe(false);
    expect(isPureMathExpression('Conserve solute or dry-matter mass')).toBe(false);
  });

  it('tokenizes inline math inside hints and AMC word problems without mangling prose', () => {
    const tokens = tokenizeMathText('Double 435 → 870, then compute 111 ÷ 37 = 3.');
    const mathValues = tokens.filter((t) => t.kind === 'math').map((t) => t.value);
    expect(mathValues).toContain('435 → 870');
    expect(mathValues).toContain('111 ÷ 37 = 3');
    expect(tokens.some((t) => t.kind === 'text' && t.value.includes('Double'))).toBe(true);

    const amcTokens = tokenizeMathText('Find ordered pairs satisfying 1/x + 1/y = 1/12.');
    const amcMath = amcTokens.filter((t) => t.kind === 'math').map((t) => t.value);
    expect(amcMath).toContain('1/x + 1/y = 1/12');
    expect(tokenizeMathText('two-digit number').every((t) => t.kind === 'text')).toBe(true);
  });
});
