import type { FactorExpectation } from '../types';

/**
 * Canonical sparse polynomial over Z[x, y].
 * Keys are `${expX},${expY}` mapped to non-zero exact integer coefficients.
 */
export type SparsePoly = ReadonlyMap<string, number>;

const MAX_EXPONENT = 10;

function makeKey(ex: number, ey: number): string {
  return `${ex},${ey}`;
}

function parseKey(key: string): [number, number] {
  const idx = key.indexOf(',');
  const ex = Number.parseInt(key.slice(0, idx), 10);
  const ey = Number.parseInt(key.slice(idx + 1), 10);
  return [ex, ey];
}

export function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function polyConst(c: number): SparsePoly {
  const map = new Map<string, number>();
  if (c !== 0) {
    map.set('0,0', c);
  }
  return map;
}

export function polyVar(v: 'x' | 'y'): SparsePoly {
  const map = new Map<string, number>();
  map.set(v === 'x' ? '1,0' : '0,1', 1);
  return map;
}

export function polyAdd(a: SparsePoly, b: SparsePoly): SparsePoly {
  const out = new Map<string, number>(a);
  for (const [k, coeff] of b.entries()) {
    const next = (out.get(k) ?? 0) + coeff;
    if (next === 0) {
      out.delete(k);
    } else {
      out.set(k, next);
    }
  }
  return out;
}

export function polyNeg(a: SparsePoly): SparsePoly {
  const out = new Map<string, number>();
  for (const [k, coeff] of a.entries()) {
    out.set(k, -coeff);
  }
  return out;
}

export function polySub(a: SparsePoly, b: SparsePoly): SparsePoly {
  return polyAdd(a, polyNeg(b));
}

export function polyMul(a: SparsePoly, b: SparsePoly): SparsePoly | null {
  if (a.size === 0 || b.size === 0) {
    return new Map();
  }
  const out = new Map<string, number>();
  for (const [ka, ca] of a.entries()) {
    const [ax, ay] = parseKey(ka);
    for (const [kb, cb] of b.entries()) {
      const [bx, by] = parseKey(kb);
      const nx = ax + bx;
      const ny = ay + by;
      if (nx > MAX_EXPONENT || ny > MAX_EXPONENT) {
        return null;
      }
      const prod = ca * cb;
      if (!Number.isSafeInteger(prod)) {
        return null;
      }
      const nk = makeKey(nx, ny);
      const sum = (out.get(nk) ?? 0) + prod;
      if (!Number.isSafeInteger(sum)) {
        return null;
      }
      if (sum === 0) {
        out.delete(nk);
      } else {
        out.set(nk, sum);
      }
    }
  }
  return out;
}

export function polyPow(base: SparsePoly, exp: number): SparsePoly | null {
  if (!Number.isInteger(exp) || exp < 0 || exp > MAX_EXPONENT) {
    return null;
  }
  let acc: SparsePoly = polyConst(1);
  for (let i = 0; i < exp; i++) {
    const next = polyMul(acc, base);
    if (next === null) return null;
    acc = next;
  }
  return acc;
}

export function polyEquals(a: SparsePoly, b: SparsePoly): boolean {
  if (a.size !== b.size) return false;
  for (const [k, ca] of a.entries()) {
    if (b.get(k) !== ca) return false;
  }
  return true;
}

export function polyTotalDegree(p: SparsePoly): number {
  let maxDeg = 0;
  for (const k of p.keys()) {
    const [ex, ey] = parseKey(k);
    if (ex + ey > maxDeg) {
      maxDeg = ex + ey;
    }
  }
  return maxDeg;
}

export function polyContentGcd(p: SparsePoly): number {
  let g = 0;
  for (const coeff of p.values()) {
    g = gcdInt(g, coeff);
    if (g === 1) return 1;
  }
  return g;
}

export function polyConstantValue(p: SparsePoly): number | null {
  if (p.size === 0) return 0;
  if (p.size === 1 && p.has('0,0')) {
    return p.get('0,0') ?? 0;
  }
  return null;
}

/**
 * Checks whether a multi-term polynomial (>= 2 terms) has an unextracted common
 * variable factor x^a or y^b across all of its terms (e.g. x^2 + 5x).
 */
function hasCommonVariableDivisor(p: SparsePoly): boolean {
  if (p.size < 2) return false;
  let minX = Infinity;
  let minY = Infinity;
  for (const k of p.keys()) {
    const [ex, ey] = parseKey(k);
    if (ex < minX) minX = ex;
    if (ey < minY) minY = ey;
  }
  return minX > 0 || minY > 0;
}

type ExprNode =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: 'x' | 'y' }
  | { kind: 'neg'; inner: ExprNode }
  | { kind: 'add'; left: ExprNode; right: ExprNode }
  | { kind: 'sub'; left: ExprNode; right: ExprNode }
  | { kind: 'mul'; left: ExprNode; right: ExprNode }
  | { kind: 'pow'; base: ExprNode; exponent: number };

type Token =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: 'x' | 'y' }
  | { kind: 'plus' }
  | { kind: 'minus' }
  | { kind: 'mul' }
  | { kind: 'caret' }
  | { kind: 'sup'; exponent: number }
  | { kind: 'lparen' }
  | { kind: 'rparen' };

const SUPERSCRIPT_MAP: Record<string, number> = {
  '⁰': 0,
  '¹': 1,
  '²': 2,
  '³': 3,
  '⁴': 4,
  '⁵': 5,
  '⁶': 6,
  '⁷': 7,
  '⁸': 8,
};

export function sanitizeAlgebraInput(raw: string): string {
  return raw
    .replace(/−/g, '-')
    .replace(/×|·/g, '*')
    .replace(/[^0-9xXyY+\-*^()²³⁴\s]/g, '');
}

function tokenize(raw: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      let end = i + 1;
      while (end < raw.length && raw[end]! >= '0' && raw[end]! <= '9') {
        end += 1;
      }
      const val = Number.parseInt(raw.slice(i, end), 10);
      if (!Number.isSafeInteger(val)) return null;
      tokens.push({ kind: 'num', value: val });
      i = end;
      continue;
    }
    if (ch === 'x' || ch === 'X') {
      tokens.push({ kind: 'var', name: 'x' });
      i += 1;
      continue;
    }
    if (ch === 'y' || ch === 'Y') {
      tokens.push({ kind: 'var', name: 'y' });
      i += 1;
      continue;
    }
    if (ch === '+') {
      tokens.push({ kind: 'plus' });
      i += 1;
      continue;
    }
    if (ch === '-' || ch === '−') {
      tokens.push({ kind: 'minus' });
      i += 1;
      continue;
    }
    if (ch === '*' || ch === '×' || ch === '·') {
      tokens.push({ kind: 'mul' });
      i += 1;
      continue;
    }
    if (ch === '^') {
      tokens.push({ kind: 'caret' });
      i += 1;
      continue;
    }
    if (ch in SUPERSCRIPT_MAP) {
      tokens.push({ kind: 'sup', exponent: SUPERSCRIPT_MAP[ch]! });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens;
}

function canStartImplicitFactor(tok: Token | undefined): boolean {
  if (!tok) return false;
  return tok.kind === 'var' || tok.kind === 'lparen' || tok.kind === 'num';
}

function parseTokens(tokens: readonly Token[]): ExprNode | null {
  if (tokens.length === 0) return null;
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token | undefined => {
    const t = tokens[pos];
    pos += 1;
    return t;
  };

  function parseAddSub(): ExprNode | null {
    let left = parseMul();
    if (!left) return null;
    while (true) {
      const next = peek();
      if (next?.kind === 'plus') {
        consume();
        const right = parseMul();
        if (!right) return null;
        left = { kind: 'add', left, right };
      } else if (next?.kind === 'minus') {
        consume();
        const right = parseMul();
        if (!right) return null;
        left = { kind: 'sub', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseMul(): ExprNode | null {
    let left = parseUnary();
    if (!left) return null;
    while (true) {
      const next = peek();
      if (next?.kind === 'mul') {
        consume();
        const right = parseUnary();
        if (!right) return null;
        left = { kind: 'mul', left, right };
      } else if (canStartImplicitFactor(next)) {
        // Disallow implicit `num num` (which never occurs after tokenizer merges digits,
        // unless separated by whitespace like "2 3", which should be rejected as ambiguous).
        if (left.kind === 'num' && next?.kind === 'num') {
          return null;
        }
        const right = parsePower();
        if (!right) return null;
        left = { kind: 'mul', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): ExprNode | null {
    const next = peek();
    if (next?.kind === 'plus') {
      consume();
      return parseUnary();
    }
    if (next?.kind === 'minus') {
      consume();
      const inner = parseUnary();
      if (!inner) return null;
      return { kind: 'neg', inner };
    }
    return parsePower();
  }

  function parsePower(): ExprNode | null {
    let base = parsePrimary();
    if (!base) return null;
    const next = peek();
    if (next?.kind === 'caret') {
      consume();
      const expTok = peek();
      if (expTok?.kind !== 'num') return null;
      consume();
      if (expTok.value < 0 || expTok.value > MAX_EXPONENT) return null;
      base = { kind: 'pow', base, exponent: expTok.value };
    } else if (next?.kind === 'sup') {
      consume();
      base = { kind: 'pow', base, exponent: next.exponent };
    }
    return base;
  }

  function parsePrimary(): ExprNode | null {
    const tok = peek();
    if (!tok) return null;
    if (tok.kind === 'num') {
      consume();
      return { kind: 'num', value: tok.value };
    }
    if (tok.kind === 'var') {
      consume();
      return { kind: 'var', name: tok.name };
    }
    if (tok.kind === 'lparen') {
      consume();
      const inner = parseAddSub();
      if (!inner) return null;
      if (peek()?.kind !== 'rparen') return null;
      consume();
      return inner;
    }
    return null;
  }

  const root = parseAddSub();
  if (!root || pos !== tokens.length) return null;
  return root;
}

function evalNode(node: ExprNode): SparsePoly | null {
  switch (node.kind) {
    case 'num':
      return polyConst(node.value);
    case 'var':
      return polyVar(node.name);
    case 'neg': {
      const inner = evalNode(node.inner);
      return inner ? polyNeg(inner) : null;
    }
    case 'add': {
      const l = evalNode(node.left);
      const r = evalNode(node.right);
      return l && r ? polyAdd(l, r) : null;
    }
    case 'sub': {
      const l = evalNode(node.left);
      const r = evalNode(node.right);
      return l && r ? polySub(l, r) : null;
    }
    case 'mul': {
      const l = evalNode(node.left);
      const r = evalNode(node.right);
      return l && r ? polyMul(l, r) : null;
    }
    case 'pow': {
      const b = evalNode(node.base);
      return b ? polyPow(b, node.exponent) : null;
    }
  }
}

export function parsePolynomial(expr: string): SparsePoly | null {
  const tokens = tokenize(expr);
  if (!tokens) return null;
  const ast = parseTokens(tokens);
  if (!ast) return null;
  return evalNode(ast);
}

/**
 * Collects top-level multiplicative factors from an expression AST, expanding
 * positive integer powers `(F)^k` into `k` copies of `F` and stripping outer unary negation.
 */
function collectTopLevelFactors(node: ExprNode): ExprNode[] {
  switch (node.kind) {
    case 'mul':
      return [...collectTopLevelFactors(node.left), ...collectTopLevelFactors(node.right)];
    case 'neg':
      return collectTopLevelFactors(node.inner);
    case 'pow': {
      if (node.exponent === 0) return [{ kind: 'num', value: 1 }];
      const innerFactors = collectTopLevelFactors(node.base);
      const out: ExprNode[] = [];
      for (let i = 0; i < node.exponent; i++) {
        out.push(...innerFactors);
      }
      return out;
    }
    default:
      return [node];
  }
}

function sameNumberArray(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export interface FactoredEvalResult {
  buffer: string;
  validSyntax: boolean;
  matched: boolean;
}

export function evaluateFactoredAnswer(
  rawInput: string,
  expectation: FactorExpectation,
): FactoredEvalResult {
  const buffer = sanitizeAlgebraInput(rawInput);
  if (buffer.trim().length === 0) {
    return { buffer, validSyntax: false, matched: false };
  }

  const tokens = tokenize(buffer);
  if (!tokens || tokens.length === 0) {
    return { buffer, validSyntax: false, matched: false };
  }

  const ast = parseTokens(tokens);
  if (!ast) {
    return { buffer, validSyntax: false, matched: false };
  }

  const userPoly = evalNode(ast);
  if (!userPoly) {
    return { buffer, validSyntax: false, matched: false };
  }

  const targetPoly = parsePolynomial(expectation.expandedTarget);
  if (!targetPoly) {
    return { buffer, validSyntax: true, matched: false };
  }

  if (!polyEquals(userPoly, targetPoly)) {
    return { buffer, validSyntax: true, matched: false };
  }

  const factorNodes = collectTopLevelFactors(ast);

  if (expectation.kind === 'integer-product') {
    const minFactors = expectation.minIntegerFactors ?? 2;
    const intFactors: number[] = [];
    for (const fNode of factorNodes) {
      const fPoly = evalNode(fNode);
      if (!fPoly) return { buffer, validSyntax: false, matched: false };
      const cVal = polyConstantValue(fPoly);
      if (cVal === null) {
        return { buffer, validSyntax: true, matched: false };
      }
      const absVal = Math.abs(cVal);
      if (absVal <= 1) {
        // Reject trivial 1 * N factorizations
        return { buffer, validSyntax: true, matched: false };
      }
      intFactors.push(absVal);
    }
    return {
      buffer,
      validSyntax: true,
      matched: intFactors.length >= minFactors,
    };
  }

  // Polynomial factorization completeness check
  const nonConstantDegrees: number[] = [];
  for (const fNode of factorNodes) {
    const fPoly = evalNode(fNode);
    if (!fPoly) return { buffer, validSyntax: false, matched: false };

    if (fPoly.size === 0) {
      return { buffer, validSyntax: true, matched: false };
    }

    if (fPoly.size === 1) {
      // Single monomial factor c * x^a * y^b: contributes (a + b) linear variable factors
      const firstKey = fPoly.keys().next().value;
      if (firstKey !== undefined) {
        const [ex, ey] = parseKey(firstKey);
        for (let i = 0; i < ex + ey; i++) {
          nonConstantDegrees.push(1);
        }
      }
      continue;
    }

    // Multi-term polynomial factor (>= 2 terms):
    // 1. Must not retain an unextracted common variable factor x or y.
    if (hasCommonVariableDivisor(fPoly)) {
      return { buffer, validSyntax: true, matched: false };
    }
    // 2. Must not retain an unextracted integer GCF > 1.
    if (polyContentGcd(fPoly) > 1) {
      return { buffer, validSyntax: true, matched: false };
    }

    nonConstantDegrees.push(polyTotalDegree(fPoly));
  }

  nonConstantDegrees.sort((a, b) => a - b);
  const expectedSorted = [...expectation.expectedFactorDegrees].sort((a, b) => a - b);

  return {
    buffer,
    validSyntax: true,
    matched: sameNumberArray(nonConstantDegrees, expectedSorted),
  };
}
