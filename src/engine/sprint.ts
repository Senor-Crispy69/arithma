import { pick, randInt, type Rng } from './rng';
import type {
  ArithmeticProblem,
  OperandRangePair,
  Operation,
  RangePresetId,
  SprintConfig,
} from './types';

export const SPRINT_PRESETS: Record<
  Exclude<RangePresetId, 'custom'>,
  { addRange: OperandRangePair; mulRange: OperandRangePair }
> = {
  standard: {
    addRange: { minA: 2, maxA: 100, minB: 2, maxB: 100 },
    mulRange: { minA: 2, maxA: 12, minB: 2, maxB: 100 },
  },
  gentle: {
    addRange: { minA: 2, maxA: 25, minB: 2, maxB: 25 },
    mulRange: { minA: 2, maxA: 10, minB: 2, maxB: 12 },
  },
  heavy: {
    addRange: { minA: 11, maxA: 500, minB: 11, maxB: 500 },
    mulRange: { minA: 3, maxA: 25, minB: 11, maxB: 200 },
  },
};

export const DEFAULT_SPRINT_CONFIG: SprintConfig = {
  durationSeconds: 120,
  operations: ['add', 'sub', 'mul', 'div'],
  ...SPRINT_PRESETS.standard,
  presetId: 'standard',
};

function rangesEqual(a: OperandRangePair, b: OperandRangePair): boolean {
  return (
    a.minA === b.minA &&
    a.maxA === b.maxA &&
    a.minB === b.minB &&
    a.maxB === b.maxB
  );
}

export function detectPresetId(
  addRange: OperandRangePair,
  mulRange: OperandRangePair,
): RangePresetId {
  for (const presetId of ['standard', 'gentle', 'heavy'] as const) {
    const preset = SPRINT_PRESETS[presetId];
    if (
      rangesEqual(addRange, preset.addRange) &&
      rangesEqual(mulRange, preset.mulRange)
    ) {
      return presetId;
    }
  }
  return 'custom';
}

function isRangeValid(pair: OperandRangePair): boolean {
  const values = [pair.minA, pair.maxA, pair.minB, pair.maxB];
  if (values.some((v) => !Number.isInteger(v) || v < 1 || v > 9999)) {
    return false;
  }
  return pair.minA <= pair.maxA && pair.minB <= pair.maxB;
}

export function validateSprintConfig(config: SprintConfig): {
  valid: boolean;
  error?: string;
} {
  if (config.operations.length === 0) {
    return { valid: false, error: 'Enable at least one arithmetic operation.' };
  }
  if (!isRangeValid(config.addRange)) {
    return {
      valid: false,
      error: 'Addition/Subtraction bounds must satisfy 1 ≤ min ≤ max ≤ 9999.',
    };
  }
  if (!isRangeValid(config.mulRange)) {
    return {
      valid: false,
      error: 'Multiplication/Division bounds must satisfy 1 ≤ min ≤ max ≤ 9999.',
    };
  }
  return { valid: true };
}

export function computeSprintCardinality(config: SprintConfig): number {
  let total = 0;
  for (const op of config.operations) {
    const range = op === 'add' || op === 'sub' ? config.addRange : config.mulRange;
    const countA = Math.max(0, range.maxA - range.minA + 1);
    const countB = Math.max(0, range.maxB - range.minB + 1);
    total += countA * countB;
  }
  return total;
}

function buildProblem(op: Operation, a: number, b: number): ArithmeticProblem {
  switch (op) {
    case 'add':
      return {
        op: 'add',
        left: a,
        right: b,
        operatorSymbol: '+',
        display: `${a} + ${b}`,
        answer: a + b,
      };
    case 'sub': {
      const left = a + b;
      return {
        op: 'sub',
        left,
        right: a,
        operatorSymbol: '−',
        display: `${left} − ${a}`,
        answer: b,
      };
    }
    case 'mul':
      return {
        op: 'mul',
        left: a,
        right: b,
        operatorSymbol: '×',
        display: `${a} × ${b}`,
        answer: a * b,
      };
    case 'div': {
      const divisor = Math.max(1, a);
      const left = divisor * b;
      return {
        op: 'div',
        left,
        right: divisor,
        operatorSymbol: '÷',
        display: `${left} ÷ ${divisor}`,
        answer: b,
      };
    }
  }
}

function drawOnce(config: SprintConfig, rng: Rng): ArithmeticProblem {
  const op = pick(rng, config.operations);
  const range = op === 'add' || op === 'sub' ? config.addRange : config.mulRange;
  const a = randInt(rng, range.minA, range.maxA);
  const b = randInt(rng, range.minB, range.maxB);
  return buildProblem(op, a, b);
}

function isSameProblem(
  next: ArithmeticProblem,
  prev: ArithmeticProblem | null | undefined,
): boolean {
  return (
    Boolean(prev) &&
    next.op === prev!.op &&
    next.left === prev!.left &&
    next.right === prev!.right
  );
}

export function generateSprintProblem(
  config: SprintConfig,
  rng: Rng,
  previous?: ArithmeticProblem | null,
): ArithmeticProblem {
  const validation = validateSprintConfig(config);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid sprint configuration');
  }
  const cardinality = computeSprintCardinality(config);
  let candidate = drawOnce(config, rng);
  if (!previous || cardinality <= 1) {
    return candidate;
  }
  for (let i = 0; i < 50 && isSameProblem(candidate, previous); i++) {
    candidate = drawOnce(config, rng);
  }
  if (!isSameProblem(candidate, previous)) {
    return candidate;
  }
  // Deterministic fallback stepping across operations/bounds
  for (const op of config.operations) {
    const range = op === 'add' || op === 'sub' ? config.addRange : config.mulRange;
    for (const a of [range.minA, range.maxA]) {
      for (const b of [range.minB, range.maxB]) {
        const fallback = buildProblem(op, a, b);
        if (!isSameProblem(fallback, previous)) {
          return fallback;
        }
      }
    }
  }
  return candidate;
}

export function evaluateAnswerBuffer(
  rawInput: string,
  expectedAnswer: number,
): { buffer: string; matched: boolean } {
  const digitsOnly = rawInput.replace(/\D+/g, '');
  const maxLen = Math.max(6, String(expectedAnswer).length + 2);
  const buffer = digitsOnly.slice(0, maxLen);
  if (expectedAnswer === 0) {
    return { buffer, matched: buffer === '0' };
  }
  const matched =
    buffer.length > 0 &&
    !buffer.startsWith('0') &&
    Number.parseInt(buffer, 10) === expectedAnswer;
  return { buffer, matched };
}
