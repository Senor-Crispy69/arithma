export type Operation = 'add' | 'sub' | 'mul' | 'div';

export type SprintDurationSeconds = 30 | 60 | 120 | 180 | 300;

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
  | 'div-by-9-and-11-exact'
  | 'div-by-125'
  | 'div-by-15'
  | 'div-by-50'
  | 'div-by-75'
  | 'div-scale-by-2'
  | 'div-halve-both'
  | 'div-by-37-repdigit';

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
  latexFormula?: string;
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

export type ContestDifficulty = 'early' | 'mid' | 'late';
export type ContestDifficultyFilter = ContestDifficulty | 'mixed';

export type FactoringTopicId =
  | 'fac-monic-quadratic'
  | 'fac-nonmonic-quadratic'
  | 'fac-diff-squares-quartic'
  | 'fac-sum-diff-cubes'
  | 'fac-grouping'
  | 'fac-sfft'
  | 'fac-sophie-germain';

export type FactoringDurationSeconds = 60 | 120 | 180 | 300;

export type FactoringScope =
  | { kind: 'all' }
  | { kind: 'topic'; topicId: FactoringTopicId };

export interface FactoringSetup {
  scope: FactoringScope;
  difficulty: ContestDifficultyFilter;
  timed: boolean;
  durationSeconds: FactoringDurationSeconds;
}

export interface FactorExpectation {
  kind: 'polynomial' | 'integer-product';
  expandedTarget: string;
  expectedFactorDegrees: readonly number[];
  expectedIntegerContent: number;
  minIntegerFactors?: number;
}

export interface FactoringTopicMeta {
  id: FactoringTopicId;
  title: string;
  shortIdentity: string;
  cue: string;
  symbol: string;
  targetMs: number;
}

export interface FactoringProblem {
  id: string;
  topicId: FactoringTopicId;
  topicTitle: string;
  difficulty: ContestDifficulty;
  tierBadge: 'Early' | 'Mid' | 'Late';
  promptDisplay: string;
  canonicalFactored: string;
  expectation: FactorExpectation;
  hintSteps: readonly string[];
  workedSteps: readonly string[];
}

export type AmcTopicId =
  | 'amc-rates-work'
  | 'amc-mixtures-percents'
  | 'amc-counting-prob'
  | 'amc-number-theory'
  | 'amc-sequences-series'
  | 'amc-geometry-word';

export type AmcDurationSeconds = 120 | 300 | 600;

export type AmcScope =
  | { kind: 'all' }
  | { kind: 'topic'; topicId: AmcTopicId };

export interface AmcSetup {
  scope: AmcScope;
  difficulty: ContestDifficultyFilter;
  timed: boolean;
  durationSeconds: AmcDurationSeconds;
}

export interface AmcTopicMeta {
  id: AmcTopicId;
  title: string;
  shortCue: string;
  description: string;
  symbol: string;
  targetMs: number;
}

export interface AmcProblem {
  id: string;
  topicId: AmcTopicId;
  topicTitle: string;
  difficulty: ContestDifficulty;
  tierBadge: 'Q1–10' | 'Q11–18' | 'Q19–25';
  statement: string;
  questionPrompt: string;
  answer: number;
  hintSteps: readonly string[];
  workedSteps: readonly string[];
}

export interface TopicMasteryRecord<Id extends string = string> {
  topicId: Id;
  totalAttempts: number;
  cleanAttempts: number;
  ewma: number | null;
  bestMs: number | null;
  meanCleanMs: number | null;
  lastSeenAt: string | null;
}

export type CarryRungId =
  | 'carry-clean-10'
  | 'carry-overshoot-2d'
  | 'carry-tens-3d'
  | 'carry-double-chain'
  | 'carry-ripple-nine';

export type CarryScaffoldMode = 'auto' | 'split' | 'ghost' | 'raw';
export type CarryActiveStage = 'split' | 'ghost' | 'raw';
export type CarrySplitStrategy = 'anchor-bump' | 'look-ahead';
export type CarryDurationSeconds = 60 | 120 | 180 | 300;

export type CarryScope =
  | { kind: 'all' }
  | { kind: 'rung'; rungId: CarryRungId };

export interface CarrySetup {
  scope: CarryScope;
  scaffoldMode: CarryScaffoldMode;
  strategy: CarrySplitStrategy;
  timed: boolean;
  durationSeconds: CarryDurationSeconds;
}

export interface CarryRungMeta {
  id: CarryRungId;
  order: 1 | 2 | 3 | 4 | 5;
  title: string;
  shortRule: string;
  description: string;
  example: string;
  targetMs: number;
}

export interface CarryBeat {
  label: string;
  promptEquation: string;
  answer: number;
}

export interface CarryProblem {
  id: string;
  rungId: CarryRungId;
  rungTitle: string;
  left: number;
  right: number;
  display: string;
  answer: number;
  carryTargets: readonly ('tens' | 'hundreds')[];
  anchorBeats: readonly CarryBeat[];
  lookAheadBeats: readonly CarryBeat[];
  hintSteps: readonly string[];
  workedSteps: readonly string[];
}

export type SessionMode = 'sprint' | 'practice' | 'factoring' | 'amc' | 'carry';

export interface SessionRecord {
  replay?: import('./replay').ReplayEvent[];
  metrics?: import('./telemetry').RunMetrics;
  xp?: number;
  drill?: boolean;
  incomplete?: boolean;
  replayTruncated?: boolean;
  id: string;
  mode: SessionMode;
  startedAt: string;
  durationMs: number;
  configLabel: string;
  fingerprint?: string;
  scope?: PracticeScope;
  contestDifficulty?: ContestDifficultyFilter;
  contestTargetLabel?: string;
  solvedCount: number;
  avgMs: number;
  perOpAvgMs?: Partial<Record<Operation, number>>;
  slowestOp?: Operation | null;
  hintsUsed?: number;
  reveals?: number;
  isPB: boolean;
}
