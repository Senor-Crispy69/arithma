import { randInt } from '../rng';
import type { TrickDefinition } from '../types';

export const SPECIAL_MULTIPLIER_TRICKS: readonly TrickDefinition[] = [
  {
    id: 'mul-by-11',
    familyId: 'special-multipliers',
    title: 'Multiply by 11',
    shortFormula: 'Sum adjacent digits (carry if ≥ 10)',
    cue: 'Multiplying a 2- or 3-digit number by 11',
    explanation:
      'Keep the outer digits on the ends and insert the sums of adjacent digit pairs between them, carrying 1 left whenever a sum reaches 10.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '63 × 11',
        answer: 693,
        steps: [
          'Middle digit: 6 + 3 = 9',
          'Place 9 between 6 and 3 → 693',
        ],
      },
      {
        display: '78 × 11',
        answer: 858,
        steps: [
          'Middle sum: 7 + 8 = 15 (write 5, carry 1)',
          'Leading digit becomes 7 + 1 = 8 → 858',
        ],
      },
    ],
    generate(rng) {
      const twoDigit = rng() < 0.7;
      const n = twoDigit ? randInt(rng, 14, 96) : randInt(rng, 112, 489);
      const tenN = n * 10;
      return {
        trickId: 'mul-by-11',
        familyId: 'special-multipliers',
        display: `${n} × 11`,
        operands: [n, 11],
        operatorSymbol: '×',
        answer: n * 11,
        hintSteps: [
          `Compute 10 × ${n} = ${tenN}`,
          `Add ${n} to ${tenN} (or sum neighbor digits of ${n})`,
        ],
      };
    },
  },
  {
    id: 'mul-by-5',
    familyId: 'special-multipliers',
    title: 'Multiply by 5',
    shortFormula: 'N × 5 = (N × 10) ÷ 2',
    cue: 'Multiplying any integer by 5',
    explanation:
      'Since 5 is half of 10, halve the number first (or append 0 and halve); odd numbers simply end in 5.',
    targetMs: 3200,
    workedExamples: [
      {
        display: '148 × 5',
        answer: 740,
        steps: [
          'Halve 148: 148 ÷ 2 = 74',
          'Multiply by 10: 74 × 10 = 740',
        ],
      },
      {
        display: '87 × 5',
        answer: 435,
        steps: [
          '10 × 87 = 870',
          'Halve 870 = 435',
        ],
      },
    ],
    generate(rng) {
      const n = randInt(rng, 18, 248);
      const tenN = n * 10;
      return {
        trickId: 'mul-by-5',
        familyId: 'special-multipliers',
        display: `${n} × 5`,
        operands: [n, 5],
        operatorSymbol: '×',
        answer: n * 5,
        hintSteps: [
          `Multiply ${n} by 10 → ${tenN}`,
          `Halve ${tenN} (${tenN} ÷ 2)`,
        ],
      };
    },
  },
  {
    id: 'mul-by-25',
    familyId: 'special-multipliers',
    title: 'Multiply by 25',
    shortFormula: 'N × 25 = (N ÷ 4) × 100',
    cue: 'Multiplying a multiple of 4 by 25',
    explanation:
      'Since 25 = 100 ÷ 4, divide the other factor by 4 (halve twice) and append two zeros.',
    targetMs: 3600,
    workedExamples: [
      {
        display: '68 × 25',
        answer: 1700,
        steps: [
          'Divide 68 by 4: 68 ÷ 2 = 34 → 34 ÷ 2 = 17',
          'Multiply by 100 → 1700',
        ],
      },
      {
        display: '112 × 25',
        answer: 2800,
        steps: [
          'Divide 112 by 4 = 28',
          'Append 00 → 2800',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 4, 48);
      const n = q * 4;
      const half = n / 2;
      return {
        trickId: 'mul-by-25',
        familyId: 'special-multipliers',
        display: `${n} × 25`,
        operands: [n, 25],
        operatorSymbol: '×',
        answer: n * 25,
        hintSteps: [
          `Halve ${n} twice: ${n} ÷ 2 = ${half}, then ${half} ÷ 2 = ${q}`,
          `Multiply ${q} × 100`,
        ],
      };
    },
  },
  {
    id: 'mul-by-125',
    familyId: 'special-multipliers',
    title: 'Multiply by 125',
    shortFormula: 'N × 125 = (N ÷ 8) × 1000',
    cue: 'Multiplying a multiple of 8 by 125',
    explanation:
      'Since 125 = 1000 ÷ 8, divide the factor by 8 (halve three times) and multiply by 1000.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '56 × 125',
        answer: 7000,
        steps: [
          'Divide 56 by 8 = 7',
          'Multiply 7 × 1000 = 7000',
        ],
      },
      {
        display: '96 × 125',
        answer: 12000,
        steps: [
          '96 ÷ 8 = 12',
          '12 × 1000 = 12000',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 2, 24);
      const n = q * 8;
      return {
        trickId: 'mul-by-125',
        familyId: 'special-multipliers',
        display: `${n} × 125`,
        operands: [n, 125],
        operatorSymbol: '×',
        answer: n * 125,
        hintSteps: [
          `Rewrite 125 as 1000 ÷ 8; divide ${n} ÷ 8 = ${q}`,
          `Multiply ${q} × 1000`,
        ],
      };
    },
  },
  {
    id: 'mul-by-9',
    familyId: 'special-multipliers',
    title: 'Multiply by 9',
    shortFormula: 'N × 9 = (N × 10) − N',
    cue: 'Multiplying any integer by 9',
    explanation:
      'Append a zero to multiply by 10, then subtract the original number once.',
    targetMs: 3600,
    workedExamples: [
      {
        display: '74 × 9',
        answer: 666,
        steps: [
          '74 × 10 = 740',
          '740 − 74 = 666',
        ],
      },
      {
        display: '136 × 9',
        answer: 1224,
        steps: [
          '136 × 10 = 1360',
          '1360 − 136 = 1224',
        ],
      },
    ],
    generate(rng) {
      const n = randInt(rng, 16, 165);
      const tenN = n * 10;
      return {
        trickId: 'mul-by-9',
        familyId: 'special-multipliers',
        display: `${n} × 9`,
        operands: [n, 9],
        operatorSymbol: '×',
        answer: n * 9,
        hintSteps: [
          `Compute 10 × ${n} = ${tenN}`,
          `Subtract ${tenN} − ${n}`,
        ],
      };
    },
  },
  {
    id: 'mul-by-99',
    familyId: 'special-multipliers',
    title: 'Multiply by 99',
    shortFormula: 'N × 99 = (N − 1) | (100 − N)',
    cue: 'Multiplying a 2-digit number by 99',
    explanation:
      'Multiply by 100 and subtract N—which places (N − 1) in the hundreds/thousands and the complement (100 − N) in the last two digits.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '47 × 99',
        answer: 4653,
        steps: [
          'First two digits: 47 − 1 = 46',
          'Last two digits: 100 − 47 = 53 → 4653',
        ],
      },
      {
        display: '82 × 99',
        answer: 8118,
        steps: [
          '8200 − 82',
          '81 | 18 → 8118',
        ],
      },
    ],
    generate(rng) {
      const n = randInt(rng, 14, 96);
      const lead = n - 1;
      const tail = 100 - n;
      return {
        trickId: 'mul-by-99',
        familyId: 'special-multipliers',
        display: `${n} × 99`,
        operands: [n, 99],
        operatorSymbol: '×',
        answer: n * 99,
        hintSteps: [
          `Compute ${n * 100} − ${n} (or lead with ${n} − 1 = ${lead})`,
          `Pair ${lead}00 with complement 100 − ${n} = ${tail}`,
        ],
      };
    },
  },
  {
    id: 'mul-by-15',
    familyId: 'special-multipliers',
    title: 'Multiply by 15',
    shortFormula: 'N × 15 = (N × 10) + (N × 10) ÷ 2',
    cue: 'Multiplying an even number by 15',
    explanation:
      'Multiply by 10, take half of that result, and add the two numbers together (equivalently: add half of N to N, then multiply by 10).',
    targetMs: 3800,
    workedExamples: [
      {
        display: '64 × 15',
        answer: 960,
        steps: [
          'Half of 64 is 32',
          'Add 64 + 32 = 96',
          'Multiply by 10 → 960',
        ],
      },
      {
        display: '46 × 15',
        answer: 690,
        steps: [
          '46 + 23 = 69',
          '69 × 10 = 690',
        ],
      },
    ],
    generate(rng) {
      const half = randInt(rng, 7, 68);
      const n = half * 2;
      const sum = n + half;
      return {
        trickId: 'mul-by-15',
        familyId: 'special-multipliers',
        display: `${n} × 15`,
        operands: [n, 15],
        operatorSymbol: '×',
        answer: n * 15,
        hintSteps: [
          `Take half of ${n}: ${half}`,
          `Add ${n} + ${half} = ${sum}, then multiply by 10`,
        ],
      };
    },
  },
];
