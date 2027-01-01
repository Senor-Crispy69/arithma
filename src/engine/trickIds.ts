import type { TrickFamilyId, TrickId } from './types';

export const ALL_TRICK_IDS: readonly TrickId[] = [
  'add-left-to-right',
  'add-round-adjust',
  'add-compatible-pairs',
  'add-near-doubles',
  'add-mirror-reversal',
  'add-triple-cluster',
  'add-arithmetic-series',
  'sub-shopkeeper-count-up',
  'sub-from-power-of-ten',
  'sub-round-subtrahend',
  'sub-constant-difference',
  'sub-left-to-right-no-borrow',
  'sub-mirror-reversal',
  'sub-split-century-bridge',
  'mul-by-11',
  'mul-by-5',
  'mul-by-25',
  'mul-by-125',
  'mul-by-9',
  'mul-by-99',
  'mul-by-15',
  'mul-double-and-halve',
  'mul-difference-of-squares',
  'mul-same-tens-ones-sum-10',
  'mul-ones-same-tens-sum-10',
  'mul-teens-cross',
  'mul-above-100',
  'mul-below-100',
  'sq-ending-in-5',
  'sq-ending-in-1',
  'sq-ending-in-9',
  'sq-50s',
  'sq-40s',
  'sq-near-100',
  'sq-anchor-identity',
  'div-by-5',
  'div-by-25',
  'div-by-4-and-8',
  'div-cancel-zeros-factors',
  'div-split-dividend',
  'div-sequential-factors',
  'div-by-9-and-11-exact',
  'div-by-125',
  'div-by-15',
  'div-by-50',
  'div-by-75',
  'div-scale-by-2',
  'div-halve-both',
  'div-by-37-repdigit',
] as const;

export const TRICK_FAMILY_IDS: readonly TrickFamilyId[] = [
  'addition',
  'subtraction',
  'special-multipliers',
  'multiplication-patterns',
  'squaring',
  'division',
] as const;

export function isTrickId(value: unknown): value is TrickId {
  return typeof value === 'string' && (ALL_TRICK_IDS as readonly string[]).includes(value);
}

export function isTrickFamilyId(value: unknown): value is TrickFamilyId {
  return typeof value === 'string' && (TRICK_FAMILY_IDS as readonly string[]).includes(value);
}
