import { pick, randInt } from '../rng';
import type { TrickDefinition } from '../types';

export const DIVISION_TRICKS: readonly TrickDefinition[] = [
  {
    id: 'div-by-5',
    familyId: 'division',
    title: 'Divide by 5',
    shortFormula: 'N ÷ 5 = (N × 2) ÷ 10',
    cue: 'Dividing a multiple of 5 by 5',
    explanation:
      'Double the dividend and drop the trailing zero (divide by 10)—doubling is faster mentally than dividing by 5.',
    targetMs: 3200,
    workedExamples: [
      {
        display: '435 ÷ 5',
        answer: 87,
        steps: [
          'Double 435 → 870',
          'Divide by 10 (drop zero) → 87',
        ],
      },
      {
        display: '1240 ÷ 5',
        answer: 248,
        steps: [
          'Double 1240 → 2480',
          'Divide by 10 → 248',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 18, 285);
      const dividend = q * 5;
      const doubled = dividend * 2;
      return {
        trickId: 'div-by-5',
        familyId: 'division',
        display: `${dividend} ÷ 5`,
        operands: [dividend, 5],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Double ${dividend}: 2 × ${dividend} = ${doubled}`,
          `Divide ${doubled} by 10 (drop final 0)`,
        ],
      };
    },
  },
  {
    id: 'div-by-25',
    familyId: 'division',
    title: 'Divide by 25',
    shortFormula: 'N ÷ 25 = (N × 4) ÷ 100',
    cue: 'Dividing a multiple of 25 by 25',
    explanation:
      'Multiply the dividend by 4 (double twice), then drop the last two zeros (divide by 100).',
    targetMs: 3800,
    workedExamples: [
      {
        display: '1725 ÷ 25',
        answer: 69,
        steps: [
          'Double 1725 → 3450, double again → 6900',
          'Divide by 100 → 69',
        ],
      },
      {
        display: '950 ÷ 25',
        answer: 38,
        steps: [
          '950 × 4 = 3800',
          '3800 ÷ 100 = 38',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 14, 96);
      const dividend = q * 25;
      const times2 = dividend * 2;
      const times4 = dividend * 4;
      return {
        trickId: 'div-by-25',
        familyId: 'division',
        display: `${dividend} ÷ 25`,
        operands: [dividend, 25],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Double ${dividend} twice: ${times2}, then ${times4}`,
          `Divide ${times4} by 100`,
        ],
      };
    },
  },
  {
    id: 'div-by-4-and-8',
    familyId: 'division',
    title: 'Repeated Halving (÷4 / ÷8)',
    shortFormula: 'N ÷ 4 = (N ÷ 2) ÷ 2;  N ÷ 8 = halve 3×',
    cue: 'Dividing exact multiples by 4 or 8',
    explanation:
      'Replace division by 4 or 8 with two or three quick halvings so every step stays small and simple.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '648 ÷ 8',
        answer: 81,
        steps: [
          '648 ÷ 2 = 324',
          '324 ÷ 2 = 162',
          '162 ÷ 2 = 81',
        ],
      },
      {
        display: '372 ÷ 4',
        answer: 93,
        steps: [
          '372 ÷ 2 = 186',
          '186 ÷ 2 = 93',
        ],
      },
    ],
    generate(rng) {
      const divisor = pick(rng, [4, 8] as const);
      const q = randInt(rng, 16, 135);
      const dividend = q * divisor;
      const h1 = dividend / 2;
      const h2 = h1 / 2;
      return {
        trickId: 'div-by-4-and-8',
        familyId: 'division',
        display: `${dividend} ÷ ${divisor}`,
        operands: [dividend, divisor],
        operatorSymbol: '÷',
        answer: q,
        hintSteps:
          divisor === 4
            ? [`Halve ${dividend} → ${h1}`, `Halve ${h1} once more`]
            : [`Halve ${dividend} → ${h1}`, `Halve again → ${h2}`, `Halve ${h2} a third time`],
      };
    },
  },
  {
    id: 'div-cancel-zeros-factors',
    familyId: 'division',
    title: 'Trailing-Zero & Factor Cancel',
    shortFormula: '(10a) ÷ (10b) = a ÷ b',
    cue: 'Both dividend and divisor end in 0',
    explanation:
      'Strip matching trailing zeros (and common factors of 2 or 3) before dividing.',
    targetMs: 3800,
    workedExamples: [
      {
        display: '1440 ÷ 160',
        answer: 9,
        steps: [
          'Cancel trailing zeros → 144 ÷ 16',
          'Halve both → 72 ÷ 8 = 9',
        ],
      },
      {
        display: '1920 ÷ 120',
        answer: 16,
        steps: [
          'Cancel trailing zeros → 192 ÷ 12',
          '192 ÷ 12 = 16',
        ],
      },
    ],
    generate(rng) {
      const b = randInt(rng, 4, 18);
      const q = randInt(rng, 6, 36);
      const divisor = b * 10;
      const dividend = q * divisor;
      const reducedA = dividend / 10;
      return {
        trickId: 'div-cancel-zeros-factors',
        familyId: 'division',
        display: `${dividend} ÷ ${divisor}`,
        operands: [dividend, divisor],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Cancel the trailing zero from both → ${reducedA} ÷ ${b}`,
          `Compute ${reducedA} ÷ ${b}`,
        ],
      };
    },
  },
  {
    id: 'div-split-dividend',
    familyId: 'division',
    title: 'Friendly-Chunk Dividend Split',
    shortFormula: '(100a ± kb) ÷ b = (100a ÷ b) ± k',
    cue: 'Dividend sits just above or below a clean multiple of the divisor',
    explanation:
      'Jump to a nearby round multiple of the divisor (like 10× or 50× or 100×), divide it cleanly, then add or subtract the small leftover.',
    targetMs: 4400,
    workedExamples: [
      {
        display: '588 ÷ 6',
        answer: 98,
        steps: [
          'Spot 600 = 6 × 100 nearby: 588 = 600 − 12',
          '600 ÷ 6 = 100 and 12 ÷ 6 = 2',
          '100 − 2 = 98',
        ],
      },
      {
        display: '364 ÷ 7',
        answer: 52,
        steps: [
          'Spot 350 = 7 × 50: 364 = 350 + 14',
          '50 + 2 = 52',
        ],
      },
    ],
    generate(rng) {
      const divisor = randInt(rng, 3, 9);
      const anchorQ = pick(rng, [20, 30, 40, 50, 60, 80, 100] as const);
      const delta = pick(rng, [-4, -3, -2, -1, 1, 2, 3, 4] as const);
      const q = anchorQ + delta;
      const anchorDiv = anchorQ * divisor;
      const dividend = q * divisor;
      const diff = Math.abs(delta * divisor);
      const sign = delta > 0 ? '+' : '−';
      return {
        trickId: 'div-split-dividend',
        familyId: 'division',
        display: `${dividend} ÷ ${divisor}`,
        operands: [dividend, divisor],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Split ${dividend} around friendly ${anchorDiv}: ${anchorDiv} ${sign} ${diff}`,
          `Divide ${anchorDiv} ÷ ${divisor} = ${anchorQ} and ${diff} ÷ ${divisor} = ${Math.abs(delta)}`,
          `Combine ${anchorQ} ${sign} ${Math.abs(delta)}`,
        ],
      };
    },
  },
  {
    id: 'div-sequential-factors',
    familyId: 'division',
    title: 'Factor-Chain Division',
    shortFormula: 'N ÷ (a × b) = (N ÷ a) ÷ b',
    cue: 'Dividing by 12, 14, 15, 16, or 18',
    explanation:
      'Factor the composite divisor into two small mental steps—halve or divide by 3 first, then divide the smaller quotient.',
    targetMs: 4800,
    workedExamples: [
      {
        display: '504 ÷ 14',
        answer: 36,
        steps: [
          'Factor 14 = 2 × 7',
          '504 ÷ 2 = 252',
          '252 ÷ 7 = 36',
        ],
      },
      {
        display: '675 ÷ 15',
        answer: 45,
        steps: [
          'Factor 15 = 3 × 5 (or ×2 ÷30)',
          '675 ÷ 3 = 225 → 225 ÷ 5 = 45',
        ],
      },
    ],
    generate(rng) {
      const pair = pick(rng, [
        [12, 2, 6],
        [14, 2, 7],
        [15, 3, 5],
        [16, 4, 4],
        [18, 2, 9],
      ] as const);
      const [divisor, f1, f2] = pair;
      const q = randInt(rng, 12, 48);
      const dividend = q * divisor;
      const mid = dividend / f1;
      return {
        trickId: 'div-sequential-factors',
        familyId: 'division',
        display: `${dividend} ÷ ${divisor}`,
        operands: [dividend, divisor],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Factor ${divisor} = ${f1} × ${f2}`,
          `First step: ${dividend} ÷ ${f1} = ${mid}`,
          `Finish: ${mid} ÷ ${f2}`,
        ],
      };
    },
  },
  {
    id: 'div-by-9-and-11-exact',
    familyId: 'division',
    title: 'Exact ÷9 & ÷11 Inversion',
    shortFormula: 'Invert N×11 or anchor N×9 = 10N − N',
    cue: 'Exact 3-digit multiple of 9 or 11',
    explanation:
      'For ÷11, the outer digits of a 3-digit multiple tell you the two-digit quotient directly (adjusting by 1 if the middle carried). For ÷9, anchor to 10× quotient.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '693 ÷ 11',
        answer: 63,
        steps: [
          'Outer digits of 693 are 6 and 3 (and 6 + 3 = 9)',
          'Quotient is 63',
        ],
      },
      {
        display: '576 ÷ 9',
        answer: 64,
        steps: [
          '576 = 540 + 36 = 9×60 + 9×4',
          'Quotient = 60 + 4 = 64',
        ],
      },
    ],
    generate(rng) {
      const divisor = pick(rng, [9, 11] as const);
      const q = randInt(rng, 14, 88);
      const dividend = q * divisor;
      const tensPart = Math.floor(q / 10) * 10;
      const anchor = tensPart * divisor;
      const rem = dividend - anchor;
      return {
        trickId: 'div-by-9-and-11-exact',
        familyId: 'division',
        display: `${dividend} ÷ ${divisor}`,
        operands: [dividend, divisor],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Anchor ${tensPart} × ${divisor} = ${anchor}`,
          `Remainder ${dividend} − ${anchor} = ${rem}, and ${rem} ÷ ${divisor} = ${q - tensPart}`,
        ],
      };
    },
  },
];
