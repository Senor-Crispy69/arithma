import { pick, randInt } from '../rng';
import type { TrickDefinition } from '../types';

export const DIVISION_TRICKS: readonly TrickDefinition[] = [
  {
    id: 'div-by-5',
    familyId: 'division',
    title: 'Divide by 5',
    shortFormula: 'N ÷ 5 = (N × 2) ÷ 10',
    latexFormula: '\\frac{N}{5} = \\frac{2N}{10}',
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
    latexFormula: '\\frac{N}{25} = \\frac{4N}{100}',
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
    latexFormula: '\\frac{N}{4} = \\frac{N/2}{2},\\quad \\frac{N}{8} = \\frac{(N/2)/2}{2}',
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
    latexFormula: '\\frac{10a}{10b} = \\frac{a}{b}',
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
    latexFormula: '\\frac{100a \\pm kb}{b} = \\frac{100a}{b} \\pm k',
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
    latexFormula: '\\frac{N}{a \\times b} = \\frac{N / a}{b}',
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
    latexFormula: '9N = 10N - N,\\quad 11\\cdot\\overline{ab} = \\overline{a(a{+}b)b}',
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
  {
    id: 'div-by-125',
    familyId: 'division',
    title: 'Divide by 125',
    shortFormula: 'N ÷ 125 = (N × 8) ÷ 1000',
    latexFormula: '\\frac{N}{125} = \\frac{8N}{1000}',
    cue: 'Dividing a multiple of 125 by 125',
    explanation:
      'Since 125 × 8 = 1000, double the dividend three times (×8) and drop the final three zeros (divide by 1000).',
    targetMs: 4400,
    workedExamples: [
      {
        display: '3750 ÷ 125',
        answer: 30,
        steps: [
          'Double 3750 three times: 7500 → 15000 → 30000',
          'Divide by 1000 (drop 3 zeros) → 30',
        ],
      },
      {
        display: '1625 ÷ 125',
        answer: 13,
        steps: [
          '1625 × 8 = 13000 (double: 3250, 6500, 13000)',
          '13000 ÷ 1000 = 13',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 6, 85);
      const dividend = q * 125;
      const t2 = dividend * 2;
      const t4 = dividend * 4;
      const t8 = dividend * 8;
      return {
        trickId: 'div-by-125',
        familyId: 'division',
        display: `${dividend} ÷ 125`,
        operands: [dividend, 125],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Double ${dividend} three times: ${t2} → ${t4} → ${t8}`,
          `Divide ${t8} by 1000 (drop the last 3 zeros)`,
        ],
      };
    },
  },
  {
    id: 'div-by-15',
    familyId: 'division',
    title: 'Divide by 15 (Double & ÷30)',
    shortFormula: 'N ÷ 15 = (2N) ÷ 30 = (2N ÷ 10) ÷ 3',
    latexFormula: '\\frac{N}{15} = \\frac{2N}{30} = \\frac{2N/10}{3}',
    cue: 'Dividing a multiple of 15 by 15',
    explanation:
      'Double the dividend to turn ÷15 into ÷30, drop the trailing zero (÷10), then divide the smaller result by 3.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '525 ÷ 15',
        answer: 35,
        steps: [
          'Double 525 → 1050, drop 0 → 105',
          'Divide 105 ÷ 3 = 35',
        ],
      },
      {
        display: '1140 ÷ 15',
        answer: 76,
        steps: [
          'Double 1140 → 2280, drop 0 → 228',
          'Divide 228 ÷ 3 = 76',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 12, 95);
      const dividend = q * 15;
      const doubled = dividend * 2;
      const tens = doubled / 10;
      return {
        trickId: 'div-by-15',
        familyId: 'division',
        display: `${dividend} ÷ 15`,
        operands: [dividend, 15],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Double ${dividend}: 2 × ${dividend} = ${doubled}`,
          `Drop the trailing zero → ${tens}`,
          `Divide ${tens} ÷ 3`,
        ],
      };
    },
  },
  {
    id: 'div-by-50',
    familyId: 'division',
    title: 'Divide by 50 (Double & ÷100)',
    shortFormula: 'N ÷ 50 = (2N) ÷ 100',
    latexFormula: '\\frac{N}{50} = \\frac{2N}{100}',
    cue: 'Dividing a multiple of 50 by 50',
    explanation:
      'Since 50 = 100 ÷ 2, simply double the dividend and drop the last two zeros (divide by 100).',
    targetMs: 3200,
    workedExamples: [
      {
        display: '1850 ÷ 50',
        answer: 37,
        steps: [
          'Double 1850 → 3700',
          'Divide by 100 (drop 2 zeros) → 37',
        ],
      },
      {
        display: '4300 ÷ 50',
        answer: 86,
        steps: [
          'Double 4300 → 8600',
          'Divide by 100 → 86',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 14, 185);
      const dividend = q * 50;
      const doubled = dividend * 2;
      return {
        trickId: 'div-by-50',
        familyId: 'division',
        display: `${dividend} ÷ 50`,
        operands: [dividend, 50],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Double ${dividend}: 2 × ${dividend} = ${doubled}`,
          `Divide ${doubled} by 100 (drop the last 2 zeros)`,
        ],
      };
    },
  },
  {
    id: 'div-by-75',
    familyId: 'division',
    title: 'Divide by 75 (×4 ÷ 300)',
    shortFormula: 'N ÷ 75 = (4N) ÷ 300 = (4N ÷ 100) ÷ 3',
    latexFormula: '\\frac{N}{75} = \\frac{4N}{300} = \\frac{4N/100}{3}',
    cue: 'Dividing a multiple of 75 by 75',
    explanation:
      'Multiply by 4 (double twice) so ÷75 becomes ÷300, drop two zeros (÷100), then divide cleanly by 3.',
    targetMs: 4400,
    workedExamples: [
      {
        display: '1275 ÷ 75',
        answer: 17,
        steps: [
          '1275 × 4 = 5100 (double: 2550, 5100)',
          'Drop 2 zeros → 51, then 51 ÷ 3 = 17',
        ],
      },
      {
        display: '2100 ÷ 75',
        answer: 28,
        steps: [
          '2100 × 4 = 8400',
          'Drop 2 zeros → 84, then 84 ÷ 3 = 28',
        ],
      },
    ],
    generate(rng) {
      const q = randInt(rng, 8, 64);
      const dividend = q * 75;
      const times2 = dividend * 2;
      const times4 = dividend * 4;
      const hundreds = times4 / 100;
      return {
        trickId: 'div-by-75',
        familyId: 'division',
        display: `${dividend} ÷ 75`,
        operands: [dividend, 75],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Double ${dividend} twice: ${times2} → ${times4}`,
          `Drop the last 2 zeros → ${hundreds}`,
          `Divide ${hundreds} ÷ 3`,
        ],
      };
    },
  },
  {
    id: 'div-scale-by-2',
    familyId: 'division',
    title: 'Double-Both Elimination (÷35 / ÷45 / ÷55)',
    shortFormula: 'N ÷ d = (2N) ÷ (2d)',
    latexFormula: '\\frac{N}{d} = \\frac{2N}{2d}',
    cue: 'Dividing by an awkward divisor ending in 5 (35, 45, or 55)',
    explanation:
      'Double both numbers so 35, 45, or 55 turns into 70, 90, or 110, then drop the trailing zero to divide by a single digit (or 11).',
    targetMs: 4600,
    workedExamples: [
      {
        display: '630 ÷ 35',
        answer: 18,
        steps: [
          'Double both → 1260 ÷ 70',
          'Cancel zeros → 126 ÷ 7 = 18',
        ],
      },
      {
        display: '855 ÷ 45',
        answer: 19,
        steps: [
          'Double both → 1710 ÷ 90',
          'Cancel zeros → 171 ÷ 9 = 19',
        ],
      },
    ],
    generate(rng) {
      const divisor = pick(rng, [35, 45, 55] as const);
      const q = randInt(rng, 6, 34);
      const dividend = q * divisor;
      const n2 = dividend * 2;
      const d2 = divisor * 2;
      const redN = n2 / 10;
      const redD = d2 / 10;
      return {
        trickId: 'div-scale-by-2',
        familyId: 'division',
        display: `${dividend} ÷ ${divisor}`,
        operands: [dividend, divisor],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Double both numbers: ${n2} ÷ ${d2}`,
          `Cancel the trailing zero → ${redN} ÷ ${redD}`,
          `Compute ${redN} ÷ ${redD}`,
        ],
      };
    },
  },
  {
    id: 'div-halve-both',
    familyId: 'division',
    title: 'Common-Factor Halving (Even ÷ Even)',
    shortFormula: '(2a) ÷ (2b) = a ÷ b',
    latexFormula: '\\frac{2a}{2b} = \\frac{a}{b}',
    cue: 'Both dividend and two-digit divisor are even',
    explanation:
      'Keep halving both numbers together until the divisor shrinks to a familiar single digit or 11/13.',
    targetMs: 4500,
    workedExamples: [
      {
        display: '468 ÷ 26',
        answer: 18,
        steps: [
          'Halve both → 234 ÷ 13',
          '234 = 130 + 104 = 13×10 + 13×8 = 18',
        ],
      },
      {
        display: '616 ÷ 28',
        answer: 22,
        steps: [
          'Halve both twice → 308 ÷ 14 → 154 ÷ 7',
          '154 ÷ 7 = 22',
        ],
      },
    ],
    generate(rng) {
      const baseOdd = pick(rng, [7, 9, 11, 13] as const);
      const factor = pick(rng, [2, 4] as const);
      const divisor = baseOdd * factor;
      const q = randInt(rng, 6, 28);
      const dividend = q * divisor;
      const halfN = dividend / 2;
      const halfD = divisor / 2;
      const reducedN = dividend / factor;
      return {
        trickId: 'div-halve-both',
        familyId: 'division',
        display: `${dividend} ÷ ${divisor}`,
        operands: [dividend, divisor],
        operatorSymbol: '÷',
        answer: q,
        hintSteps:
          factor === 2
            ? [
                `Halve both → ${halfN} ÷ ${halfD}`,
                `Compute ${halfN} ÷ ${halfD}`,
              ]
            : [
                `Halve both → ${halfN} ÷ ${halfD}`,
                `Halve both again → ${reducedN} ÷ ${baseOdd}`,
                `Compute ${reducedN} ÷ ${baseOdd}`,
              ],
      };
    },
  },
  {
    id: 'div-by-37-repdigit',
    familyId: 'division',
    title: 'Repdigit & 111 ÷ 37 Shortcut',
    shortFormula: '111 ÷ 37 = 3;  (111k) ÷ 37 = 3k',
    latexFormula: '\\frac{111}{37} = 3 \\;\\Rightarrow\\; \\frac{111k}{37} = 3k',
    cue: 'Dividing a repdigit (like 444, 777) or clean multiple of 111 by 37',
    explanation:
      'Memorize 3 × 37 = 111. Any repdigit ddd = 111 × d simply divides to 3d (its digit sum!), and any 111k divides directly to 3k.',
    targetMs: 3600,
    workedExamples: [
      {
        display: '777 ÷ 37',
        answer: 21,
        steps: [
          'Notice 777 = 111 × 7',
          'Since 111 ÷ 37 = 3, compute 3 × 7 = 21',
        ],
      },
      {
        display: '1332 ÷ 37',
        answer: 36,
        steps: [
          'Spot 1332 = 111 × 12',
          'Multiply 3 × 12 = 36',
        ],
      },
    ],
    generate(rng) {
      const k = randInt(rng, 2, 18);
      const dividend = 111 * k;
      const q = 3 * k;
      return {
        trickId: 'div-by-37-repdigit',
        familyId: 'division',
        display: `${dividend} ÷ 37`,
        operands: [dividend, 37],
        operatorSymbol: '÷',
        answer: q,
        hintSteps: [
          `Factor out 111: ${dividend} = 111 × ${k}`,
          `Since 111 ÷ 37 = 3, compute 3 × ${k}`,
        ],
      };
    },
  },
];
