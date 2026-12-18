import { pick, randInt } from '../rng';
import type { TrickDefinition } from '../types';

export const ADDITION_TRICKS: readonly TrickDefinition[] = [
  {
    id: 'add-left-to-right',
    familyId: 'addition',
    title: 'Left-to-Right Place Addition',
    shortFormula: 'Add hundreds, then tens, then ones',
    cue: 'Two 3-digit numbers with carries across place values',
    explanation:
      'Add from largest place value to smallest so you hold one running sum instead of juggling right-to-left carries.',
    targetMs: 5000,
    workedExamples: [
      {
        display: '467 + 285',
        answer: 752,
        steps: [
          'Add hundreds: 467 + 200 = 667',
          'Add tens: 667 + 80 = 747',
          'Add ones: 747 + 5 = 752',
        ],
      },
      {
        display: '348 + 576',
        answer: 924,
        steps: [
          'Add hundreds: 348 + 500 = 848',
          'Add tens: 848 + 70 = 918',
          'Add ones: 918 + 6 = 924',
        ],
      },
    ],
    generate(rng) {
      const a = randInt(rng, 145, 689);
      const bH = randInt(rng, 1, 4);
      const bT = randInt(rng, 3, 9);
      const bU = randInt(rng, 4, 9);
      const b = bH * 100 + bT * 10 + bU;
      const afterH = a + bH * 100;
      const afterT = afterH + bT * 10;
      return {
        trickId: 'add-left-to-right',
        familyId: 'addition',
        display: `${a} + ${b}`,
        operands: [a, b],
        operatorSymbol: '+',
        answer: a + b,
        hintSteps: [
          `Add the hundreds: ${a} + ${bH * 100} = ${afterH}`,
          `Add the tens: ${afterH} + ${bT * 10} = ${afterT}`,
          `Add the remaining ${bU} ones to ${afterT}`,
        ],
      };
    },
  },
  {
    id: 'add-round-adjust',
    familyId: 'addition',
    title: 'Round & Compensate',
    shortFormula: 'A + (100k − d) = (A + 100k) − d',
    cue: 'One addend ends in 8, 9, or 97–99',
    explanation:
      'Round the near-round number up to the next clean ten or hundred, add it cleanly, then subtract the small overshoot.',
    targetMs: 4000,
    workedExamples: [
      {
        display: '346 + 198',
        answer: 544,
        steps: [
          'Round 198 up by 2 to 200',
          'Add 346 + 200 = 546',
          'Subtract the overshoot: 546 − 2 = 544',
        ],
      },
      {
        display: '275 + 69',
        answer: 344,
        steps: [
          'Round 69 up by 1 to 70',
          'Add 275 + 70 = 345',
          'Subtract 1: 345 − 1 = 344',
        ],
      },
    ],
    generate(rng) {
      const a = randInt(rng, 120, 680);
      const useHundred = rng() < 0.55;
      const overshoot = useHundred ? randInt(rng, 1, 3) : randInt(rng, 1, 2);
      const rounded = useHundred ? randInt(rng, 1, 4) * 100 : randInt(rng, 3, 9) * 10;
      const b = rounded - overshoot;
      const jumped = a + rounded;
      return {
        trickId: 'add-round-adjust',
        familyId: 'addition',
        display: `${a} + ${b}`,
        operands: [a, b],
        operatorSymbol: '+',
        answer: a + b,
        hintSteps: [
          `Round ${b} up by ${overshoot} to ${rounded}`,
          `Add ${a} + ${rounded} = ${jumped}`,
          `Subtract the ${overshoot} overshoot from ${jumped}`,
        ],
      };
    },
  },
  {
    id: 'add-compatible-pairs',
    familyId: 'addition',
    title: 'Make-100 Complement Split',
    shortFormula: 'A + B = 100 + (B − (100 − A))',
    cue: 'Two 2-digit numbers summing past 100',
    explanation:
      'Take just enough from the second number to fill the first up to 100, then read off 100 plus the leftover.',
    targetMs: 3800,
    workedExamples: [
      {
        display: '64 + 87',
        answer: 151,
        steps: [
          '64 needs 36 to reach 100',
          'Split 87 = 36 + 51',
          'Combine: 100 + 51 = 151',
        ],
      },
      {
        display: '78 + 45',
        answer: 123,
        steps: [
          '78 needs 22 to reach 100',
          'Split 45 = 22 + 23',
          'Combine: 100 + 23 = 123',
        ],
      },
    ],
    generate(rng) {
      const aTens = randInt(rng, 3, 8);
      const aOnes = randInt(rng, 1, 9);
      const a = aTens * 10 + aOnes;
      const need = 100 - a;
      const minB = need + 11;
      const b = randInt(rng, Math.min(minB, 92), 98);
      const leftover = b - need;
      return {
        trickId: 'add-compatible-pairs',
        familyId: 'addition',
        display: `${a} + ${b}`,
        operands: [a, b],
        operatorSymbol: '+',
        answer: a + b,
        hintSteps: [
          `${a} needs ${need} to reach 100`,
          `Take ${need} from ${b}, leaving ${leftover}`,
          `Add 100 + ${leftover}`,
        ],
      };
    },
  },
  {
    id: 'add-near-doubles',
    familyId: 'addition',
    title: 'Near-Doubles Sandwich',
    shortFormula: 'n + (n + d) = 2n + d',
    cue: 'Two numbers separated by 1 to 4',
    explanation:
      'Double the smaller number (or square-center the midpoint) and add the tiny gap between them.',
    targetMs: 3500,
    workedExamples: [
      {
        display: '76 + 78',
        answer: 154,
        steps: [
          'Midpoint is 77, or double 76 = 152',
          'Add the gap 2: 152 + 2 = 154',
        ],
      },
      {
        display: '145 + 148',
        answer: 293,
        steps: [
          'Double 145 = 290',
          'Add the gap 3: 290 + 3 = 293',
        ],
      },
    ],
    generate(rng) {
      const base = randInt(rng, 24, 185);
      const gap = randInt(rng, 1, 4);
      const swap = rng() < 0.5;
      const a = swap ? base + gap : base;
      const b = swap ? base : base + gap;
      const doubled = base * 2;
      return {
        trickId: 'add-near-doubles',
        familyId: 'addition',
        display: `${a} + ${b}`,
        operands: [a, b],
        operatorSymbol: '+',
        answer: a + b,
        hintSteps: [
          `Notice ${a} and ${b} differ by only ${gap}`,
          `Double ${base}: 2 × ${base} = ${doubled}`,
          `Add the gap ${gap} to ${doubled}`,
        ],
      };
    },
  },
  {
    id: 'add-mirror-reversal',
    familyId: 'addition',
    title: 'Reversed Two-Digit Sum',
    shortFormula: 'AB + BA = 11 × (A + B)',
    cue: 'Two 2-digit numbers with swapped digits (e.g. 47 + 74)',
    explanation:
      'Adding a two-digit number and its digit reversal always equals 11 times the sum of its two digits.',
    targetMs: 3500,
    workedExamples: [
      {
        display: '47 + 74',
        answer: 121,
        steps: [
          'Sum the digits: 4 + 7 = 11',
          'Multiply by 11: 11 × 11 = 121',
        ],
      },
      {
        display: '38 + 83',
        answer: 121,
        steps: [
          'Sum the digits: 3 + 8 = 11',
          'Multiply by 11: 11 × 11 = 121',
        ],
      },
    ],
    generate(rng) {
      const d1 = randInt(rng, 1, 9);
      let d2 = randInt(rng, 1, 9);
      while (d2 === d1) {
        d2 = randInt(rng, 1, 9);
      }
      const a = d1 * 10 + d2;
      const b = d2 * 10 + d1;
      const digitSum = d1 + d2;
      return {
        trickId: 'add-mirror-reversal',
        familyId: 'addition',
        display: `${a} + ${b}`,
        operands: [a, b],
        operatorSymbol: '+',
        answer: a + b,
        hintSteps: [
          `Digits ${d1} and ${d2} are reversed: sum = ${digitSum}`,
          `Apply AB + BA = 11 × ${digitSum}`,
        ],
      };
    },
  },
  {
    id: 'add-triple-cluster',
    familyId: 'addition',
    title: 'Complement-Pair Cluster',
    shortFormula: 'Reorder A + B + C so two sum to 100k',
    cue: 'Three addends where two non-adjacent numbers complete a 100',
    explanation:
      'Scan the three addends for a pair whose units and tens complement to 100, add those first, then tack on the third.',
    targetMs: 4000,
    workedExamples: [
      {
        display: '37 + 84 + 63',
        answer: 184,
        steps: [
          'Pair 37 + 63 = 100',
          'Add the remaining 84: 100 + 84 = 184',
        ],
      },
      {
        display: '142 + 79 + 58',
        answer: 279,
        steps: [
          'Pair 142 + 58 = 200',
          'Add 79: 200 + 79 = 279',
        ],
      },
    ],
    generate(rng) {
      const targetHundred = pick(rng, [100, 200, 300] as const);
      const x = randInt(rng, 18, targetHundred - 18);
      const y = targetHundred - x;
      const z = randInt(rng, 25, 195);
      // Put the complementary pair at outer positions (0 and 2) so scanning pays off
      const middle = z;
      return {
        trickId: 'add-triple-cluster',
        familyId: 'addition',
        display: `${x} + ${middle} + ${y}`,
        operands: [x, middle, y],
        operatorSymbol: '+',
        answer: x + middle + y,
        hintSteps: [
          `Spot the complement pair ${x} + ${y} = ${targetHundred}`,
          `Add the remaining ${middle} to ${targetHundred}`,
        ],
      };
    },
  },
  {
    id: 'add-arithmetic-series',
    familyId: 'addition',
    title: 'Equidistant 5-Term Series',
    shortFormula: 'Sum of 5 evenly spaced terms = 5 × middle',
    cue: 'Five ascending numbers with a constant step',
    explanation:
      'Outer pairs balance around the center term, so the total sum of 5 evenly spaced numbers is simply 5 times the middle term.',
    targetMs: 3800,
    workedExamples: [
      {
        display: '18 + 19 + 20 + 21 + 22',
        answer: 100,
        steps: [
          'Middle term is 20',
          'Multiply 5 × 20 = 100',
        ],
      },
      {
        display: '32 + 35 + 38 + 41 + 44',
        answer: 190,
        steps: [
          'Middle term is 38 (step +3)',
          'Multiply 5 × 38 = 190',
        ],
      },
    ],
    generate(rng) {
      const step = randInt(rng, 1, 5);
      const mid = randInt(rng, 14, 64);
      const terms = [mid - 2 * step, mid - step, mid, mid + step, mid + 2 * step];
      return {
        trickId: 'add-arithmetic-series',
        familyId: 'addition',
        display: terms.join(' + '),
        operands: terms,
        operatorSymbol: '+',
        answer: 5 * mid,
        hintSteps: [
          `Terms step evenly by ${step} around center ${mid}`,
          `Compute 5 × ${mid} (half of 10 × ${mid} = ${mid * 10})`,
        ],
      };
    },
  },
];
