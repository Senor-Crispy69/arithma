import { pick, randInt } from '../rng';
import type { TrickDefinition } from '../types';

export const SUBTRACTION_TRICKS: readonly TrickDefinition[] = [
  {
    id: 'sub-shopkeeper-count-up',
    familyId: 'subtraction',
    title: "Shopkeeper's Count-Up",
    shortFormula: 'A − B = (100k − B) + (A − 100k)',
    cue: 'Two numbers separated across a single hundred boundary (< 100 apart)',
    explanation:
      'Instead of borrowing across zeros, count up from the smaller number to the next hundred, then add what sits above that hundred.',
    targetMs: 4200,
    workedExamples: [
      {
        display: '314 − 287',
        answer: 27,
        steps: [
          'Count up from 287 to 300: +13',
          'Add 14 above 300: 13 + 14 = 27',
        ],
      },
      {
        display: '528 − 473',
        answer: 55,
        steps: [
          'Count up from 473 to 500: +27',
          'Add 28 above 500: 27 + 28 = 55',
        ],
      },
    ],
    generate(rng) {
      const century = randInt(rng, 2, 9) * 100;
      const upToCentury = randInt(rng, 6, 46);
      const b = century - upToCentury;
      const maxAbove = Math.min(48, 95 - upToCentury);
      const aboveCentury = randInt(rng, 4, maxAbove);
      const a = century + aboveCentury;
      return {
        trickId: 'sub-shopkeeper-count-up',
        familyId: 'subtraction',
        display: `${a} − ${b}`,
        operands: [a, b],
        operatorSymbol: '−',
        answer: a - b,
        hintSteps: [
          `Bridge at ${century}: ${b} + ${upToCentury} = ${century}`,
          `From ${century} to ${a} is +${aboveCentury}`,
          `Sum the two hops: ${upToCentury} + ${aboveCentury}`,
        ],
      };
    },
  },
  {
    id: 'sub-from-power-of-ten',
    familyId: 'subtraction',
    title: 'All-From-9, Last-From-10',
    shortFormula: 'Complement each digit from 9, last non-zero from 10',
    cue: 'Subtracting from 1000 or 10000',
    explanation:
      'Subtract every leading digit from 9 and the final non-zero digit from 10—read the answer left to right with zero borrowing.',
    targetMs: 4000,
    workedExamples: [
      {
        display: '1000 − 643',
        answer: 357,
        steps: [
          'Hundreds: 9 − 6 = 3',
          'Tens: 9 − 4 = 5',
          'Ones (last from 10): 10 − 3 = 7 → 357',
        ],
      },
      {
        display: '10000 − 3728',
        answer: 6272,
        steps: [
          'First three digits from 9: 9−3=6, 9−7=2, 9−2=7',
          'Last digit from 10: 10−8=2 → 6272',
        ],
      },
    ],
    generate(rng) {
      const power = pick(rng, [1000, 10000] as const);
      const digits = power === 1000 ? 3 : 4;
      const minB = power === 1000 ? 112 : 1112;
      let b = randInt(rng, minB, power - 11);
      if (b % 10 === 0) b += randInt(rng, 1, 9);
      const bStr = String(b).padStart(digits, '0');
      const leadDigits = bStr.slice(0, -1).split('').map((d) => 9 - Number(d)).join('');
      const lastDigit = 10 - Number(bStr.slice(-1));
      return {
        trickId: 'sub-from-power-of-ten',
        familyId: 'subtraction',
        display: `${power} − ${b}`,
        operands: [power, b],
        operatorSymbol: '−',
        answer: power - b,
        hintSteps: [
          `Take leading digits ${bStr.slice(0, -1)} from 9 → ${leadDigits}`,
          `Take final digit ${bStr.slice(-1)} from 10 → ${lastDigit}`,
        ],
      };
    },
  },
  {
    id: 'sub-round-subtrahend',
    familyId: 'subtraction',
    title: 'Round Subtrahend & Add Back',
    shortFormula: 'A − (R − d) = (A − R) + d',
    cue: 'The number being subtracted ends in 7, 8, or 9',
    explanation:
      'Subtract the next clean ten or hundred instead, then add back the tiny extra amount you over-subtracted.',
    targetMs: 4000,
    workedExamples: [
      {
        display: '523 − 197',
        answer: 326,
        steps: [
          'Round 197 up by 3 to 200',
          'Subtract 523 − 200 = 323',
          'Add back 3: 323 + 3 = 326',
        ],
      },
      {
        display: '412 − 68',
        answer: 344,
        steps: [
          'Round 68 up by 2 to 70',
          'Subtract 412 − 70 = 342',
          'Add back 2: 342 + 2 = 344',
        ],
      },
    ],
    generate(rng) {
      const overshoot = randInt(rng, 1, 3);
      const rounded = pick(rng, [40, 60, 70, 80, 90, 200, 300, 400] as const);
      const b = rounded - overshoot;
      const a = randInt(rng, rounded + 45, rounded + 480);
      const diff = a - rounded;
      return {
        trickId: 'sub-round-subtrahend',
        familyId: 'subtraction',
        display: `${a} − ${b}`,
        operands: [a, b],
        operatorSymbol: '−',
        answer: a - b,
        hintSteps: [
          `Round ${b} up by ${overshoot} to ${rounded}`,
          `Subtract ${a} − ${rounded} = ${diff}`,
          `Add back the ${overshoot} to ${diff}`,
        ],
      };
    },
  },
  {
    id: 'sub-constant-difference',
    familyId: 'subtraction',
    title: 'Equal-Shift Constant Difference',
    shortFormula: 'A − B = (A + d) − (B + d)',
    cue: 'Subtrahend sits 2–7 below a clean hundred (…93 to …98)',
    explanation:
      'Shift both numbers upward by the exact same small step so the subtrahend becomes an exact multiple of 100.',
    targetMs: 4000,
    workedExamples: [
      {
        display: '632 − 296',
        answer: 336,
        steps: [
          'Add 4 to both numbers → 636 − 300',
          'Subtract cleanly: 636 − 300 = 336',
        ],
      },
      {
        display: '815 − 493',
        answer: 322,
        steps: [
          'Add 7 to both numbers → 822 − 500',
          'Subtract cleanly: 822 − 500 = 322',
        ],
      },
    ],
    generate(rng) {
      const century = randInt(rng, 2, 6) * 100;
      const shift = randInt(rng, 2, 7);
      const b = century - shift;
      const a = randInt(rng, century + 25, century + 450);
      const shiftedA = a + shift;
      return {
        trickId: 'sub-constant-difference',
        familyId: 'subtraction',
        display: `${a} − ${b}`,
        operands: [a, b],
        operatorSymbol: '−',
        answer: a - b,
        hintSteps: [
          `Shift both numbers up by +${shift} so ${b} becomes ${century}`,
          `Compute ${shiftedA} − ${century}`,
        ],
      };
    },
  },
  {
    id: 'sub-left-to-right-no-borrow',
    familyId: 'subtraction',
    title: 'Left-to-Right Decade Chunks',
    shortFormula: 'Subtract hundreds, then tens, then ones',
    cue: 'General 3-digit subtraction',
    explanation:
      'Peel off hundreds, then tens, then ones sequentially from left to right so you track one clean shrinking number.',
    targetMs: 5000,
    workedExamples: [
      {
        display: '842 − 375',
        answer: 467,
        steps: [
          '842 − 300 = 542',
          '542 − 70 = 472',
          '472 − 5 = 467',
        ],
      },
      {
        display: '631 − 254',
        answer: 377,
        steps: [
          '631 − 200 = 431',
          '431 − 50 = 381',
          '381 − 4 = 377',
        ],
      },
    ],
    generate(rng) {
      const bH = randInt(rng, 1, 4);
      const bT = randInt(rng, 2, 8);
      const bU = randInt(rng, 2, 9);
      const b = bH * 100 + bT * 10 + bU;
      const a = randInt(rng, b + 85, 960);
      const afterH = a - bH * 100;
      const afterT = afterH - bT * 10;
      return {
        trickId: 'sub-left-to-right-no-borrow',
        familyId: 'subtraction',
        display: `${a} − ${b}`,
        operands: [a, b],
        operatorSymbol: '−',
        answer: a - b,
        hintSteps: [
          `Subtract hundreds: ${a} − ${bH * 100} = ${afterH}`,
          `Subtract tens: ${afterH} − ${bT * 10} = ${afterT}`,
          `Subtract remaining ${bU} ones from ${afterT}`,
        ],
      };
    },
  },
  {
    id: 'sub-mirror-reversal',
    familyId: 'subtraction',
    title: 'Reversed Two-Digit Difference',
    shortFormula: 'AB − BA = 9 × (A − B)',
    cue: 'Two 2-digit numbers with swapped digits (A > B)',
    explanation:
      'Subtracting a two-digit number’s digit reversal always equals 9 times the difference between its digits.',
    targetMs: 3500,
    workedExamples: [
      {
        display: '83 − 38',
        answer: 45,
        steps: [
          'Digit difference: 8 − 3 = 5',
          'Multiply by 9: 9 × 5 = 45',
        ],
      },
      {
        display: '92 − 29',
        answer: 63,
        steps: [
          'Digit difference: 9 − 2 = 7',
          'Multiply by 9: 9 × 7 = 63',
        ],
      },
    ],
    generate(rng) {
      const d1 = randInt(rng, 3, 9);
      const d2 = randInt(rng, 1, d1 - 1);
      const a = d1 * 10 + d2;
      const b = d2 * 10 + d1;
      const diff = d1 - d2;
      return {
        trickId: 'sub-mirror-reversal',
        familyId: 'subtraction',
        display: `${a} − ${b}`,
        operands: [a, b],
        operatorSymbol: '−',
        answer: a - b,
        hintSteps: [
          `Digits ${d1} and ${d2} are reversed: difference = ${diff}`,
          `Compute 9 × ${diff} (10 × ${diff} − ${diff})`,
        ],
      };
    },
  },
  {
    id: 'sub-split-century-bridge',
    familyId: 'subtraction',
    title: 'Symmetric Century Bridge',
    shortFormula: '(100k + a) − (100k − b) = a + b',
    cue: 'Minuend just above 100k and subtrahend just below the same 100k',
    explanation:
      'Read the distance of the larger number above the shared hundred and add the distance of the smaller number below that hundred.',
    targetMs: 3800,
    workedExamples: [
      {
        display: '423 − 375',
        answer: 48,
        steps: [
          '423 is 23 above 400',
          '375 is 25 below 400',
          'Add distances: 23 + 25 = 48',
        ],
      },
      {
        display: '718 − 664',
        answer: 54,
        steps: [
          '718 is 18 above 700',
          '664 is 36 below 700',
          'Add distances: 18 + 36 = 54',
        ],
      },
    ],
    generate(rng) {
      const century = randInt(rng, 2, 9) * 100;
      const above = randInt(rng, 6, 42);
      const below = randInt(rng, 6, 42);
      const a = century + above;
      const b = century - below;
      return {
        trickId: 'sub-split-century-bridge',
        familyId: 'subtraction',
        display: `${a} − ${b}`,
        operands: [a, b],
        operatorSymbol: '−',
        answer: a - b,
        hintSteps: [
          `Shared bridge is ${century}: ${a} is +${above} above it`,
          `${b} is ${below} below ${century}`,
          `Add ${above} + ${below}`,
        ],
      };
    },
  },
];
