import { gcdInt } from '../algebra/polynomial';
import { pick, randInt, type Rng } from '../rng';
import type {
  AmcProblem,
  AmcTopicId,
  AmcTopicMeta,
  ContestDifficulty,
} from '../types';

export const ALL_AMC_TOPIC_IDS: readonly AmcTopicId[] = [
  'amc-rates-work',
  'amc-mixtures-percents',
  'amc-counting-prob',
  'amc-number-theory',
  'amc-sequences-series',
  'amc-geometry-word',
];

export function isAmcTopicId(value: unknown): value is AmcTopicId {
  return (
    typeof value === 'string' &&
    (ALL_AMC_TOPIC_IDS as readonly string[]).includes(value)
  );
}

export const AMC_TOPICS: readonly AmcTopicMeta[] = [
  {
    id: 'amc-rates-work',
    title: 'Rates, Motion & Work',
    shortCue: 'v_avg = 2ab/(a+b) · r_net = Σ r_i',
    description: 'Harmonic round-trip speeds, head-start pursuits, fill/drain pipes, and moving-escalator invariants.',
    symbol: 'd=rt',
    targetMs: 40_000,
  },
  {
    id: 'amc-mixtures-percents',
    title: 'Mixtures, Percents & Ratios',
    shortCue: 'Conserve solute or dry-matter mass',
    description: 'Solution balancing, dehydration dry-mass invariants, and repeated fractional replacement.',
    symbol: '%',
    targetMs: 38_000,
  },
  {
    id: 'amc-counting-prob',
    title: 'Counting & Probability',
    shortCue: 'Stars & Bars · Obstacle Paths · Bayes m+n',
    description: 'Bounded distributions, blocked lattice walks, and conditional probability in reduced m + n form.',
    symbol: 'C(n,k)',
    targetMs: 45_000,
  },
  {
    id: 'amc-number-theory',
    title: 'Modular & Diophantine',
    shortCue: 'LCM sync · CRT · (a−k)(b−k)=k²',
    description: 'Cycle synchronization, two-modulus Chinese Remainder puzzles, and SFFT unit-fraction equations.',
    symbol: 'mod',
    targetMs: 42_000,
  },
  {
    id: 'amc-sequences-series',
    title: 'Sequences & Telescoping',
    shortCue: '1/(k(k+1)) = 1/k − 1/(k+1) · Period-6',
    description: 'Arithmetic progressions, telescoping partial-fraction sums, and periodic recurrence invariants.',
    symbol: 'Σ',
    targetMs: 42_000,
  },
  {
    id: 'amc-geometry-word',
    title: 'Metric & Folded Geometry',
    shortCue: 'r = (a+b−c)/2 · Fold creases · √Area sums',
    description: 'Right-triangle inradii, corner-to-corner paper-folding creases, and trapezoid diagonal area ratios.',
    symbol: '△',
    targetMs: 48_000,
  },
];

export const AMC_TOPICS_BY_ID: Record<AmcTopicId, AmcTopicMeta> =
  Object.fromEntries(AMC_TOPICS.map((t) => [t.id, t])) as Record<
    AmcTopicId,
    AmcTopicMeta
  >;

function tierBadgeOf(d: ContestDifficulty): 'Q1–10' | 'Q11–18' | 'Q19–25' {
  if (d === 'early') return 'Q1–10';
  if (d === 'mid') return 'Q11–18';
  return 'Q19–25';
}

function lcmInt(a: number, b: number): number {
  return (a / gcdInt(a, b)) * b;
}

function nCr(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  const k = Math.min(r, n - r);
  let num = 1;
  for (let i = 1; i <= k; i++) {
    num = (num * (n - k + i)) / i;
  }
  return Math.round(num);
}

function countDivisors(n: number): number {
  let count = 0;
  for (let d = 1; d * d <= n; d++) {
    if (n % d === 0) {
      count += d * d === n ? 1 : 2;
    }
  }
  return count;
}

function genRatesWork(rng: Rng, difficulty: ContestDifficulty): AmcProblem {
  const meta = AMC_TOPICS_BY_ID['amc-rates-work'];

  if (difficulty === 'early') {
    if (rng() < 0.5) {
      const basePairs: readonly [number, number][] = [
        [20, 30],
        [30, 60],
        [12, 36],
        [15, 30],
        [24, 72],
        [40, 60],
        [15, 60],
        [21, 28],
        [36, 45],
      ];
      const [u, v] = pick(rng, basePairs);
      const scale = pick(rng, [1, 2]);
      const v1 = u * scale;
      const v2 = v * scale;
      const ans = (2 * v1 * v2) / (v1 + v2);
      return {
        id: `rw-e-harm-${v1}-${v2}`,
        topicId: meta.id,
        topicTitle: meta.title,
        difficulty,
        tierBadge: tierBadgeOf(difficulty),
        statement: `Elena drives from Town A to Town B up a mountain pass at a constant speed of ${v1} miles per hour, and immediately drives back along the exact same route at ${v2} miles per hour.`,
        questionPrompt: 'What is her average speed, in miles per hour, for the entire round trip?',
        answer: ans,
        hintSteps: [
          'Equal distances—not equal times—mean average speed is the harmonic mean, not (v₁ + v₂)/2.',
          `Pick a convenient one-way distance D (or use 2·v₁·v₂ / (v₁ + v₂)) with v₁ = ${v1} and v₂ = ${v2}.`,
          `Compute 2 × ${v1} × ${v2} ÷ (${v1 + v2}) = ${ans}.`,
        ],
        workedSteps: [
          `Let one-way distance be D. Total distance = 2D; total time = D/${v1} + D/${v2}.`,
          `Average speed = 2 / (1/${v1} + 1/${v2}) = (2 × ${v1} × ${v2}) / (${v1} + ${v2})`,
          `= ${2 * v1 * v2} / ${v1 + v2} = ${ans} mph.`,
        ],
      };
    }

    // Head-start pursuit
    const delta = pick(rng, [4, 5, 6, 8, 10]);
    const k = randInt(rng, 2, 6);
    const tLead = pick(rng, [1, 2, 3]);
    const v1 = (delta * k) / gcdInt(delta * k, tLead);
    // Ensure (v1 * tLead) divisible by delta
    const safeV1 = delta * k;
    const v2 = safeV1 + delta;
    const catchHours = (safeV1 * tLead) / delta;
    const dist = v2 * catchHours;
    return {
      id: `rw-e-chase-${safeV1}-${v2}-${tLead}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `A freight train leaves Central Station traveling due east at ${safeV1} mph. Exactly ${tLead} ${tLead === 1 ? 'hour' : 'hours'} later, an express train leaves the same station on a parallel track at ${v2} mph.`,
      questionPrompt: 'How many miles from Central Station does the express train overtake the freight train?',
      answer: dist,
      hintSteps: [
        `Compute the freight train's head start when the express departs: ${safeV1} × ${tLead} = ${safeV1 * tLead} miles.`,
        `The express closes the gap at a relative speed of ${v2} − ${safeV1} = ${delta} mph.`,
        `Catch-up time is ${safeV1 * tLead} ÷ ${delta} = ${catchHours} hours; multiply by ${v2} mph to get ${dist} miles (note v1ref=${v1}).`.replace(
          ` (note v1ref=${v1})`,
          '',
        ),
      ],
      workedSteps: [
        `Head-start distance = ${safeV1} × ${tLead} = ${safeV1 * tLead} miles.`,
        `Relative closing speed = ${v2} − ${safeV1} = ${delta} mph → time = ${catchHours} hours.`,
        `Distance from station = ${v2} × ${catchHours} = ${dist} miles.`,
      ],
    };
  }

  if (difficulty === 'mid') {
    // Scaled fill & drain pipes with exact integer minutes
    const templates: readonly { a0: number; b0: number; c0: number; lcm: number; net: number }[] = [
      { a0: 3, b0: 4, c0: 6, lcm: 12, net: 5 },
      { a0: 2, b0: 5, c0: 10, lcm: 10, net: 6 },
      { a0: 4, b0: 5, c0: 20, lcm: 20, net: 8 },
      { a0: 3, b0: 6, c0: 9, lcm: 18, net: 7 },
    ];
    const tpl = pick(rng, templates);
    const s = randInt(rng, 1, 4);
    const g = gcdInt(tpl.lcm, tpl.net);
    const mult = (tpl.net / g) * s;
    const a = tpl.a0 * mult;
    const b = tpl.b0 * mult;
    const c = tpl.c0 * mult;
    const ans = (tpl.lcm / g) * s;
    return {
      id: `rw-m-pipes-${a}-${b}-${c}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `Inlet Pipe A can fill an empty reservoir in ${a} minutes, and Inlet Pipe B can fill it in ${b} minutes. Meanwhile, Outlet Valve C can drain a full reservoir in ${c} minutes. Starting with an empty reservoir, both inlet pipes and the outlet valve are opened simultaneously.`,
      questionPrompt: 'How many minutes does it take to fill the reservoir completely?',
      answer: ans,
      hintSteps: [
        `Combine fractional per-minute rates: +1/${a} + 1/${b} − 1/${c}.`,
        `Put all three rates over a common denominator of ${lcmInt(lcmInt(a, b), c)}.`,
        `Invert the net fill rate 1/${ans} to obtain ${ans} minutes.`,
      ],
      workedSteps: [
        `Net rate = 1/${a} + 1/${b} − 1/${c} = 1/${ans} reservoir per minute.`,
        `Total time to fill 1 reservoir = ${ans} minutes.`,
      ],
    };
  }

  // Late (Q19–25): Moving escalator visible steps invariant
  const escRate = randInt(rng, 1, 3);
  const t2 = randInt(rng, 8, 16);
  const dt = pick(rng, [4, 5, 6, 8, 10]);
  const t1 = t2 + dt;
  const s1 = randInt(rng, 16, 40);
  const totalSteps = s1 + escRate * t1;
  const s2 = totalSteps - escRate * t2;
  return {
    id: `rw-l-esc-${s1}-${t1}-${s2}-${t2}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    statement: `Walking steadily up a moving "up" escalator, Marcus counts ${s1} steps of his own and reaches the top in ${t1} seconds. On a second trip up the same escalator at a brisker pace, he counts ${s2} steps of his own and reaches the top in ${t2} seconds.`,
    questionPrompt: 'How many steps are visible on the escalator when it is stationary?',
    answer: totalSteps,
    hintSteps: [
      'Let N be the number of visible steps and e be the escalator speed in steps per second.',
      `Total steps covered always equals N: set ${s1} + ${t1}e = ${s2} + ${t2}e.`,
      `Solve (${t1} − ${t2})e = ${s2} − ${s1} → e = ${escRate} steps/s, then compute N = ${s1} + ${t1}(${escRate}) = ${totalSteps}.`,
    ],
    workedSteps: [
      `Stationary visible steps N = (walker steps) + (escalator steps during trip).`,
      `${s1} + ${t1}e = ${s2} + ${t2}e ⇒ ${t1 - t2}e = ${s2 - s1} ⇒ e = ${escRate} steps/sec.`,
      `N = ${s1} + ${t1} × ${escRate} = ${totalSteps} steps.`,
    ],
  };
}

function genMixturesPercents(rng: Rng, difficulty: ContestDifficulty): AmcProblem {
  const meta = AMC_TOPICS_BY_ID['amc-mixtures-percents'];

  if (difficulty === 'early') {
    const p1 = pick(rng, [10, 15, 20, 25]);
    const pTarget = p1 + pick(rng, [10, 15, 20]);
    const p2 = pTarget + pick(rng, [10, 15, 20, 25]);
    const diffLow = pTarget - p1;
    const diffHigh = p2 - pTarget;
    const g = gcdInt(diffLow, diffHigh);
    const unitV1 = diffHigh / g;
    const unitV2 = diffLow / g;
    const mult = randInt(rng, 2, 8) * 10;
    const v1 = unitV1 * mult;
    const v2 = unitV2 * mult;
    return {
      id: `mix-e-${p1}-${pTarget}-${p2}-${v1}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `A chemist has ${v1} mL of a ${p1}% saline solution. She adds pure ${p2}% saline stock until the resulting mixture has a concentration of exactly ${pTarget}%.`,
      questionPrompt: `How many milliliters of the ${p2}% saline stock must she add?`,
      answer: v2,
      hintSteps: [
        `Use alligation (distance from target ${pTarget}%): the ${p1}% solution is ${diffLow}% below target, while the ${p2}% stock is ${diffHigh}% above.`,
        `Volumes mix in inverse proportion ${diffHigh} : ${diffLow}, so V₂ / ${v1} = ${diffLow} / ${diffHigh}.`,
        `Compute V₂ = ${v1} × ${unitV2} ÷ ${unitV1} = ${v2} mL.`,
      ],
      workedSteps: [
        `Salt balance: 0.${p1}(${v1}) + 0.${p2}·V₂ = 0.${pTarget}(${v1} + V₂)`,
        `(${p2} − ${pTarget})V₂ = (${pTarget} − ${p1}) × ${v1} ⇒ ${diffHigh}·V₂ = ${diffLow * v1}`,
        `V₂ = ${v2} mL.`,
      ],
    };
  }

  if (difficulty === 'mid') {
    // Dehydration dry-matter invariant
    const pairs: readonly [number, number][] = [
      [99, 98],
      [98, 95],
      [96, 92],
      [95, 90],
      [95, 75],
      [92, 80],
      [90, 75],
    ];
    const [p1, p2] = pick(rng, pairs);
    const d1 = 100 - p1;
    const d2 = 100 - p2;
    const g = gcdInt(d1, d2);
    const stepW = d2 / g;
    const k = randInt(rng, 4, 20) * 5;
    const w0 = stepW * k;
    const w1 = (w0 * d1) / d2;
    return {
      id: `mix-m-dry-${p1}-${p2}-${w0}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `A harvest of ${w0} kilograms of fresh mushrooms is ${p1}% water by weight. After sitting in a drying kiln, water evaporates until the mushrooms are ${p2}% water by weight.`,
      questionPrompt: 'What is the total weight, in kilograms, of the mushrooms after drying?',
      answer: w1,
      hintSteps: [
        `Focus on the non-water dry matter, which never evaporates: initially ${d1}% of ${w0} kg.`,
        `Dry mass = (${d1}/100) × ${w0} = ${(w0 * d1) / 100} kg, which represents ${d2}% of the final weight W.`,
        `Solve (${d2}/100)·W = ${(w0 * d1) / 100} ⇒ W = ${w1} kg.`,
      ],
      workedSteps: [
        `Initial dry-matter fraction = 100% − ${p1}% = ${d1}%; dry mass = ${w0} × ${d1}% = ${(w0 * d1) / 100} kg.`,
        `Final dry-matter fraction = 100% − ${p2}% = ${d2}%.`,
        `Final total weight = (${w0} × ${d1}) / ${d2} = ${w1} kg.`,
      ],
    };
  }

  // Late (Q19–25): Repeated draw-off & replacement
  const fracPairs: readonly [number, number][] = [
    [2, 3],
    [3, 4],
    [3, 5],
    [4, 5],
    [5, 6],
  ];
  const [a, b] = pick(rng, fracPairs);
  const k = randInt(rng, 2, 7);
  const vol = k * b * b;
  const remainingAcid = k * a * a;
  const drawn = k * b * (b - a);
  return {
    id: `mix-l-rep-${vol}-${remainingAcid}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    statement: `A laboratory vat initially holds ${vol} liters of pure ethanol. A technician draws off R liters and refills the vat to capacity with distilled water. After thorough mixing, she draws off another R liters of the mixture and again refills the vat with distilled water. Exactly ${remainingAcid} liters of ethanol remain in the vat.`,
    questionPrompt: 'What is the value of R, the number of liters drawn off at each step?',
    answer: drawn,
    hintSteps: [
      `Each draw-and-refill step multiplies the remaining ethanol by the retention factor (1 − R/${vol}).`,
      `After two steps: ${vol}(1 − R/${vol})² = ${remainingAcid} ⇒ (1 − R/${vol})² = ${remainingAcid}/${vol} = (${a}/${b})².`,
      `Since 1 − R/${vol} = ${a}/${b}, R = ${vol} × (1 − ${a}/${b}) = ${drawn}.`,
    ],
    workedSteps: [
      `${vol}(1 − R/${vol})² = ${remainingAcid} ⇒ (1 − R/${vol})² = ${a * a}/${b * b}.`,
      `Take positive square root: 1 − R/${vol} = ${a}/${b} ⇒ R/${vol} = ${b - a}/${b}.`,
      `R = ${vol} × ${b - a} / ${b} = ${drawn} liters.`,
    ],
  };
}

function genCountingProb(rng: Rng, difficulty: ContestDifficulty): AmcProblem {
  const meta = AMC_TOPICS_BY_ID['amc-counting-prob'];

  if (difficulty === 'early') {
    const jars = pick(rng, [3, 4]);
    const minEach = randInt(rng, 1, 3);
    const leftover = randInt(rng, 4, 9);
    const totalCoins = jars * minEach + leftover;
    const ans = nCr(leftover + jars - 1, jars - 1);
    return {
      id: `cp-e-sb-${totalCoins}-${jars}-${minEach}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `In how many ways can ${totalCoins} identical gold tokens be distributed among ${jars} distinct chests if every chest must contain at least ${minEach} ${minEach === 1 ? 'token' : 'tokens'}?`,
      questionPrompt: 'Enter the exact number of distributions.',
      answer: ans,
      hintSteps: [
        `Pre-place ${minEach} ${minEach === 1 ? 'token' : 'tokens'} into each of the ${jars} chests first, leaving ${totalCoins} − ${jars * minEach} = ${leftover} free tokens.`,
        `Apply Stars and Bars for ${leftover} identical items into ${jars} distinct chests: C(${leftover} + ${jars} − 1, ${jars} − 1).`,
        `Evaluate C(${leftover + jars - 1}, ${jars - 1}) = ${ans}.`,
      ],
      workedSteps: [
        `Reserve ${jars} × ${minEach} = ${jars * minEach} tokens → ${leftover} unrestricted tokens remain.`,
        `Number of non-negative distributions = C(${leftover} + ${jars} − 1, ${jars - 1}) = C(${leftover + jars - 1}, ${jars - 1}) = ${ans}.`,
      ],
    };
  }

  if (difficulty === 'mid') {
    // Lattice paths avoiding a blocked intersection
    const w = randInt(rng, 4, 6);
    const h = randInt(rng, 3, 5);
    const bx = randInt(rng, 1, w - 1);
    const by = randInt(rng, 1, h - 1);
    const totalPaths = nCr(w + h, w);
    const toBlock = nCr(bx + by, bx);
    const fromBlock = nCr(w - bx + (h - by), w - bx);
    const ans = totalPaths - toBlock * fromBlock;
    return {
      id: `cp-m-grid-${w}-${h}-${bx}-${by}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `On a rectangular street grid, courier Nora walks from corner (0, 0) to corner (${w}, ${h}) moving only 1 block East or 1 block North at a time. Intersection (${bx}, ${by}) is closed for roadwork and cannot be visited.`,
      questionPrompt: `How many valid shortest paths from (0, 0) to (${w}, ${h}) avoid (${bx}, ${by})?`,
      answer: ans,
      hintSteps: [
        `Count all unrestricted East/North paths first: C(${w} + ${h}, ${w}) = ${totalPaths}.`,
        `Count paths passing through (${bx}, ${by}): C(${bx + by}, ${bx}) × C(${w - bx + h - by}, ${w - bx}) = ${toBlock} × ${fromBlock} = ${toBlock * fromBlock}.`,
        `Subtract blocked paths by complementary counting: ${totalPaths} − ${toBlock * fromBlock} = ${ans}.`,
      ],
      workedSteps: [
        `Total lattice paths = C(${w + h}, ${w}) = ${totalPaths}.`,
        `Paths via (${bx}, ${by}) = C(${bx + by}, ${bx}) · C(${w + h - bx - by}, ${w - bx}) = ${toBlock} × ${fromBlock} = ${toBlock * fromBlock}.`,
        `Valid paths = ${totalPaths} − ${toBlock * fromBlock} = ${ans}.`,
      ],
    };
  }

  // Late (Q19–25): Bayes urn transfer conditional probability as reduced m + n
  const r1 = randInt(rng, 2, 6);
  const b1 = randInt(rng, 2, 6);
  const r2 = randInt(rng, 1, 5);
  const b2 = randInt(rng, 2, 6);
  const numRaw = r1 * (r2 + 1);
  const denRaw = r1 * (r2 + 1) + b1 * r2;
  const g = gcdInt(numRaw, denRaw);
  const m = numRaw / g;
  const n = denRaw / g;
  const ans = m + n;
  return {
    id: `cp-l-bayes-${r1}-${b1}-${r2}-${b2}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    statement: `Urn A contains ${r1} red and ${b1} blue marbles, and Urn B contains ${r2} red and ${b2} blue marbles. One marble is chosen uniformly at random from Urn A and placed into Urn B without its color being observed. A marble is then drawn uniformly at random from Urn B and turns out to be red. The probability that the transferred marble was red can be written as m/n, where m and n are relatively prime positive integers.`,
    questionPrompt: 'Find m + n.',
    answer: ans,
    hintSteps: [
      `Use Bayes' Theorem. Because denominator (${r1 + b1})(${r2 + b2 + 1}) is identical in both branches, compare weighted numerators directly.`,
      `Weight(transfer Red & draw Red) = ${r1} × (${r2} + 1) = ${numRaw}; Weight(transfer Blue & draw Red) = ${b1} × ${r2} = ${b1 * r2}.`,
      `Conditional probability = ${numRaw} / (${numRaw} + ${b1 * r2}) = ${numRaw}/${denRaw} = ${m}/${n} ⇒ m + n = ${ans}.`,
    ],
    workedSteps: [
      `P(trans R ∩ draw R) = (${r1}/${r1 + b1}) · (${r2 + 1}/${r2 + b2 + 1}); P(trans B ∩ draw R) = (${b1}/${r1 + b1}) · (${r2}/${r2 + b2 + 1}).`,
      `P(trans R | draw R) = ${numRaw} / (${numRaw} + ${b1 * r2}) = ${numRaw}/${denRaw} = ${m}/${n}.`,
      `m + n = ${m} + ${n} = ${ans}.`,
    ],
  };
}

function genNumberTheory(rng: Rng, difficulty: ContestDifficulty): AmcProblem {
  const meta = AMC_TOPICS_BY_ID['amc-number-theory'];

  if (difficulty === 'early') {
    const triples: readonly [number, number, number][] = [
      [4, 6, 10],
      [6, 8, 15],
      [5, 12, 15],
      [8, 10, 12],
      [6, 9, 12],
      [4, 10, 15],
    ];
    const [a, b, c] = pick(rng, triples);
    const period = lcmInt(lcmInt(a, b), c);
    const hours = randInt(rng, 4, 12);
    const totalMins = hours * 60;
    const ans = Math.floor(totalMins / period);
    return {
      id: `nt-e-lcm-${a}-${b}-${c}-${hours}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `Three harbor lighthouses flash at intervals of ${a} minutes, ${b} minutes, and ${c} minutes, respectively. All three flash together at exactly 12:00 midnight.`,
      questionPrompt: `Not counting the midnight flash, how many times during the next ${hours} hours (${totalMins} minutes, inclusive) do all three flash simultaneously?`,
      answer: ans,
      hintSteps: [
        `Simultaneous flashes happen every LCM(${a}, ${b}, ${c}) minutes.`,
        `LCM(${a}, ${b}, ${c}) = ${period} minutes.`,
        `Divide ${totalMins} minutes by ${period} and take the floor: ⌊${totalMins} / ${period}⌋ = ${ans}.`,
      ],
      workedSteps: [
        `Period = LCM(${a}, ${b}, ${c}) = ${period} minutes.`,
        `Count in (0, ${totalMins}] = ⌊${totalMins} / ${period}⌋ = ${ans}.`,
      ],
    };
  }

  if (difficulty === 'mid') {
    // Two-modulus Chinese Remainder Theorem puzzle
    const modPairs: readonly [number, number][] = [
      [7, 11],
      [8, 13],
      [9, 11],
      [7, 12],
      [9, 13],
      [11, 12],
    ];
    const [m1, m2] = pick(rng, modPairs);
    const M = m1 * m2;
    const base = pick(rng, [100, 150, 200, 250, 300]);
    const offset = randInt(rng, 1, M - 2);
    const secret = base + offset;
    const r1 = secret % m1;
    const r2 = secret % m2;
    const high = base + M - 1;
    return {
      id: `nt-m-crt-${m1}-${r1}-${m2}-${r2}-${base}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `An archive shelf holds between ${base} and ${high} manuscripts (inclusive). Stacked in bundles of ${m1}, ${r1} ${r1 === 1 ? 'manuscript is' : 'manuscripts are'} left over; stacked in bundles of ${m2}, ${r2} ${r2 === 1 ? 'manuscript is' : 'manuscripts are'} left over.`,
      questionPrompt: 'How many manuscripts are on the shelf?',
      answer: secret,
      hintSteps: [
        `Since gcd(${m1}, ${m2}) = 1, there is a unique solution modulo ${m1} × ${m2} = ${M} inside [${base}, ${high}].`,
        `List candidates ≡ ${r2} (mod ${m2}) starting from ${base} and test mod ${m1} = ${r1}.`,
        `The unique integer in [${base}, ${high}] satisfying both congruences is ${secret}.`,
      ],
      workedSteps: [
        `N ≡ ${r2} (mod ${m2}) and N ≡ ${r1} (mod ${m1}), uniquely determined mod ${M}.`,
        `Checking candidates in [${base}, ${high}] yields N = ${secret} (${secret} = ${Math.floor(secret / m1)}·${m1} + ${r1} = ${Math.floor(secret / m2)}·${m2} + ${r2}).`,
      ],
    };
  }

  // Late (Q19–25): SFFT unit-fraction Diophantine count 1/a + 1/b = 1/k
  const k = pick(rng, [6, 8, 10, 12, 14, 15, 18, 20, 21, 24, 28, 30, 36]);
  const k2 = k * k;
  const ans = countDivisors(k2);
  return {
    id: `nt-l-unitfrac-${k}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    statement: `Two water pumps operating together fill a municipal tank in exactly ${k} hours. Operating alone, Pump A takes a positive integer number of hours x and Pump B takes a positive integer number of hours y.`,
    questionPrompt: `How many ordered pairs (x, y) of positive integers satisfy 1/x + 1/y = 1/${k}?`,
    answer: ans,
    hintSteps: [
      `Clear denominators: ${k}(x + y) = xy ⇒ xy − ${k}x − ${k}y = 0.`,
      `Apply Simon's Favorite Factoring Trick by adding ${k}² = ${k2} to both sides: (x − ${k})(y − ${k}) = ${k2}.`,
      `Since x, y > ${k}, x − ${k} and y − ${k} can be any positive complementary divisor pair of ${k2}; count positive divisors d(${k2}) = ${ans}.`,
    ],
    workedSteps: [
      `1/x + 1/y = 1/${k} ⇔ xy − ${k}x − ${k}y + ${k2} = ${k2} ⇔ (x − ${k})(y − ${k}) = ${k2}.`,
      `Every positive divisor d of ${k2} gives a valid x = ${k} + d > 0 and y = ${k} + ${k2}/d > 0.`,
      `Number of ordered pairs = d(${k2}) = ${ans}.`,
    ],
  };
}

function genSequencesSeries(rng: Rng, difficulty: ContestDifficulty): AmcProblem {
  const meta = AMC_TOPICS_BY_ID['amc-sequences-series'];

  if (difficulty === 'early') {
    const a1 = randInt(rng, 14, 30);
    const d = randInt(rng, 2, 5);
    const rows = randInt(rng, 12, 24);
    const last = a1 + (rows - 1) * d;
    const ans = ((a1 + last) * rows) / 2;
    return {
      id: `seq-e-ap-${a1}-${d}-${rows}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `A concert amphitheater has ${rows} rows of seats. The front row has ${a1} seats, and each succeeding row has ${d} more seats than the row immediately in front of it.`,
      questionPrompt: 'How many seats are in the amphitheater altogether?',
      answer: ans,
      hintSteps: [
        `Find the seat count in row ${rows}: a_${rows} = ${a1} + (${rows} − 1) × ${d} = ${last}.`,
        `Average the first and last rows and multiply by ${rows}: (${a1} + ${last}) × ${rows} / 2.`,
        `Compute ${a1 + last} × ${rows} ÷ 2 = ${ans}.`,
      ],
      workedSteps: [
        `Last row seats = ${a1} + ${rows - 1} × ${d} = ${last}.`,
        `Total seats = (${rows} / 2) × (${a1} + ${last}) = ${ans}.`,
      ],
    };
  }

  if (difficulty === 'mid') {
    // Telescoping partial-fraction sum
    const a = randInt(rng, 1, 5);
    const b = randInt(rng, a + 8, a + 24);
    // sum_{k=a}^b 1/(k(k+1)) = 1/a - 1/(b+1) = (b + 1 - a) / (a*(b+1))
    const numRaw = b + 1 - a;
    const denRaw = a * (b + 1);
    const g = gcdInt(numRaw, denRaw);
    const m = numRaw / g;
    const n = denRaw / g;
    const ans = m + n;
    return {
      id: `seq-m-tele-${a}-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `The sum S = 1/(${a}·${a + 1}) + 1/(${a + 1}·${a + 2}) + … + 1/(${b}·${b + 1}) equals m/n, where m and n are relatively prime positive integers.`,
      questionPrompt: 'Find m + n.',
      answer: ans,
      hintSteps: [
        'Rewrite each term via partial fractions: 1/(k(k + 1)) = 1/k − 1/(k + 1).',
        `All interior fractions cancel, leaving 1/${a} − 1/${b + 1} = ${numRaw}/${denRaw}.`,
        `Reduce ${numRaw}/${denRaw} to ${m}/${n} and add m + n = ${ans}.`,
      ],
      workedSteps: [
        `Telescoping sum: (1/${a} − 1/${a + 1}) + (1/${a + 1} − 1/${a + 2}) + … + (1/${b} − 1/${b + 1})`,
        `= 1/${a} − 1/${b + 1} = (${b + 1} − ${a}) / (${a} × ${b + 1}) = ${numRaw}/${denRaw} = ${m}/${n}.`,
        `m + n = ${m} + ${n} = ${ans}.`,
      ],
    };
  }

  // Late (Q19–25): Period-6 recurrence sum a_n = a_{n-1} - a_{n-2}
  const p = randInt(rng, 4, 15);
  const q = randInt(rng, p + 3, p + 18);
  const nTerms = randInt(rng, 2023, 2089);
  const cycle = [p, q, q - p, -p, -q, p - q] as const;
  const rem = nTerms % 6;
  let partial = 0;
  for (let i = 0; i < rem; i++) {
    partial += cycle[i]!;
  }
  return {
    id: `seq-l-per6-${p}-${q}-${nTerms}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    statement: `A sequence a₁, a₂, a₃, … satisfies a₁ = ${p}, a₂ = ${q}, and aₙ = aₙ₋₁ − aₙ₋₂ for every integer n ≥ 3.`,
    questionPrompt: `What is the sum of the first ${nTerms} terms, a₁ + a₂ + … + a_${nTerms}?`,
    answer: partial,
    hintSteps: [
      `Write out the first six terms: (${p}, ${q}, ${q - p}, ${-p}, ${-q}, ${p - q}) and notice a₇ = ${p}, a₈ = ${q}—the sequence repeats every 6 terms!`,
      'Every full block of 6 consecutive terms sums to 0.',
      `Find ${nTerms} mod 6 = ${rem} and sum only the first ${rem} term(s) to get ${partial}.`,
    ],
    workedSteps: [
      `6-term cycle: (${p}, ${q}, ${q - p}, ${-p}, ${-q}, ${p - q}), block sum = 0.`,
      `${nTerms} = 6 × ${Math.floor(nTerms / 6)} + ${rem}.`,
      `Total sum = sum of first ${rem} term(s) = ${partial}.`,
    ],
  };
}

function genGeometryWord(rng: Rng, difficulty: ContestDifficulty): AmcProblem {
  const meta = AMC_TOPICS_BY_ID['amc-geometry-word'];

  if (difficulty === 'early') {
    const triples: readonly [number, number, number][] = [
      [3, 4, 5],
      [5, 12, 13],
      [8, 15, 17],
      [7, 24, 25],
      [9, 40, 41],
    ];
    const [a0, b0, c0] = pick(rng, triples);
    const scale = randInt(rng, 2, 7);
    const a = a0 * scale;
    const b = b0 * scale;
    const c = c0 * scale;
    const ans = (a + b - c) / 2;
    return {
      id: `geo-e-inrad-${a}-${b}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `A triangular courtyard has perpendicular walls of lengths ${a} meters and ${b} meters, closed by a straight diagonal fence. A circular fountain is inscribed inside the courtyard so that it is tangent to all three sides.`,
      questionPrompt: 'What is the radius, in meters, of the inscribed circular fountain?',
      answer: ans,
      hintSteps: [
        `Find the hypotenuse c via Pythagorean triple (${a0}, ${b0}, ${c0}) × ${scale}: c = ${c}.`,
        'For any right triangle, the inradius equals r = (a + b − c) / 2 (or Area / semiperimeter).',
        `Compute (${a} + ${b} − ${c}) / 2 = ${ans}.`,
      ],
      workedSteps: [
        `Hypotenuse c = √(${a}² + ${b}²) = ${c}.`,
        `Inradius r = (a + b − c) / 2 = (${a} + ${b} − ${c}) / 2 = ${ans} meters.`,
      ],
    };
  }

  if (difficulty === 'mid') {
    // Corner-to-opposite-corner rectangle paper fold
    const w = randInt(rng, 4, 12);
    const len = randInt(rng, w + 2, w + 10);
    // CE = EA = x => w^2 + (len - x)^2 = x^2 => x = (len^2 + w^2) / (2 * len)
    const numRaw = len * len + w * w;
    const denRaw = 2 * len;
    const g = gcdInt(numRaw, denRaw);
    const m = numRaw / g;
    const n = denRaw / g;
    const ans = m + n;
    return {
      id: `geo-m-fold-${w}-${len}`,
      topicId: meta.id,
      topicTitle: meta.title,
      difficulty,
      tierBadge: tierBadgeOf(difficulty),
      statement: `A rectangular sheet of paper ABCD with width AB = ${w} and length BC = ${len} is folded once so that corner C lands directly on diagonally opposite corner A. The fold crease intersects side BC at point E. If segment CE has length m/n, where m and n are relatively prime positive integers, find m + n.`,
      questionPrompt: 'Enter m + n.',
      answer: ans,
      hintSteps: [
        `Let CE = x. Because corner C folds onto corner A, segment CE folds onto EA, so EA = x and BE = ${len} − x.`,
        `Apply the Pythagorean Theorem to right triangle ABE: AB² + BE² = EA² ⇒ ${w}² + (${len} − x)² = x².`,
        `Expand: ${w * w} + ${len * len} − ${2 * len}x = 0 ⇒ x = ${numRaw}/${denRaw} = ${m}/${n}, so m + n = ${ans}.`,
      ],
      workedSteps: [
        `Let CE = EA = x, so BE = ${len} − x.`,
        `In right △ABE: ${w}² + (${len} − x)² = x² ⇒ ${w * w + len * len} = ${2 * len}x.`,
        `x = ${numRaw}/${denRaw} = ${m}/${n} ⇒ m + n = ${m} + ${n} = ${ans}.`,
      ],
    };
  }

  // Late (Q19–25): Trapezoid diagonals area theorem
  const a = randInt(rng, 2, 11);
  let b = randInt(rng, 3, 13);
  if (b === a) b += 1;
  const k = pick(rng, [1, 2, 3]);
  const areaTop = k * a * a;
  const areaBot = k * b * b;
  const ans = k * (a + b) * (a + b);
  return {
    id: `geo-l-trap-${areaTop}-${areaBot}`,
    topicId: meta.id,
    topicTitle: meta.title,
    difficulty,
    tierBadge: tierBadgeOf(difficulty),
    statement: `In trapezoid ABCD with parallel bases AB and CD, diagonals AC and BD intersect at point P. The area of triangle ABP is ${areaTop} and the area of triangle CDP is ${areaBot}.`,
    questionPrompt: 'What is the total area of trapezoid ABCD?',
    answer: ans,
    hintSteps: [
      'Triangles ABP and CDP are similar, so the ratio of segments AP : PC equals √Area(ABP) : √Area(CDP).',
      `Thus Area(ADP) = Area(BCP) = √(${areaTop} × ${areaBot}) = ${k * a * b}.`,
      `Sum all four sub-triangles: ${areaTop} + 2(${k * a * b}) + ${areaBot} = ${ans}.`,
    ],
    workedSteps: [
      `By similar triangles △ABP ~ △CDP, AP/PC = ${a}/${b}.`,
      `Equal-altitude flank triangles satisfy Area(△ADP) = Area(△BCP) = √(${areaTop} · ${areaBot}) = ${k * a * b}.`,
      `Area(ABCD) = ${areaTop} + ${k * a * b} + ${k * a * b} + ${areaBot} = ${ans}.`,
    ],
  };
}

export function generateTopicAmcProblem(
  topicId: AmcTopicId,
  difficulty: ContestDifficulty,
  rng: Rng,
): AmcProblem {
  switch (topicId) {
    case 'amc-rates-work':
      return genRatesWork(rng, difficulty);
    case 'amc-mixtures-percents':
      return genMixturesPercents(rng, difficulty);
    case 'amc-counting-prob':
      return genCountingProb(rng, difficulty);
    case 'amc-number-theory':
      return genNumberTheory(rng, difficulty);
    case 'amc-sequences-series':
      return genSequencesSeries(rng, difficulty);
    case 'amc-geometry-word':
      return genGeometryWord(rng, difficulty);
  }
}

export const MARQUEE_AMC_SHOWCASE: readonly {
  topicId: AmcTopicId;
  formula: string;
  tag: string;
}[] = [
  { topicId: 'amc-rates-work', formula: 'v_avg = 2v₁v₂ / (v₁ + v₂)', tag: 'Harmonic Speed' },
  { topicId: 'amc-number-theory', formula: '(x − k)(y − k) = k² → d(k²)', tag: 'Unit-Fraction SFFT' },
  { topicId: 'amc-geometry-word', formula: '√[ABCD] = √[ABP] + √[CDP]', tag: 'Trapezoid Diagonals' },
  { topicId: 'amc-sequences-series', formula: 'Σ 1/(k(k+1)) = 1/a − 1/(b+1)', tag: 'Telescoping Sum' },
  { topicId: 'amc-counting-prob', formula: 'C(W+H, W) − C(x+y, x)·C(Δx+Δy, Δx)', tag: 'Blocked Grid Walk' },
  { topicId: 'amc-mixtures-percents', formula: 'V(1 − R/V)² = A_final', tag: 'Repeated Replacement' },
  { topicId: 'amc-geometry-word', formula: 'r = (a + b − c) / 2', tag: 'Right-Triangle Inradius' },
  { topicId: 'amc-rates-work', formula: 'N = s₁ + e·t₁ = s₂ + e·t₂', tag: 'Escalator Invariant' },
  { topicId: 'amc-counting-prob', formula: 'C(N − km + k − 1, k − 1)', tag: 'Bounded Stars & Bars' },
  { topicId: 'amc-sequences-series', formula: 'aₙ = aₙ₋₁ − aₙ₋₂ (period 6)', tag: 'Cyclic Recurrence' },
];
