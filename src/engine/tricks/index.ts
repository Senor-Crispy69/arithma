import type { TrickDefinition, TrickFamilyId, TrickFamilyMeta, TrickId } from '../types';
import { ADDITION_TRICKS } from './addition';
import { DIVISION_TRICKS } from './division';
import { MULTIPLICATION_PATTERN_TRICKS } from './multiplicationPatterns';
import { SPECIAL_MULTIPLIER_TRICKS } from './specialMultipliers';
import { SQUARING_TRICKS } from './squaring';
import { SUBTRACTION_TRICKS } from './subtraction';

export const TRICK_FAMILIES: readonly TrickFamilyMeta[] = [
  {
    id: 'addition',
    title: 'Addition',
    description: 'Left-to-right carries, rounding compensation, complements, and series sums.',
    operationSymbol: '+',
  },
  {
    id: 'subtraction',
    title: 'Subtraction',
    description: 'Count-up bridging, equal-shift constant difference, and power-of-ten complements.',
    operationSymbol: '−',
  },
  {
    id: 'special-multipliers',
    title: 'Special Multipliers',
    description: 'High-frequency multipliers: ×5, ×9, ×11, ×15, ×25, ×99, and ×125.',
    operationSymbol: '×',
  },
  {
    id: 'multiplication-patterns',
    title: 'Multiplication Patterns',
    description: 'Double-and-halve, difference of squares, base-100, and cross-digit shortcuts.',
    operationSymbol: '×',
  },
  {
    id: 'squaring',
    title: 'Squaring',
    description: 'Squares ending in 1/5/9, the 40s & 50s, near-100, and anchor identities.',
    operationSymbol: 'x²',
  },
  {
    id: 'division',
    title: 'Division',
    description: 'Doubling ÷5/÷15/÷25/÷50/÷75/÷125, halving, factor chains, scaling, and ÷37 repdigits.',
    operationSymbol: '÷',
  },
] as const;

export const TRICK_FAMILIES_BY_ID: Record<TrickFamilyId, TrickFamilyMeta> = Object.fromEntries(
  TRICK_FAMILIES.map((fam) => [fam.id, fam]),
) as Record<TrickFamilyId, TrickFamilyMeta>;

export const ALL_TRICKS: readonly TrickDefinition[] = [
  ...ADDITION_TRICKS,
  ...SUBTRACTION_TRICKS,
  ...SPECIAL_MULTIPLIER_TRICKS,
  ...MULTIPLICATION_PATTERN_TRICKS,
  ...SQUARING_TRICKS,
  ...DIVISION_TRICKS,
];

export const TRICKS_BY_ID: Record<TrickId, TrickDefinition> = Object.fromEntries(
  ALL_TRICKS.map((trick) => [trick.id, trick]),
) as Record<TrickId, TrickDefinition>;

export const TRICKS_BY_FAMILY: Record<TrickFamilyId, readonly TrickDefinition[]> = {
  addition: ADDITION_TRICKS,
  subtraction: SUBTRACTION_TRICKS,
  'special-multipliers': SPECIAL_MULTIPLIER_TRICKS,
  'multiplication-patterns': MULTIPLICATION_PATTERN_TRICKS,
  squaring: SQUARING_TRICKS,
  division: DIVISION_TRICKS,
};

/**
 * Pure parser that evaluates canonical trick display expressions without eval:
 * supports "N²", "A + B (+ C...)", "A − B", "A × B", and "A ÷ B".
 */
export function evaluateDisplayExpression(display: string): number {
  const trimmed = display.trim();
  const sqMatch = trimmed.match(/^(\d+)²$/);
  if (sqMatch) {
    const n = Number.parseInt(sqMatch[1]!, 10);
    return n * n;
  }

  if (trimmed.includes(' + ')) {
    const parts = trimmed.split(' + ').map((s) => Number.parseInt(s.trim(), 10));
    if (parts.some((n) => !Number.isInteger(n))) {
      throw new Error(`Invalid addition display: "${display}"`);
    }
    return parts.reduce((acc, n) => acc + n, 0);
  }

  const binMatch = trimmed.match(/^(\d+)\s*([−×÷])\s*(\d+)$/);
  if (!binMatch) {
    throw new Error(`Unsupported display expression: "${display}"`);
  }
  const left = Number.parseInt(binMatch[1]!, 10);
  const op = binMatch[2]!;
  const right = Number.parseInt(binMatch[3]!, 10);
  if (op === '−') return left - right;
  if (op === '×') return left * right;
  if (op === '÷') return left / right;
  throw new Error(`Unknown operator in "${display}"`);
}
