import { randInt, type Rng } from '../rng';
import type {
  CarryBeat,
  CarryProblem,
  CarryRungId,
  CarryRungMeta,
} from '../types';

export const ALL_CARRY_RUNG_IDS: readonly CarryRungId[] = [
  'carry-clean-10',
  'carry-overshoot-2d',
  'carry-tens-3d',
  'carry-double-chain',
  'carry-ripple-nine',
];

export function isCarryRungId(value: unknown): value is CarryRungId {
  return (
    typeof value === 'string' &&
    (ALL_CARRY_RUNG_IDS as readonly string[]).includes(value)
  );
}

export const CARRY_RUNGS: readonly CarryRungMeta[] = [
  {
    id: 'carry-clean-10',
    order: 1,
    title: 'Clean-10 Carries',
    shortRule: 'Ones sum to 10 → bump tens +1, end in 0',
    description: 'Two 2-digit numbers whose ones digits sum to 10 (e.g. 37 + 83 = 120).',
    example: '37 + 83 = 120',
    targetMs: 3_200,
  },
  {
    id: 'carry-overshoot-2d',
    order: 2,
    title: '2-Digit Overshoots',
    shortRule: 'Ones sum 11–18 → bump tens +1, keep ones remainder',
    description: 'Two 2-digit numbers whose ones cross past 10 with a non-zero remainder.',
    example: '37 + 86 = 123',
    targetMs: 3_800,
  },
  {
    id: 'carry-tens-3d',
    order: 3,
    title: 'Tens-to-Hundreds Carry',
    shortRule: 'Tens cross 100 while ones stay clean',
    description: '3-digit addition where only the tens column spills into the hundreds.',
    example: '174 + 283 = 457',
    targetMs: 4_500,
  },
  {
    id: 'carry-double-chain',
    order: 4,
    title: 'Double Carries',
    shortRule: 'Ones spill into tens AND tens spill into hundreds',
    description: 'Consecutive carries across both the ones and tens columns.',
    example: '267 + 185 = 452',
    targetMs: 5_200,
  },
  {
    id: 'carry-ripple-nine',
    order: 5,
    title: '9-Ripple Carries',
    shortRule: 'Tens sum to 9, so +1 carry tips 9 → 10 into hundreds',
    description: 'Ones carry +1 into a 9-sum tens column, triggering a chain carry.',
    example: '147 + 256 = 403',
    targetMs: 5_000,
  },
];

export const CARRY_RUNGS_BY_ID: Record<CarryRungId, CarryRungMeta> =
  Object.fromEntries(CARRY_RUNGS.map((r) => [r.id, r])) as Record<
    CarryRungId,
    CarryRungMeta
  >;

/**
 * Splits `right` into non-zero place-value chunks from largest place to smallest
 * (e.g. 83 -> [80, 3]; 285 -> [200, 80, 5]), producing single-place-jump beats.
 */
function buildAnchorBeats(left: number, right: number): CarryBeat[] {
  const chunks: { value: number; placeLabel: string }[] = [];
  const h = Math.floor(right / 100) * 100;
  const t = (Math.floor(right / 10) % 10) * 10;
  const u = right % 10;

  if (h > 0) chunks.push({ value: h, placeLabel: 'Easy hundreds jump' });
  if (t > 0) chunks.push({ value: t, placeLabel: 'Easy tens jump' });
  if (u > 0) chunks.push({ value: u, placeLabel: 'Add ones across ten' });

  const beats: CarryBeat[] = [];
  let running = left;
  for (const chunk of chunks) {
    const next = running + chunk.value;
    beats.push({
      label: chunk.placeLabel,
      promptEquation: `${running} + ${chunk.value}`,
      answer: next,
    });
    running = next;
  }
  return beats;
}

function buildLookAheadBeats(
  left: number,
  right: number,
  carryTargets: readonly ('tens' | 'hundreds')[],
): CarryBeat[] {
  const sum = left + right;
  const onlyHundredsCarry =
    carryTargets.length === 1 && carryTargets[0] === 'hundreds';

  if (onlyHundredsCarry) {
    const h1 = Math.floor(left / 100);
    const h2 = Math.floor(right / 100);
    const bumpedHundreds = Math.floor(sum / 100);
    const tail = String(sum % 100).padStart(2, '0');
    return [
      {
        label: 'Tens spill ≥ 10 → bump hundreds +1',
        promptEquation: `${h1} + ${h2} + 1`,
        answer: bumpedHundreds,
      },
      {
        label: `Snap on remaining ${tail}`,
        promptEquation: `${bumpedHundreds} | ${tail}`,
        answer: sum,
      },
    ];
  }

  // Ones carry (with or without tens carry): bump the leading tens/hundreds prefix by +1
  const prefixLeft = Math.floor(left / 10);
  const prefixRight = Math.floor(right / 10);
  const bumpedPrefix = Math.floor(sum / 10);
  const onesRem = sum % 10;
  return [
    {
      label: 'Ones spill ≥ 10 → bump front +1',
      promptEquation: `${prefixLeft} + ${prefixRight} + 1`,
      answer: bumpedPrefix,
    },
    {
      label: `Snap on ones digit (${onesRem})`,
      promptEquation: `${bumpedPrefix} | ${onesRem}`,
      answer: sum,
    },
  ];
}

function detectCarryTargets(
  left: number,
  right: number,
): readonly ('tens' | 'hundreds')[] {
  const u1 = left % 10;
  const u2 = right % 10;
  const t1 = Math.floor(left / 10) % 10;
  const t2 = Math.floor(right / 10) % 10;

  const carryIntoTens = u1 + u2 >= 10 ? 1 : 0;
  const carryIntoHundreds = t1 + t2 + carryIntoTens >= 10 ? 1 : 0;

  const out: ('tens' | 'hundreds')[] = [];
  if (carryIntoTens === 1) out.push('tens');
  if (carryIntoHundreds === 1) out.push('hundreds');
  return out;
}

function assembleCarryProblem(
  id: string,
  rungId: CarryRungId,
  left: number,
  right: number,
): CarryProblem {
  const meta = CARRY_RUNGS_BY_ID[rungId];
  const answer = left + right;
  const display = `${left} + ${right}`;
  const carryTargets = detectCarryTargets(left, right);
  const anchorBeats = buildAnchorBeats(left, right);
  const lookAheadBeats = buildLookAheadBeats(left, right, carryTargets);

  const onlyHundredsCarry =
    carryTargets.length === 1 && carryTargets[0] === 'hundreds';
  const tail = onlyHundredsCarry
    ? String(answer % 100).padStart(2, '0')
    : String(answer % 10);

  const hintSteps = [
    ...anchorBeats.map((b, idx) =>
      idx < anchorBeats.length - 1
        ? `${b.label}: ${b.promptEquation} = ${b.answer}`
        : `${b.label}: compute ${b.promptEquation}`,
    ),
    `Or Look-Ahead: bump front (${lookAheadBeats[0]!.promptEquation} = ${lookAheadBeats[0]!.answer}), then append ${tail}.`,
  ];

  const workedSteps = [
    ...anchorBeats.map((b) => `${b.promptEquation} = ${b.answer}`),
    `Look-Ahead check: ${lookAheadBeats[0]!.promptEquation} = ${lookAheadBeats[0]!.answer} → ${answer}`,
  ];

  return {
    id,
    rungId,
    rungTitle: meta.title,
    left,
    right,
    display,
    answer,
    carryTargets,
    anchorBeats,
    lookAheadBeats,
    hintSteps,
    workedSteps,
  };
}

export function generateRungCarryProblem(
  rungId: CarryRungId,
  rng: Rng,
): CarryProblem {
  switch (rungId) {
    case 'carry-clean-10': {
      const t1 = randInt(rng, 2, 9);
      const t2 = randInt(rng, 2, 9);
      const u1 = randInt(rng, 1, 9);
      const u2 = 10 - u1;
      const left = t1 * 10 + u1;
      const right = t2 * 10 + u2;
      return assembleCarryProblem(`c10-${left}-${right}`, rungId, left, right);
    }

    case 'carry-overshoot-2d': {
      const t1 = randInt(rng, 2, 9);
      const t2 = randInt(rng, 2, 9);
      const u1 = randInt(rng, 3, 9);
      const minU2 = Math.max(2, 11 - u1);
      const u2 = randInt(rng, minU2, 9);
      const left = t1 * 10 + u1;
      const right = t2 * 10 + u2;
      return assembleCarryProblem(`cov-${left}-${right}`, rungId, left, right);
    }

    case 'carry-tens-3d': {
      const h1 = randInt(rng, 1, 5);
      const h2 = randInt(rng, 1, 3);
      const t1 = randInt(rng, 3, 9);
      const minT2 = Math.max(2, 10 - t1);
      const t2 = randInt(rng, minT2, 9);
      const u1 = randInt(rng, 1, 7);
      const u2 = randInt(rng, 1, 9 - u1);
      const left = h1 * 100 + t1 * 10 + u1;
      const right = h2 * 100 + t2 * 10 + u2;
      return assembleCarryProblem(`ct3-${left}-${right}`, rungId, left, right);
    }

    case 'carry-double-chain': {
      const h1 = randInt(rng, 1, 4);
      const useThreeDigitRight = rng() < 0.65;
      const h2 = useThreeDigitRight ? randInt(rng, 1, 3) : 0;
      const t1 = randInt(rng, 3, 9);
      const minT2 = Math.max(2, 10 - t1);
      const t2 = randInt(rng, minT2, 9);
      const u1 = randInt(rng, 2, 9);
      const minU2 = Math.max(2, 10 - u1);
      const u2 = randInt(rng, minU2, 9);
      const left = h1 * 100 + t1 * 10 + u1;
      const right = h2 * 100 + t2 * 10 + u2;
      return assembleCarryProblem(`cdc-${left}-${right}`, rungId, left, right);
    }

    case 'carry-ripple-nine': {
      const h1 = randInt(rng, 1, 5);
      const useThreeDigitRight = rng() < 0.6;
      const h2 = useThreeDigitRight ? randInt(rng, 1, 3) : 0;
      // Ensure both t1 and t2 are non-zero (1..8) and sum to 9 so +1 carry ripples 9 -> 10
      const t1 = randInt(rng, 1, 8);
      const t2 = 9 - t1;
      const u1 = randInt(rng, 2, 9);
      const minU2 = Math.max(2, 10 - u1);
      const u2 = randInt(rng, minU2, 9);
      const left = h1 * 100 + t1 * 10 + u1;
      const right = h2 * 100 + t2 * 10 + u2;
      return assembleCarryProblem(`cr9-${left}-${right}`, rungId, left, right);
    }
  }
}

export const MARQUEE_CARRY_SHOWCASE: readonly {
  rungId: CarryRungId;
  display: string;
  breakdown: string;
}[] = [
  { rungId: 'carry-clean-10', display: '37 + 83', breakdown: '37 + 80 = 117 → + 3 = 120' },
  { rungId: 'carry-overshoot-2d', display: '48 + 76', breakdown: '48 + 70 = 118 → + 6 = 124' },
  { rungId: 'carry-clean-10', display: '54 + 66', breakdown: '(5 + 6 + 1) | 0 = 120' },
  { rungId: 'carry-tens-3d', display: '174 + 283', breakdown: '374 + 80 = 454 → + 3 = 457' },
  { rungId: 'carry-double-chain', display: '267 + 185', breakdown: '367 + 80 = 447 → + 5 = 452' },
  { rungId: 'carry-ripple-nine', display: '147 + 256', breakdown: '(14 + 25 + 1) | 3 = 403' },
  { rungId: 'carry-overshoot-2d', display: '69 + 57', breakdown: '69 + 50 = 119 → + 7 = 126' },
  { rungId: 'carry-ripple-nine', display: '238 + 64', breakdown: '238 + 60 = 298 → + 4 = 302' },
];
