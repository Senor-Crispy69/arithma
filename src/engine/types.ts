export type Operation = 'add' | 'sub' | 'mul' | 'div';

export type SprintDurationSeconds = 30 | 60 | 120;

export type RangePresetId = 'standard' | 'gentle' | 'heavy' | 'custom';

export interface OperandRangePair {
  minA: number;
  maxA: number;
  minB: number;
  maxB: number;
}

export interface SprintConfig {
  durationSeconds: SprintDurationSeconds;
  operations: Operation[];
  addRange: OperandRangePair;
  mulRange: OperandRangePair;
  presetId: RangePresetId;
}

export interface ArithmeticProblem {
  op: Operation;
  left: number;
  right: number;
  operatorSymbol: '+' | '−' | '×' | '÷';
  display: string;
  answer: number;
}

export interface SolvedAttempt {
  op: Operation;
  elapsedMs: number;
}

export interface OperationLatencyStat {
  solved: number;
  totalMs: number;
  avgMs: number | null;
}

export interface SprintSummary {
  solvedCount: number;
  durationMs: number;
  ppm: number;
  avgTimeMs: number;
  fastestMs: number | null;
  perOpStats: Record<Operation, OperationLatencyStat>;
  slowestOp: Operation | null;
}

export interface PersonalBestRecord {
  fingerprint: string;
  configLabel: string;
  durationSeconds: SprintDurationSeconds;
  solvedCount: number;
  ppm: number;
  avgTimeMs: number;
  achievedAt: string;
}

export interface DailyActivityEntry {
  problems: number;
  sessions: number;
}

export type DailyActivityMap = Record<string, DailyActivityEntry>;

export type TrickFamilyId =
  | 'addition'
  | 'subtraction'
  | 'special-multipliers'
  | 'multiplication-patterns'
  | 'squaring'
  | 'division';

export type TrickId =
  | 'add-left-to-right'
  | 'add-round-adjust'
  | 'add-compatible-pairs'
  | 'add-near-doubles'
  | 'add-mirror-reversal'
  | 'add-triple-cluster'
  | 'add-arithmetic-series'
  | 'sub-shopkeeper-count-up'
  | 'sub-from-power-of-ten'
  | 'sub-round-subtrahend'
  | 'sub-constant-difference'
  | 'sub-left-to-right-no-borrow'
  | 'sub-mirror-reversal'
  | 'sub-split-century-bridge'
  | 'mul-by-11'
  | 'mul-by-5'
  | 'mul-by-25'
  | 'mul-by-125'
  | 'mul-by-9'
  | 'mul-by-99'
  | 'mul-by-15'
  | 'mul-double-and-halve'
  | 'mul-difference-of-squares'
  | 'mul-same-tens-ones-sum-10'
  | 'mul-ones-same-tens-sum-10'
  | 'mul-teens-cross'
  | 'mul-above-100'
  | 'mul-below-100'
  | 'sq-ending-in-5'
  | 'sq-ending-in-1'
  | 'sq-ending-in-9'
  | 'sq-50s'
  | 'sq-40s'
  | 'sq-near-100'
  | 'sq-anchor-identity'
  | 'div-by-5'
  | 'div-by-25'
  | 'div-by-4-and-8'
  | 'div-cancel-zeros-factors'
  | 'div-split-dividend'
  | 'div-sequential-factors'
  | 'div-by-9-and-11-exact';

export interface WorkedExample {
  display: string;
  answer: number;
  steps: string[];
}

export interface TrickProblem {
  trickId: TrickId;
  familyId: TrickFamilyId;
  display: string;
  operands: number[];
  operatorSymbol: '+' | '−' | '×' | '÷' | '²';
  answer: number;
  hintSteps: string[];
}

export interface TrickDefinition {
  id: TrickId;
  familyId: TrickFamilyId;
  title: string;
  shortFormula: string;
  cue: string;
  explanation: string;
  targetMs: number;
  workedExamples: readonly [WorkedExample, WorkedExample];
  generate: (rng: () => number) => TrickProblem;
}

export interface TrickFamilyMeta {
  id: TrickFamilyId;
  title: string;
  description: string;
  operationSymbol: '+' | '−' | '×' | '÷' | 'x²';
}

export interface TrickMasteryRecord {
  trickId: TrickId;
  totalAttempts: number;
  cleanAttempts: number;
  ewma: number | null;
  bestMs: number | null;
  meanCleanMs: number | null;
  lastSeenAt: string | null;
}

export type PracticeScope =
  | { kind: 'all' }
  | { kind: 'family'; familyId: TrickFamilyId }
  | { kind: 'trick'; trickId: TrickId };

export interface PracticeSetup {
  scope: PracticeScope;
  timed: boolean;
  durationSeconds: SprintDurationSeconds;
}

export interface SessionRecord {
  id: string;
  mode: 'sprint' | 'practice';
  startedAt: string;
  durationMs: number;
  configLabel: string;
  fingerprint?: string;
  scope?: PracticeScope;
  solvedCount: number;
  avgMs: number;
  perOpAvgMs?: Partial<Record<Operation, number>>;
  slowestOp?: Operation | null;
  hintsUsed?: number;
  reveals?: number;
  isPB: boolean;
}
