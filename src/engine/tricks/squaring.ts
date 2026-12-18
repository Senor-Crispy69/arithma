import { pick, randInt } from '../rng';
import type { TrickDefinition } from '../types';

export const SQUARING_TRICKS: readonly TrickDefinition[] = [
  {
    id: 'sq-ending-in-5',
    familyId: 'squaring',
    title: 'Square Ending in 5',
    shortFormula: 'n5² = n(n + 1) | 25',
    cue: 'Squaring any number whose last digit is 5',
    explanation:
      'Multiply the prefix before the 5 by one more than itself, then tack 25 onto the end.',
    targetMs: 3200,
    workedExamples: [
      {
        display: '75²',
        answer: 5625,
        steps: [
          'Prefix is 7: 7 × 8 = 56',
          'Append 25 → 5625',
        ],
      },
      {
        display: '115²',
        answer: 13225,
        steps: [
          'Prefix is 11: 11 × 12 = 132',
          'Append 25 → 13225',
        ],
      },
    ],
    generate(rng) {
      const prefix = randInt(rng, 1, 19);
      const n = prefix * 10 + 5;
      const front = prefix * (prefix + 1);
      return {
        trickId: 'sq-ending-in-5',
        familyId: 'squaring',
        display: `${n}²`,
        operands: [n],
        operatorSymbol: '²',
        answer: n * n,
        hintSteps: [
          `Take prefix ${prefix} and multiply ${prefix} × ${prefix + 1} = ${front}`,
          `Append 25 to ${front}`,
        ],
      };
    },
  },
  {
    id: 'sq-ending-in-1',
    familyId: 'squaring',
    title: 'Square Ending in 1',
    shortFormula: '(10k + 1)² = (10k)² + 2(10k) + 1',
    cue: 'Squaring any number ending in 1',
    explanation:
      'Step down by 1 to the round multiple of 10, square it, then add twice that round number plus 1.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '61²',
        answer: 3721,
        steps: [
          '60² = 3600',
          'Add 60 + 61 = 121: 3600 + 121 = 3721',
        ],
      },
      {
        display: '81²',
        answer: 6561,
        steps: [
          '80² = 6400',
          'Add 80 + 81 = 161 → 6561',
        ],
      },
    ],
    generate(rng) {
      const k = randInt(rng, 2, 12);
      const base = k * 10;
      const n = base + 1;
      const baseSq = base * base;
      const step = base + n;
      return {
        trickId: 'sq-ending-in-1',
        familyId: 'squaring',
        display: `${n}²`,
        operands: [n],
        operatorSymbol: '²',
        answer: n * n,
        hintSteps: [
          `Square ${base}² = ${baseSq}`,
          `Add ${base} + ${n} = ${step} to ${baseSq}`,
        ],
      };
    },
  },
  {
    id: 'sq-ending-in-9',
    familyId: 'squaring',
    title: 'Square Ending in 9',
    shortFormula: '(10k − 1)² = (10k)² − 2(10k) + 1',
    cue: 'Squaring any number ending in 9',
    explanation:
      'Step up by 1 to the next clean ten, square it, then subtract (10k + n).',
    targetMs: 4400,
    workedExamples: [
      {
        display: '59²',
        answer: 3481,
        steps: [
          '60² = 3600',
          'Subtract 60 + 59 = 119: 3600 − 119 = 3481',
        ],
      },
      {
        display: '79²',
        answer: 6241,
        steps: [
          '80² = 6400',
          'Subtract 159 → 6241',
        ],
      },
    ],
    generate(rng) {
      const k = randInt(rng, 2, 12);
      const base = k * 10;
      const n = base - 1;
      const baseSq = base * base;
      const step = base + n;
      return {
        trickId: 'sq-ending-in-9',
        familyId: 'squaring',
        display: `${n}²`,
        operands: [n],
        operatorSymbol: '²',
        answer: n * n,
        hintSteps: [
          `Square ${base}² = ${baseSq}`,
          `Subtract ${base} + ${n} = ${step} from ${baseSq}`,
        ],
      };
    },
  },
  {
    id: 'sq-50s',
    familyId: 'squaring',
    title: 'Square in the 50s',
    shortFormula: '(50 + d)² = (25 + d) | d²',
    cue: 'Squaring any number from 51 to 59',
    explanation:
      'Add the units digit to 25 for the hundreds, then attach the two-digit square of the units digit.',
    targetMs: 3400,
    workedExamples: [
      {
        display: '57²',
        answer: 3249,
        steps: [
          'Front: 25 + 7 = 32',
          'Back: 7² = 49 → 3249',
        ],
      },
      {
        display: '52²',
        answer: 2704,
        steps: [
          'Front: 25 + 2 = 27',
          'Back (2 digits): 2² = 04 → 2704',
        ],
      },
    ],
    generate(rng) {
      const d = randInt(rng, 1, 9);
      const n = 50 + d;
      const front = 25 + d;
      const back = String(d * d).padStart(2, '0');
      return {
        trickId: 'sq-50s',
        familyId: 'squaring',
        display: `${n}²`,
        operands: [n],
        operatorSymbol: '²',
        answer: n * n,
        hintSteps: [
          `Front hundreds: 25 + ${d} = ${front}`,
          `Attach 2-digit square ${d}² = ${back} to ${front}`,
        ],
      };
    },
  },
  {
    id: 'sq-40s',
    familyId: 'squaring',
    title: 'Square in the 40s',
    shortFormula: '(50 − d)² = (25 − d) | d²',
    cue: 'Squaring any number from 41 to 49',
    explanation:
      'Subtract the distance below 50 from 25 for the hundreds, then attach the two-digit square of that distance.',
    targetMs: 3600,
    workedExamples: [
      {
        display: '44²',
        answer: 1936,
        steps: [
          '44 is 6 below 50 → front: 25 − 6 = 19',
          'Back: 6² = 36 → 1936',
        ],
      },
      {
        display: '48²',
        answer: 2304,
        steps: [
          '48 is 2 below 50 → 25 − 2 = 23',
          'Back: 2² = 04 → 2304',
        ],
      },
    ],
    generate(rng) {
      const d = randInt(rng, 1, 9);
      const n = 50 - d;
      const front = 25 - d;
      const back = String(d * d).padStart(2, '0');
      return {
        trickId: 'sq-40s',
        familyId: 'squaring',
        display: `${n}²`,
        operands: [n],
        operatorSymbol: '²',
        answer: n * n,
        hintSteps: [
          `${n} is ${d} below 50: front = 25 − ${d} = ${front}`,
          `Attach 2-digit square ${d}² = ${back} to ${front}`,
        ],
      };
    },
  },
  {
    id: 'sq-near-100',
    familyId: 'squaring',
    title: 'Square Near 100',
    shortFormula: '(100 ± d)² = (100 ± 2d) | d²',
    cue: 'Squaring numbers between 88–99 or 101–115',
    explanation:
      'Double the offset from 100 (or shift n by that offset) for the hundreds, then add the square of the offset.',
    targetMs: 4000,
    workedExamples: [
      {
        display: '94²',
        answer: 8836,
        steps: [
          '94 is 6 below 100 → 94 − 6 = 88',
          'Back: 6² = 36 → 8836',
        ],
      },
      {
        display: '107²',
        answer: 11449,
        steps: [
          '107 is 7 above 100 → 107 + 7 = 114',
          'Back: 7² = 49 → 11449',
        ],
      },
    ],
    generate(rng) {
      const below = rng() < 0.5;
      const d = below ? randInt(rng, 2, 11) : randInt(rng, 2, 14);
      const n = below ? 100 - d : 100 + d;
      const front = below ? n - d : n + d;
      const dSq = d * d;
      return {
        trickId: 'sq-near-100',
        familyId: 'squaring',
        display: `${n}²`,
        operands: [n],
        operatorSymbol: '²',
        answer: n * n,
        hintSteps: [
          `Offset from 100 is ${d}: shifted front = ${front} (${front * 100})`,
          `Add ${d}² = ${dSq} to ${front * 100}`,
        ],
      };
    },
  },
  {
    id: 'sq-anchor-identity',
    familyId: 'squaring',
    title: 'Nearest-Ten Anchor Identity',
    shortFormula: 'n² = (n − d)(n + d) + d²',
    cue: 'Any 2-digit square 2–4 away from a clean ten',
    explanation:
      'Shift up and down by distance d to hit a clean multiple of 10, multiply that friendly pair, then add d².',
    targetMs: 4800,
    workedExamples: [
      {
        display: '37²',
        answer: 1369,
        steps: [
          'Nearest ten is 40 (d = 3)',
          'Multiply (37 − 3)(37 + 3) = 34 × 40 = 1360',
          'Add 3²: 1360 + 9 = 1369',
        ],
      },
      {
        display: '73²',
        answer: 5329,
        steps: [
          'Nearest ten is 70 (d = 3)',
          '70 × 76 = 5320',
          '5320 + 3² = 5329',
        ],
      },
    ],
    generate(rng) {
      const tens = randInt(rng, 2, 8);
      const u = pick(rng, [2, 3, 4, 6, 7, 8] as const);
      const n = tens * 10 + u;
      const d = u < 5 ? u : 10 - u;
      const lo = n - d;
      const hi = n + d;
      const product = lo * hi;
      return {
        trickId: 'sq-anchor-identity',
        familyId: 'squaring',
        display: `${n}²`,
        operands: [n],
        operatorSymbol: '²',
        answer: n * n,
        hintSteps: [
          `Step ${d} to nearest ten: (${lo} × ${hi})`,
          `Compute ${lo} × ${hi} = ${product}`,
          `Add ${d}² = ${d * d} to ${product}`,
        ],
      };
    },
  },
];
