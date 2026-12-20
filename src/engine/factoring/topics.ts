import { gcdInt } from '../algebra/polynomial';
import { pick, randInt, type Rng } from '../rng';
import type {
  ContestDifficulty,
  FactoringProblem,
  FactoringTopicId,
  FactoringTopicMeta,
} from '../types';

export const ALL_FACTORING_TOPIC_IDS: readonly FactoringTopicId[] = [
  'fac-monic-quadratic',
  'fac-nonmonic-quadratic',
  'fac-diff-squares-quartic',
  'fac-sum-diff-cubes',
  'fac-grouping',
  'fac-sfft',
  'fac-sophie-germain',
];

export function isFactoringTopicId(value: unknown): value is FactoringTopicId {
  return (
    typeof value === 'string' &&
    (ALL_FACTORING_TOPIC_IDS as readonly string[]).includes(value)
  );
}

export const FACTORING_TOPICS: readonly FactoringTopicMeta[] = [
  {
    id: 'fac-monic-quadratic',
    title: 'Monic Quadratics & GCF',
    shortIdentity: 'x² + (p+q)x + pq = (x+p)(x+q)',
    cue: 'Pull out any scalar/variable GCF first, then split the constant into two factors summing to the middle coefficient.',
    symbol: 'x²',
    targetMs: 9_000,
  },
  {
    id: 'fac-nonmonic-quadratic',
    title: 'AC-Method Quadratics',
    shortIdentity: 'acx² + (ad+bc)x + bd = (ax+b)(cx+d)',
    cue: 'Find two integers with product a·c and sum b, or pair outer/inner factor divisors.',
    symbol: 'ax²',
    targetMs: 14_000,
  },
  {
    id: 'fac-diff-squares-quartic',
    title: 'Difference of Squares & Quartics',
    shortIdentity: 'A² − B² = (A − B)(A + B)',
    cue: 'Spot conjugate squares in polynomials, biquadratics in x², or integers N = m² − k² near round squares.',
    symbol: 'A²−B²',
    targetMs: 13_000,
  },
  {
    id: 'fac-sum-diff-cubes',
    title: 'Sum & Difference of Cubes',
    shortIdentity: 'A³ ± B³ = (A ± B)(A² ∓ AB + B²)',
    cue: 'Identify perfect cube coefficients (1, 8, 27, 64, 125) and apply SOAP signs (Same, Opposite, Always Positive).',
    symbol: 'A³±B³',
    targetMs: 14_000,
  },
  {
    id: 'fac-grouping',
    title: 'Factoring by Grouping',
    shortIdentity: 'ax³ + bx² + cx + d & 3-vs-1 Squares',
    cue: 'Pair terms 2-by-2 when ratios match, or group a 3-term perfect square trinomial against a subtracted square.',
    symbol: '2+2',
    targetMs: 15_000,
  },
  {
    id: 'fac-sfft',
    title: "Simon's Favorite Factoring Trick",
    shortIdentity: 'xy + ax + by + ab = (x + b)(y + a)',
    cue: 'Cross-factor bilinear xy + ax + by + c terms into (px + a)(qy + b).',
    symbol: 'xy',
    targetMs: 15_000,
  },
  {
    id: 'fac-sophie-germain',
    title: 'Sophie Germain & Quartic Identities',
    shortIdentity: 'x⁴ + 4b⁴ = (x² − 2bx + 2b²)(x² + 2bx + 2b²)',
    cue: 'Complete the middle term to create (A² + B²)² − C² and split as a difference of squares.',
    symbol: 'x⁴',
    targetMs: 20_000,
  },
];

export const FACTORING_TOPICS_BY_ID: Record<FactoringTopicId, FactoringTopicMeta> =
  Object.fromEntries(FACTORING_TOPICS.map((t) => [t.id, t])) as Record<
    FactoringTopicId,
    FactoringTopicMeta
  >;

interface TermSpec {
  coeff: number;
  vars: string;
}

function formatPolyDisplay(terms: readonly TermSpec[]): string {
  const nonZero = terms.filter((t) => t.coeff !== 0);
  if (nonZero.length === 0) return '0';

  return nonZero
    .map((t, idx) => {
      const absC = Math.abs(t.coeff);
      const coeffStr = t.vars.length > 0 && absC === 1 ? '' : String(absC);
      const body = `${coeffStr}${t.vars}`;
      if (idx === 0) {
        return t.coeff < 0 ? `−${body}` : body;
      }
      return t.coeff < 0 ? ` − ${body}` : ` + ${body}`;
    })
    .join('');
}

function formatAsciiLinear(
  c1: number,
  v1: string,
  c2: number,
  v2 = '',
): string {
  const head = c1 === 1 && v1 ? v1 : c1 === -1 && v1 ? `-${v1}` : `${c1}${v1}`;
  if (c2 === 0) return head;
  const abs2 = Math.abs(c2);
  const tail = abs2 === 1 && v2 ? v2 : `${abs2}${v2}`;
  return c2 > 0 ? `${head} + ${tail}` : `${head} - ${tail}`;
}

function tierBadgeOf(d: ContestDifficulty): 'Early' | 'Mid' | 'Late' {
  if (d === 'early') return 'Early';
  if (d === 'mid') return 'Mid';
  return 'Late';
}

function randNonZero(rng: Rng, minAbs: number, maxAbs: number): number {
  const mag = randInt(rng, minAbs, maxAbs);
  return rng() < 0.5 ? -mag : mag;
}

function pickCoprime(rng: Rng, a: number, minAbs: number, maxAbs: number): number {
  for (let i = 0; i < 40; i++) {
    const cand = randNonZero(rng, minAbs, maxAbs);
    if (gcdInt(a, cand) === 1) return cand;
  }
  return a === 2 ? 3 : 1;
}

function genMonicQuadratic(rng: Rng, difficulty: ContestDifficulty): FactoringProblem {
  const meta = FACTORING_TOPICS_BY_ID['fac-monic-quadratic'];
  if (difficulty === 'early') {
    const p = randNonZero(rng, 1, 12);
    let q = randNonZero(rng, 1, 12);
    while (p + q === 0) {
      q = randNonZero(rng, 1, 12);
    }
    const b = p + q;
    const c = p * q;
    const promptDisplay = formatPolyDisplay([
      { coeff: 1, vars: 'x²' },
      { coeff: b, vars: 'x' },
      { coeff: c, vars: '' },
    ]);
    const canonical =
      p === q
        ? `(${formatAsciiLinear(1, 'x', p)})^2`
        : `(${formatAsciiLinear(1, 'x', p)})(${formatAsciiLinear(1, 'x', q)})`;
    return {
      id: `monic-e-${p}-${q}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Look for two integers p and q whose product is ${c} and whose sum is ${b}.`,
        `The pair p = ${p} and q = ${q} satisfies (${p})(${q}) = ${c} and ${p} + (${q}) = ${b}.`,
        `Write the factored binomials: ${canonical}.`,
      ],
      workedSteps: [
        `Target trinomial: ${promptDisplay}`,
        `Find factors of ${c} summing to ${b}: ${p} and ${q}`,
        `Factored form: ${canonical}`,
      ],
    };
  }

  if (difficulty === 'mid') {
    const k = pick(rng, [2, 3, 4, 5]);
    const p = randNonZero(rng, 1, 10);
    let q = randNonZero(rng, 1, 10);
    if (p + q === 0) q = q > 0 ? q + 1 : q - 1;
    const b = p + q;
    const c = p * q;
    const promptDisplay = formatPolyDisplay([
      { coeff: k, vars: 'x³' },
      { coeff: k * b, vars: 'x²' },
      { coeff: k * c, vars: 'x' },
    ]);
    const inner = formatPolyDisplay([
      { coeff: 1, vars: 'x²' },
      { coeff: b, vars: 'x' },
      { coeff: c, vars: '' },
    ]);
    const canonical =
      p === q
        ? `${k}x(${formatAsciiLinear(1, 'x', p)})^2`
        : `${k}x(${formatAsciiLinear(1, 'x', p)})(${formatAsciiLinear(1, 'x', q)})`;
    return {
      id: `monic-m-${k}-${p}-${q}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1, 1],
        expectedIntegerContent: k,
      },
      hintSteps: [
        `Extract the monomial GCF ${k}x first: ${k}x(${inner}).`,
        `Now factor ${inner}: find two integers multiplying to ${c} and summing to ${b} (${p} and ${q}).`,
        `Combine all factors: ${canonical}.`,
      ],
      workedSteps: [
        `Pull out GCF ${k}x: ${promptDisplay} = ${k}x(${inner})`,
        `Split ${inner} using roots −(${p}) and −(${q})`,
        `Complete factorization: ${canonical}`,
      ],
    };
  }

  // Late: bivariate homogeneous with optional scalar GCF
  const k = pick(rng, [1, 2, 3]);
  const p = randNonZero(rng, 2, 11);
  let q = randNonZero(rng, 2, 11);
  if (p + q === 0) q = q > 0 ? q + 1 : q - 1;
  const b = p + q;
  const c = p * q;
  const promptDisplay = formatPolyDisplay([
    { coeff: k, vars: 'x²' },
    { coeff: k * b, vars: 'xy' },
    { coeff: k * c, vars: 'y²' },
  ]);
  const prefix = k > 1 ? String(k) : '';
  const canonical =
    p === q
      ? `${prefix}(${formatAsciiLinear(1, 'x', p, 'y')})^2`
      : `${prefix}(${formatAsciiLinear(1, 'x', p, 'y')})(${formatAsciiLinear(1, 'x', q, 'y')})`;
  return {
    id: `monic-l-${k}-${p}-${q}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    promptDisplay,
    canonicalFactored: canonical,
    expectation: {
      kind: 'polynomial',
      expandedTarget: promptDisplay,
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: k,
    },
    hintSteps: [
      k > 1
        ? `Factor out the scalar GCF ${k} first to isolate x² + (${b})xy + (${c})y².`
        : `Treat the expression as a homogeneous quadratic in x/y.`,
      `Find two integers with product ${c} and sum ${b}: ${p} and ${q}.`,
      `Attach y to each constant term: ${canonical}.`,
    ],
    workedSteps: [
      `Homogeneous form in x and y: ${promptDisplay}`,
      `Integer pair (${p}, ${q}) gives sum ${b} and product ${c}`,
      `Complete factorization: ${canonical}`,
    ],
  };
}

function genNonMonicQuadratic(rng: Rng, difficulty: ContestDifficulty): FactoringProblem {
  const meta = FACTORING_TOPICS_BY_ID['fac-nonmonic-quadratic'];
  if (difficulty === 'early') {
    const a = pick(rng, [2, 3, 5]);
    const b = pickCoprime(rng, a, 1, 8);
    const d = randNonZero(rng, 1, 7);
    const A = a;
    const B = a * d + b;
    const C = b * d;
    const promptDisplay = formatPolyDisplay([
      { coeff: A, vars: 'x²' },
      { coeff: B, vars: 'x' },
      { coeff: C, vars: '' },
    ]);
    const canonical = `(${formatAsciiLinear(a, 'x', b)})(${formatAsciiLinear(1, 'x', d)})`;
    return {
      id: `ac-e-${a}-${b}-${d}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Compute AC = (${A})(${C}) = ${A * C}. Find two integers multiplying to ${A * C} and adding to ${B}.`,
        `Split the middle term using ${a * d}x and ${b}x.`,
        `Group into ${canonical}.`,
      ],
      workedSteps: [
        `AC product: ${A} × (${C}) = ${A * C}; split ${B}x = (${a * d})x + (${b})x`,
        `Factor by grouping: ${a}x(${formatAsciiLinear(1, 'x', d)}) + (${b})(${formatAsciiLinear(1, 'x', d)})`,
        `Factored form: ${canonical}`,
      ],
    };
  }

  if (difficulty === 'mid') {
    const a = pick(rng, [2, 3, 4, 5]);
    const c = pick(rng, [2, 3, 4]);
    const b = pickCoprime(rng, a, 1, 7);
    const d = pickCoprime(rng, c, 1, 7);
    const A = a * c;
    const B = a * d + b * c;
    const C = b * d;
    const promptDisplay = formatPolyDisplay([
      { coeff: A, vars: 'x²' },
      { coeff: B, vars: 'x' },
      { coeff: C, vars: '' },
    ]);
    const canonical = `(${formatAsciiLinear(a, 'x', b)})(${formatAsciiLinear(c, 'x', d)})`;
    return {
      id: `ac-m-${a}-${b}-${c}-${d}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `AC = (${A})(${C}) = ${A * C}; look for a pair summing to ${B}.`,
        `The pair is ${a * d} and ${b * c}, since (${a * d}) + (${b * c}) = ${B}.`,
        `Factor by grouping into ${canonical}.`,
      ],
      workedSteps: [
        `Rewrite middle term: ${A}x² + (${a * d})x + (${b * c})x + (${C})`,
        `Group pairs to extract (${formatAsciiLinear(c, 'x', d)})`,
        `Factored form: ${canonical}`,
      ],
    };
  }

  // Late: GCF + bivariate AC quadratic
  const k = pick(rng, [2, 3]);
  const a = pick(rng, [2, 3, 5]);
  const c = pick(rng, [2, 3]);
  const b = pickCoprime(rng, a, 1, 7);
  const d = pickCoprime(rng, c, 1, 7);
  const A = k * a * c;
  const B = k * (a * d + b * c);
  const C = k * b * d;
  const promptDisplay = formatPolyDisplay([
    { coeff: A, vars: 'x²' },
    { coeff: B, vars: 'xy' },
    { coeff: C, vars: 'y²' },
  ]);
  const canonical = `${k}(${formatAsciiLinear(a, 'x', b, 'y')})(${formatAsciiLinear(c, 'x', d, 'y')})`;
  return {
    id: `ac-l-${k}-${a}-${b}-${c}-${d}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    promptDisplay,
    canonicalFactored: canonical,
    expectation: {
      kind: 'polynomial',
      expandedTarget: promptDisplay,
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: k,
    },
    hintSteps: [
      `Pull out the integer GCF ${k} first to leave (${a * c})x² + (${a * d + b * c})xy + (${b * d})y².`,
      `Apply AC-method with AC = ${a * c * b * d}: split middle coefficient into ${a * d} and ${b * c}.`,
      `Factored result: ${canonical}.`,
    ],
    workedSteps: [
      `Extract GCF ${k} from all three coefficients`,
      `Split ${a * d + b * c}xy = (${a * d})xy + (${b * c})xy and group`,
      `Complete factorization: ${canonical}`,
    ],
  };
}

function genDiffSquaresQuartic(rng: Rng, difficulty: ContestDifficulty): FactoringProblem {
  const meta = FACTORING_TOPICS_BY_ID['fac-diff-squares-quartic'];
  if (difficulty === 'early') {
    const a = randInt(rng, 1, 6);
    const b = Math.abs(pickCoprime(rng, a, 2, 12));
    const useY = rng() < 0.5;
    const promptDisplay = formatPolyDisplay([
      { coeff: a * a, vars: 'x²' },
      { coeff: -(b * b), vars: useY ? 'y²' : '' },
    ]);
    const v2 = useY ? 'y' : '';
    const canonical = `(${formatAsciiLinear(a, 'x', -b, v2)})(${formatAsciiLinear(a, 'x', b, v2)})`;
    return {
      id: `dos-e-${a}-${b}-${useY ? 'y' : '1'}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Recognize perfect squares: (${a === 1 ? 'x' : `${a}x`})² − (${b}${v2})².`,
        `Apply A² − B² = (A − B)(A + B): ${canonical}.`,
      ],
      workedSteps: [
        `Identify A = ${a === 1 ? 'x' : `${a}x`} and B = ${b}${v2}`,
        `Difference of squares: ${canonical}`,
      ],
    };
  }

  if (difficulty === 'mid') {
    if (rng() < 0.5) {
      // x^4 - a^4 = (x - a)(x + a)(x^2 + a^2)
      const a = randInt(rng, 1, 5);
      const a4 = a * a * a * a;
      const promptDisplay = `x⁴ − ${a4}`;
      const canonical = `(x - ${a})(x + ${a})(x^2 + ${a * a})`;
      return {
        id: `dos-m-x4-${a}`,
        topicId: meta.id,
        topicTitle: meta.title,
        difficulty,
        tierBadge: tierBadgeOf(difficulty),
        promptDisplay,
        canonicalFactored: canonical,
        expectation: {
          kind: 'polynomial',
          expandedTarget: promptDisplay,
          expectedFactorDegrees: [1, 1, 2],
          expectedIntegerContent: 1,
        },
        hintSteps: [
          `Treat x⁴ − ${a4} as (x²)² − (${a * a})² = (x² − ${a * a})(x² + ${a * a}).`,
          `Don't stop early: x² − ${a * a} splits further into (x − ${a})(x + ${a})!`,
          `Full factorization over Z[x]: ${canonical}.`,
        ],
        workedSteps: [
          `First difference of squares: (x² − ${a * a})(x² + ${a * a})`,
          `Second difference of squares on x² − ${a * a}: (x − ${a})(x + ${a})`,
          `Complete factorization: ${canonical}`,
        ],
      };
    }

    // Biquadratic (x^2 - a^2)(x^2 - b^2) = (x-a)(x+a)(x-b)(x+b)
    const a = randInt(rng, 1, 4);
    const b = randInt(rng, a + 1, 7);
    const midCoeff = -(a * a + b * b);
    const constCoeff = a * a * b * b;
    const promptDisplay = formatPolyDisplay([
      { coeff: 1, vars: 'x⁴' },
      { coeff: midCoeff, vars: 'x²' },
      { coeff: constCoeff, vars: '' },
    ]);
    const canonical = `(x - ${a})(x + ${a})(x - ${b})(x + ${b})`;
    return {
      id: `dos-m-biq-${a}-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1, 1, 1],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Substitute u = x²: factor u² − ${a * a + b * b}u + ${constCoeff} into (u − ${a * a})(u − ${b * b}).`,
        `Replace u = x² to get (x² − ${a * a})(x² − ${b * b}).`,
        `Split both differences of squares completely: ${canonical}.`,
      ],
      workedSteps: [
        `Quadratic in x²: (x² − ${a * a})(x² − ${b * b})`,
        `Split each binomial square difference: ${canonical}`,
      ],
    };
  }

  // Late: Number-theoretic difference of squares (integer product > 1)
  const m = pick(rng, [40, 50, 60, 70, 80, 90, 100, 110, 120, 150, 200]);
  const k = randInt(rng, 1, 13);
  const nVal = m * m - k * k;
  const f1 = m - k;
  const f2 = m + k;
  const canonical = `${f1}*${f2}`;
  return {
    id: `dos-l-int-${m}-${k}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    promptDisplay: String(nVal),
    canonicalFactored: canonical,
    expectation: {
      kind: 'integer-product',
      expandedTarget: String(nVal),
      expectedFactorDegrees: [],
      expectedIntegerContent: nVal,
      minIntegerFactors: 2,
    },
    hintSteps: [
      `Compare ${nVal} to the nearby round square ${m}² = ${m * m}.`,
      `Notice ${m * m} − ${nVal} = ${k * k} = ${k}², so ${nVal} = ${m}² − ${k}².`,
      `Write as a product of non-trivial integers using (${m} − ${k})(${m} + ${k}): ${canonical}.`,
    ],
    workedSteps: [
      `${nVal} = ${m * m} − ${k * k} = ${m}² − ${k}²`,
      `(${m} − ${k}) × (${m} + ${k}) = ${f1} × ${f2}`,
      `Product factorization: ${canonical}`,
    ],
  };
}

function genSumDiffCubes(rng: Rng, difficulty: ContestDifficulty): FactoringProblem {
  const meta = FACTORING_TOPICS_BY_ID['fac-sum-diff-cubes'];
  const isSum = rng() < 0.5;

  if (difficulty === 'early') {
    const b = randInt(rng, 1, 6);
    const b3 = b * b * b;
    const promptDisplay = isSum ? `x³ + ${b3}` : `x³ − ${b3}`;
    const lin = isSum ? `x + ${b}` : `x - ${b}`;
    const quad = isSum
      ? `x^2 - ${b === 1 ? '' : b}x + ${b * b}`
      : `x^2 + ${b === 1 ? '' : b}x + ${b * b}`;
    const canonical = `(${lin})(${quad})`;
    return {
      id: `cube-e-${isSum ? 'p' : 'm'}-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 2],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Recognize ${b3} = ${b}³, so this is x³ ${isSum ? '+' : '−'} ${b}³.`,
        `Use SOAP signs: linear factor (${lin}), quadratic factor (${quad}).`,
        `Factored form: ${canonical}.`,
      ],
      workedSteps: [
        `Identify A = x and B = ${b} in A³ ${isSum ? '+' : '−'} B³`,
        `Apply (A ${isSum ? '+' : '−'} B)(A² ${isSum ? '−' : '+'} AB + B²): ${canonical}`,
      ],
    };
  }

  if (difficulty === 'mid') {
    const a = randInt(rng, 2, 5);
    const b = Math.abs(pickCoprime(rng, a, 1, 5));
    const a3 = a * a * a;
    const b3 = b * b * b;
    const promptDisplay = isSum ? `${a3}x³ + ${b3}y³` : `${a3}x³ − ${b3}y³`;
    const lin = formatAsciiLinear(a, 'x', isSum ? b : -b, 'y');
    const ab = a * b;
    const quad = isSum
      ? `${a * a}x^2 - ${ab}xy + ${b * b}y^2`
      : `${a * a}x^2 + ${ab}xy + ${b * b}y^2`;
    const canonical = `(${lin})(${quad})`;
    return {
      id: `cube-m-${isSum ? 'p' : 'm'}-${a}-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 2],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Take cube roots: ${a3}x³ = (${a}x)³ and ${b3}y³ = (${b}y)³.`,
        `Linear factor: (${lin}); cofactor: (${quad}).`,
        `Complete factorization: ${canonical}.`,
      ],
      workedSteps: [
        `Set A = ${a}x and B = ${b}y`,
        `A³ ${isSum ? '+' : '−'} B³ = (${lin})(${quad})`,
      ],
    };
  }

  // Late: Monomial GCF kx * (a^3 x^3 ± b^3)
  const k = pick(rng, [2, 3, 4]);
  const a = randInt(rng, 1, 3);
  const b = Math.abs(pickCoprime(rng, a, 2, 5));
  const a3 = a * a * a;
  const b3 = b * b * b;
  const promptDisplay = formatPolyDisplay([
    { coeff: k * a3, vars: 'x⁴' },
    { coeff: isSum ? k * b3 : -(k * b3), vars: 'x' },
  ]);
  const lin = formatAsciiLinear(a, 'x', isSum ? b : -b);
  const a2Str = a === 1 ? '' : String(a * a);
  const ab = a * b;
  const quad = isSum
    ? `${a2Str}x^2 - ${ab}x + ${b * b}`
    : `${a2Str}x^2 + ${ab}x + ${b * b}`;
  const canonical = `${k}x(${lin})(${quad})`;
  return {
    id: `cube-l-${isSum ? 'p' : 'm'}-${k}-${a}-${b}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    promptDisplay,
    canonicalFactored: canonical,
    expectation: {
      kind: 'polynomial',
      expandedTarget: promptDisplay,
      expectedFactorDegrees: [1, 1, 2],
      expectedIntegerContent: k,
    },
    hintSteps: [
      `Pull out the monomial GCF ${k}x first to uncover ${a === 1 ? '' : a3}x³ ${isSum ? '+' : '−'} ${b3}.`,
      `Apply cube factoring with A = ${a === 1 ? 'x' : `${a}x`} and B = ${b}.`,
      `Full factorization: ${canonical}.`,
    ],
    workedSteps: [
      `Factor out ${k}x: ${k}x(${a === 1 ? '' : a3}x³ ${isSum ? '+' : '−'} ${b3})`,
      `Expand cubes with SOAP signs: ${canonical}`,
    ],
  };
}

function genGrouping(rng: Rng, difficulty: ContestDifficulty): FactoringProblem {
  const meta = FACTORING_TOPICS_BY_ID['fac-grouping'];
  if (difficulty === 'early') {
    const c = randInt(rng, 1, 9);
    const d = randNonZero(rng, 1, 9);
    const promptDisplay = formatPolyDisplay([
      { coeff: 1, vars: 'x³' },
      { coeff: d, vars: 'x²' },
      { coeff: c, vars: 'x' },
      { coeff: c * d, vars: '' },
    ]);
    const lin = formatAsciiLinear(1, 'x', d);
    const canonical = `(x^2 + ${c})(${lin})`;
    return {
      id: `grp-e-${c}-${d}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 2],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Group the first two terms and last two terms: x²(${lin}) + ${c}(${lin}).`,
        `Factor out the shared binomial (${lin}): ${canonical}.`,
      ],
      workedSteps: [
        `Pair terms: (x³ ${d > 0 ? `+ ${d}` : `− ${Math.abs(d)}`}x²) + (${c}x ${c * d > 0 ? `+ ${c * d}` : `− ${Math.abs(c * d)}`})`,
        `Extract common factor (${lin}): ${canonical}`,
      ],
    };
  }

  if (difficulty === 'mid') {
    const a = randInt(rng, 2, 4);
    const c = Math.abs(pickCoprime(rng, a, 1, 6));
    const b = randInt(rng, 2, 4);
    const d = pickCoprime(rng, b, 1, 7);
    const promptDisplay = formatPolyDisplay([
      { coeff: a * b, vars: 'x³' },
      { coeff: a * d, vars: 'x²' },
      { coeff: b * c, vars: 'x' },
      { coeff: c * d, vars: '' },
    ]);
    const lin = formatAsciiLinear(b, 'x', d);
    const canonical = `(${a}x^2 + ${c})(${lin})`;
    return {
      id: `grp-m-${a}-${b}-${c}-${d}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 2],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Notice the coefficient ratio (${a * b}) : (${a * d}) matches (${b * c}) : (${c * d}).`,
        `Pull ${a}x² from the first pair and ${c} from the second pair to reveal (${lin}).`,
        `Factored form: ${canonical}.`,
      ],
      workedSteps: [
        `${a}x²(${lin}) + ${c}(${lin})`,
        `Combine: ${canonical}`,
      ],
    };
  }

  // Late: 3-vs-1 shifted difference of squares: x^2 + 2ax + a^2 - b^2 y^2
  const a = randNonZero(rng, 2, 9);
  const b = randInt(rng, 1, 5);
  const promptDisplay = formatPolyDisplay([
    { coeff: 1, vars: 'x²' },
    { coeff: 2 * a, vars: 'x' },
    { coeff: a * a, vars: '' },
    { coeff: -(b * b), vars: 'y²' },
  ]);
  const aPart = a > 0 ? `+ ${a}` : `- ${Math.abs(a)}`;
  const bStr = b === 1 ? 'y' : `${b}y`;
  const canonical = `(x - ${bStr} ${aPart})(x + ${bStr} ${aPart})`;
  return {
    id: `grp-l-3v1-${a}-${b}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    promptDisplay,
    canonicalFactored: canonical,
    expectation: {
      kind: 'polynomial',
      expandedTarget: promptDisplay,
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: 1,
    },
    hintSteps: [
      `2-by-2 grouping stalls here—instead group the first three terms into a perfect square: (${formatAsciiLinear(1, 'x', a)})².`,
      `Now apply difference of squares against (${bStr})²: (${formatAsciiLinear(1, 'x', a)})² − (${bStr})².`,
      `Factored form: ${canonical}.`,
    ],
    workedSteps: [
      `Group 3-vs-1: (x² ${2 * a > 0 ? `+ ${2 * a}` : `− ${Math.abs(2 * a)}`}x + ${a * a}) − ${b === 1 ? '' : b * b}y²`,
      `Rewrite as (${formatAsciiLinear(1, 'x', a)})² − (${bStr})²`,
      `Apply A² − B²: ${canonical}`,
    ],
  };
}

function genSfft(rng: Rng, difficulty: ContestDifficulty): FactoringProblem {
  const meta = FACTORING_TOPICS_BY_ID['fac-sfft'];
  if (difficulty === 'early') {
    const a = randNonZero(rng, 1, 12);
    const b = randNonZero(rng, 1, 12);
    // (x + a)(y + b) = xy + bx + ay + ab
    const promptDisplay = formatPolyDisplay([
      { coeff: 1, vars: 'xy' },
      { coeff: b, vars: 'x' },
      { coeff: a, vars: 'y' },
      { coeff: a * b, vars: '' },
    ]);
    const canonical = `(${formatAsciiLinear(1, 'x', a)})(${formatAsciiLinear(1, 'y', b)})`;
    return {
      id: `sfft-e-${a}-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Apply Simon's Favorite Factoring Trick: factor x from the first two terms to get x(${formatAsciiLinear(1, 'y', b)}).`,
        `Notice the remaining terms ${formatPolyDisplay([{ coeff: a, vars: 'y' }, { coeff: a * b, vars: '' }])} equal (${a})(${formatAsciiLinear(1, 'y', b)}).`,
        `Combine into ${canonical}.`,
      ],
      workedSteps: [
        `xy + (${b})x + (${a})y + (${a * b}) = x(${formatAsciiLinear(1, 'y', b)}) + (${a})(${formatAsciiLinear(1, 'y', b)})`,
        `SFFT factorization: ${canonical}`,
      ],
    };
  }

  if (difficulty === 'mid') {
    const p = pick(rng, [2, 3, 4]);
    const q = pick(rng, [1, 2, 3]);
    const a = pickCoprime(rng, p, 1, 8);
    const b = pickCoprime(rng, q, 1, 8);
    const promptDisplay = formatPolyDisplay([
      { coeff: p * q, vars: 'xy' },
      { coeff: p * b, vars: 'x' },
      { coeff: q * a, vars: 'y' },
      { coeff: a * b, vars: '' },
    ]);
    const canonical = `(${formatAsciiLinear(p, 'x', a)})(${formatAsciiLinear(q, 'y', b)})`;
    return {
      id: `sfft-m-${p}-${q}-${a}-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [1, 1],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Split the leading ${p * q}xy coefficient across (${p}x + …)(${q === 1 ? 'y' : `${q}y`} + …).`,
        `Match the x-term (${p * b}x) to fix (${formatAsciiLinear(q, 'y', b)}) and the y-term (${q * a}y) to fix (${formatAsciiLinear(p, 'x', a)}).`,
        `Verify constant product (${a})(${b}) = ${a * b}: ${canonical}.`,
      ],
      workedSteps: [
        `Pull ${p}x from the first two terms: ${p}x(${formatAsciiLinear(q, 'y', b)}) + (${a})(${formatAsciiLinear(q, 'y', b)})`,
        `Factored form: ${canonical}`,
      ],
    };
  }

  // Late: Scalar GCF + scaled SFFT
  const k = pick(rng, [2, 3]);
  const p = pick(rng, [2, 3]);
  const q = pick(rng, [2, 3]);
  const a = pickCoprime(rng, p, 1, 7);
  const b = pickCoprime(rng, q, 1, 7);
  const promptDisplay = formatPolyDisplay([
    { coeff: k * p * q, vars: 'xy' },
    { coeff: k * p * b, vars: 'x' },
    { coeff: k * q * a, vars: 'y' },
    { coeff: k * a * b, vars: '' },
  ]);
  const canonical = `${k}(${formatAsciiLinear(p, 'x', a)})(${formatAsciiLinear(q, 'y', b)})`;
  return {
    id: `sfft-l-${k}-${p}-${q}-${a}-${b}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    promptDisplay,
    canonicalFactored: canonical,
    expectation: {
      kind: 'polynomial',
      expandedTarget: promptDisplay,
      expectedFactorDegrees: [1, 1],
      expectedIntegerContent: k,
    },
    hintSteps: [
      `Extract the integer GCF ${k} across all four terms first.`,
      `Factor the remaining bilinear form (${p * q}xy + …) via SFFT into (${formatAsciiLinear(p, 'x', a)})(${formatAsciiLinear(q, 'y', b)}).`,
      `Full factorization: ${canonical}.`,
    ],
    workedSteps: [
      `Factor out ${k}: ${k}[${p * q}xy + (${p * b})x + (${q * a})y + (${a * b})]`,
      `Apply SFFT inside brackets: ${canonical}`,
    ],
  };
}

function genSophieGermain(rng: Rng, difficulty: ContestDifficulty): FactoringProblem {
  const meta = FACTORING_TOPICS_BY_ID['fac-sophie-germain'];
  if (difficulty === 'early') {
    const b = randInt(rng, 1, 5);
    const c = 4 * b * b * b * b;
    const promptDisplay = `x⁴ + ${c}`;
    const twoB = 2 * b;
    const twoB2 = 2 * b * b;
    const canonical = `(x^2 - ${twoB}x + ${twoB2})(x^2 + ${twoB}x + ${twoB2})`;
    return {
      id: `sg-e-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [2, 2],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Notice ${c} = 4 · ${b}⁴. Complete the square by adding and subtracting ${4 * b * b}x²: (x² + ${twoB2})² − (${twoB}x)².`,
        `Split as a difference of squares: ${canonical}.`,
      ],
      workedSteps: [
        `Sophie Germain setup: x⁴ + 4(${b})⁴ = (x⁴ + ${4 * b * b}x² + ${c}) − ${4 * b * b}x²`,
        `= (x² + ${twoB2})² − (${twoB}x)²`,
        `= ${canonical}`,
      ],
    };
  }

  if (difficulty === 'mid') {
    const b = randInt(rng, 1, 4);
    const c = 4 * b * b * b * b;
    const promptDisplay = `x⁴ + ${c}y⁴`;
    const twoB = 2 * b;
    const twoB2 = 2 * b * b;
    const midTerm = twoB === 1 ? 'xy' : `${twoB}xy`;
    const canonical = `(x^2 - ${midTerm} + ${twoB2}y^2)(x^2 + ${midTerm} + ${twoB2}y^2)`;
    return {
      id: `sg-m-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      promptDisplay,
      canonicalFactored: canonical,
      expectation: {
        kind: 'polynomial',
        expandedTarget: promptDisplay,
        expectedFactorDegrees: [2, 2],
        expectedIntegerContent: 1,
      },
      hintSteps: [
        `Recognize bivariate Sophie Germain x⁴ + 4(${b}y)⁴.`,
        `Complete the square: (x² + ${twoB2}y²)² − (${twoB}xy)².`,
        `Split into quadratic factors: ${canonical}.`,
      ],
      workedSteps: [
        `x⁴ + ${c}y⁴ = (x² + ${twoB2}y²)² − (${twoB}xy)²`,
        `Difference of squares: ${canonical}`,
      ],
    };
  }

  // Late: Argand completing-the-middle-term quartic a^4 x^4 + a^2 b^2 x^2 y^2 + b^4 y^4
  const a = pick(rng, [1, 2, 3]);
  const b = Math.abs(pickCoprime(rng, a, 1, 5));
  const useY = rng() < 0.5;
  const a4 = a * a * a * a;
  const a2b2 = a * a * b * b;
  const b4 = b * b * b * b;
  const promptDisplay = formatPolyDisplay([
    { coeff: a4, vars: 'x⁴' },
    { coeff: a2b2, vars: useY ? 'x²y²' : 'x²' },
    { coeff: b4, vars: useY ? 'y⁴' : '' },
  ]);
  const a2Str = a === 1 ? '' : String(a * a);
  const ab = a * b;
  const abStr = ab === 1 ? '' : String(ab);
  const midVar = useY ? 'xy' : 'x';
  const tailStr = useY ? (b === 1 ? 'y^2' : `${b * b}y^2`) : String(b * b);
  const canonical = `(${a2Str}x^2 - ${abStr}${midVar} + ${tailStr})(${a2Str}x^2 + ${abStr}${midVar} + ${tailStr})`;
  return {
    id: `sg-l-argand-${a}-${b}-${useY ? 'y' : '1'}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    promptDisplay,
    canonicalFactored: canonical,
    expectation: {
      kind: 'polynomial',
      expandedTarget: promptDisplay,
      expectedFactorDegrees: [2, 2],
      expectedIntegerContent: 1,
    },
    hintSteps: [
      `Complete the middle term to 2(${a * a})(${b * b})${useY ? 'x²y²' : 'x²'}: rewrite as (${a2Str}x² + ${tailStr})² − (${abStr}${midVar})².`,
      `Apply difference of squares A² − B²: ${canonical}.`,
    ],
    workedSteps: [
      `Add and subtract ${a2b2}${useY ? 'x²y²' : 'x²'} to form (${a2Str}x² + ${tailStr})² − (${abStr}${midVar})²`,
      `Argand factorization: ${canonical}`,
    ],
  };
}

export function generateTopicFactoringProblem(
  topicId: FactoringTopicId,
  difficulty: ContestDifficulty,
  rng: Rng,
): FactoringProblem {
  switch (topicId) {
    case 'fac-monic-quadratic':
      return genMonicQuadratic(rng, difficulty);
    case 'fac-nonmonic-quadratic':
      return genNonMonicQuadratic(rng, difficulty);
    case 'fac-diff-squares-quartic':
      return genDiffSquaresQuartic(rng, difficulty);
    case 'fac-sum-diff-cubes':
      return genSumDiffCubes(rng, difficulty);
    case 'fac-grouping':
      return genGrouping(rng, difficulty);
    case 'fac-sfft':
      return genSfft(rng, difficulty);
    case 'fac-sophie-germain':
      return genSophieGermain(rng, difficulty);
  }
}

export const MARQUEE_FACTORING_SHOWCASE: readonly {
  topicId: FactoringTopicId;
  expanded: string;
  factored: string;
}[] = [
  { topicId: 'fac-monic-quadratic', expanded: 'x² + 4x − 21', factored: '(x − 3)(x + 7)' },
  { topicId: 'fac-nonmonic-quadratic', expanded: '6x² + 7x − 20', factored: '(2x + 5)(3x − 4)' },
  { topicId: 'fac-diff-squares-quartic', expanded: '9x² − 25y²', factored: '(3x − 5y)(3x + 5y)' },
  { topicId: 'fac-sum-diff-cubes', expanded: '8x³ + 27y³', factored: '(2x + 3y)(4x² − 6xy + 9y²)' },
  { topicId: 'fac-grouping', expanded: 'x³ − 3x² + 5x − 15', factored: '(x² + 5)(x − 3)' },
  { topicId: 'fac-sfft', expanded: 'xy + 3x − 5y − 15', factored: '(x − 5)(y + 3)' },
  { topicId: 'fac-sophie-germain', expanded: 'x⁴ + 64', factored: '(x² − 4x + 8)(x² + 4x + 8)' },
  { topicId: 'fac-diff-squares-quartic', expanded: '9991', factored: '97 × 103' },
  { topicId: 'fac-grouping', expanded: 'x² + 6x + 9 − 4y²', factored: '(x − 2y + 3)(x + 2y + 3)' },
  { topicId: 'fac-sophie-germain', expanded: 'x⁴ + x²y² + y⁴', factored: '(x² − xy + y²)(x² + xy + y²)' },
  { topicId: 'fac-monic-quadratic', expanded: '3x³ − 15x² + 18x', factored: '3x(x − 2)(x − 3)' },
  { topicId: 'fac-sfft', expanded: '2xy + 6x + 5y + 15', factored: '(2x + 5)(y + 3)' },
];
