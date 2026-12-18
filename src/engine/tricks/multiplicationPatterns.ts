import { pick, randInt } from '../rng';
import type { TrickDefinition } from '../types';

export const MULTIPLICATION_PATTERN_TRICKS: readonly TrickDefinition[] = [
  {
    id: 'mul-double-and-halve',
    familyId: 'multiplication-patterns',
    title: 'Double & Halve',
    shortFormula: 'A × B = (A ÷ 2) × (2B)',
    cue: 'One even number paired with a multiple of 5 (ending in 5)',
    explanation:
      'Move a factor of 2 from the even number onto the multiple of 5 so the product collapses to a single-digit times ten.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '16 × 35',
        answer: 560,
        steps: [
          'Halve 16 → 8 and double 35 → 70',
          'Multiply 8 × 70 = 560',
        ],
      },
      {
        display: '14 × 45',
        answer: 630,
        steps: [
          'Halve 14 → 7 and double 45 → 90',
          'Multiply 7 × 90 = 630',
        ],
      },
    ],
    generate(rng) {
      const half = randInt(rng, 4, 19);
      const even = half * 2;
      const fiveMult = pick(rng, [15, 25, 35, 45, 55, 65, 75] as const);
      const doubled = fiveMult * 2;
      return {
        trickId: 'mul-double-and-halve',
        familyId: 'multiplication-patterns',
        display: `${even} × ${fiveMult}`,
        operands: [even, fiveMult],
        operatorSymbol: '×',
        answer: even * fiveMult,
        hintSteps: [
          `Halve ${even} to ${half} and double ${fiveMult} to ${doubled}`,
          `Multiply ${half} × ${doubled}`,
        ],
      };
    },
  },
  {
    id: 'mul-difference-of-squares',
    familyId: 'multiplication-patterns',
    title: 'Difference of Squares',
    shortFormula: '(m − d)(m + d) = m² − d²',
    cue: 'Two numbers equally spaced around a clean multiple of 10',
    explanation:
      'Square the clean midpoint between the two factors, then subtract the square of the half-distance.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '37 × 43',
        answer: 1591,
        steps: [
          'Midpoint is 40 (distance d = 3)',
          '40² − 3² = 1600 − 9 = 1591',
        ],
      },
      {
        display: '66 × 74',
        answer: 4884,
        steps: [
          'Midpoint is 70 (distance d = 4)',
          '70² − 4² = 4900 − 16 = 4884',
        ],
      },
    ],
    generate(rng) {
      const mid = randInt(rng, 2, 9) * 10;
      const d = randInt(rng, 1, 7);
      const a = mid - d;
      const b = mid + d;
      const midSq = mid * mid;
      const dSq = d * d;
      return {
        trickId: 'mul-difference-of-squares',
        familyId: 'multiplication-patterns',
        display: `${a} × ${b}`,
        operands: [a, b],
        operatorSymbol: '×',
        answer: a * b,
        hintSteps: [
          `Center is ${mid} with distance ${d}`,
          `Compute ${mid}² = ${midSq} and ${d}² = ${dSq}`,
          `Subtract ${midSq} − ${dSq}`,
        ],
      };
    },
  },
  {
    id: 'mul-same-tens-ones-sum-10',
    familyId: 'multiplication-patterns',
    title: 'Same Tens, Ones Sum to 10',
    shortFormula: 'T(T+1) | (u₁ × u₂)',
    cue: 'Same tens digit and units digits summing to 10 (e.g. 63 × 67)',
    explanation:
      'Multiply the shared tens digit by one more than itself for the front digits, then attach the two-digit product of the units digits.',
    targetMs: 3800,
    workedExamples: [
      {
        display: '63 × 67',
        answer: 4221,
        steps: [
          'Front: 6 × (6 + 1) = 42',
          'Back: 3 × 7 = 21 → 4221',
        ],
      },
      {
        display: '81 × 89',
        answer: 7209,
        steps: [
          'Front: 8 × 9 = 72',
          'Back (pad to 2 digits): 1 × 9 = 09 → 7209',
        ],
      },
    ],
    generate(rng) {
      const t = randInt(rng, 2, 9);
      const u1 = randInt(rng, 1, 9);
      const u2 = 10 - u1;
      const a = t * 10 + u1;
      const b = t * 10 + u2;
      const front = t * (t + 1);
      const back = String(u1 * u2).padStart(2, '0');
      return {
        trickId: 'mul-same-tens-ones-sum-10',
        familyId: 'multiplication-patterns',
        display: `${a} × ${b}`,
        operands: [a, b],
        operatorSymbol: '×',
        answer: a * b,
        hintSteps: [
          `Tens digit is ${t}: compute ${t} × ${t + 1} = ${front}`,
          `Units product (2 digits): ${u1} × ${u2} = ${back}`,
          `Concatenate ${front} and ${back}`,
        ],
      };
    },
  },
  {
    id: 'mul-ones-same-tens-sum-10',
    familyId: 'multiplication-patterns',
    title: 'Tens Sum to 10, Same Ones',
    shortFormula: '(t₁ × t₂ + u) | u²',
    cue: 'Tens digits sum to 10 and units digits match (e.g. 46 × 66)',
    explanation:
      'Multiply the tens digits and add the shared units digit for the front, then attach the two-digit square of the units digit.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '46 × 66',
        answer: 3036,
        steps: [
          'Front: 4 × 6 + 6 = 30',
          'Back: 6² = 36 → 3036',
        ],
      },
      {
        display: '38 × 78',
        answer: 2964,
        steps: [
          'Front: 3 × 7 + 8 = 29',
          'Back: 8² = 64 → 2964',
        ],
      },
    ],
    generate(rng) {
      const t1 = randInt(rng, 1, 9);
      const t2 = 10 - t1;
      const u = randInt(rng, 2, 9);
      const a = t1 * 10 + u;
      const b = t2 * 10 + u;
      const front = t1 * t2 + u;
      const back = String(u * u).padStart(2, '0');
      return {
        trickId: 'mul-ones-same-tens-sum-10',
        familyId: 'multiplication-patterns',
        display: `${a} × ${b}`,
        operands: [a, b],
        operatorSymbol: '×',
        answer: a * b,
        hintSteps: [
          `Front: (${t1} × ${t2}) + ${u} = ${front}`,
          `Back (2 digits): ${u}² = ${back}`,
          `Concatenate ${front} and ${back}`,
        ],
      };
    },
  },
  {
    id: 'mul-teens-cross',
    familyId: 'multiplication-patterns',
    title: 'Teens Cross-Multiply',
    shortFormula: '1a × 1b = 10 × (1a + b) + (a × b)',
    cue: 'Both factors are in the teens (12 to 19)',
    explanation:
      'Add the units digit of one teen onto the entire other teen, shift left by 10, then add the product of both units digits.',
    targetMs: 4000,
    workedExamples: [
      {
        display: '14 × 17',
        answer: 238,
        steps: [
          '(14 + 7) × 10 = 210',
          'Units product: 4 × 7 = 28',
          'Add: 210 + 28 = 238',
        ],
      },
      {
        display: '16 × 18',
        answer: 288,
        steps: [
          '(16 + 8) × 10 = 240',
          '240 + (6 × 8) = 240 + 48 = 288',
        ],
      },
    ],
    generate(rng) {
      const a = randInt(rng, 12, 19);
      const b = randInt(rng, 12, 19);
      const u1 = a - 10;
      const u2 = b - 10;
      const base = (a + u2) * 10;
      const prod = u1 * u2;
      return {
        trickId: 'mul-teens-cross',
        familyId: 'multiplication-patterns',
        display: `${a} × ${b}`,
        operands: [a, b],
        operatorSymbol: '×',
        answer: a * b,
        hintSteps: [
          `Add ${a} + ${u2} = ${a + u2}, then × 10 → ${base}`,
          `Add units product ${u1} × ${u2} = ${prod} to ${base}`,
        ],
      };
    },
  },
  {
    id: 'mul-above-100',
    familyId: 'multiplication-patterns',
    title: 'Just Over 100 Base',
    shortFormula: '(100 + a)(100 + b) = (100 + a + b) | ab',
    cue: 'Both factors between 101 and 115',
    explanation:
      'Add the two surpluses above 100 onto 100 for the front digits, then attach the two-digit product of the surpluses (carrying into the hundreds if ≥ 100).',
    targetMs: 4200,
    workedExamples: [
      {
        display: '104 × 109',
        answer: 11336,
        steps: [
          'Surpluses: +4 and +9 → 100 + 4 + 9 = 113',
          'Product: 4 × 9 = 36 → 11336',
        ],
      },
      {
        display: '112 × 108',
        answer: 12096,
        steps: [
          'Surpluses: +12 and +8 → 120',
          'Product: 12 × 8 = 96 → 12096',
        ],
      },
    ],
    generate(rng) {
      const da = randInt(rng, 2, 14);
      const db = randInt(rng, 2, 14);
      const a = 100 + da;
      const b = 100 + db;
      const front = 100 + da + db;
      const prod = da * db;
      return {
        trickId: 'mul-above-100',
        familyId: 'multiplication-patterns',
        display: `${a} × ${b}`,
        operands: [a, b],
        operatorSymbol: '×',
        answer: a * b,
        hintSteps: [
          `Surpluses +${da} and +${db}: ${front} × 100 = ${front * 100}`,
          `Add surplus product ${da} × ${db} = ${prod}`,
        ],
      };
    },
  },
  {
    id: 'mul-below-100',
    familyId: 'multiplication-patterns',
    title: 'Just Under 100 Base',
    shortFormula: '(100 − a)(100 − b) = (100 − a − b) | ab',
    cue: 'Both factors between 88 and 99',
    explanation:
      'Subtract both deficits below 100 from 100 for the front digits, then attach the two-digit product of the deficits.',
    targetMs: 4400,
    workedExamples: [
      {
        display: '96 × 93',
        answer: 8928,
        steps: [
          'Deficits below 100: 4 and 7',
          'Front: 100 − 4 − 7 = 89',
          'Back: 4 × 7 = 28 → 8928',
        ],
      },
      {
        display: '92 × 94',
        answer: 8648,
        steps: [
          'Deficits: 8 and 6 → 100 − 14 = 86',
          'Back: 8 × 6 = 48 → 8648',
        ],
      },
    ],
    generate(rng) {
      const da = randInt(rng, 2, 11);
      const db = randInt(rng, 2, 11);
      const a = 100 - da;
      const b = 100 - db;
      const front = 100 - da - db;
      const prod = da * db;
      return {
        trickId: 'mul-below-100',
        familyId: 'multiplication-patterns',
        display: `${a} × ${b}`,
        operands: [a, b],
        operatorSymbol: '×',
        answer: a * b,
        hintSteps: [
          `Deficits below 100 are ${da} and ${db}: front = ${front} (${front * 100})`,
          `Add deficit product ${da} × ${db} = ${prod}`,
        ],
      };
    },
  },
];
