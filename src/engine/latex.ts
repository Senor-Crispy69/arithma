export interface MathToken {
  kind: 'text' | 'math';
  value: string;
  latex?: string;
}

const PROSE_WORD_ALLOWLIST = new Set([
  'mod',
  'lcm',
  'gcd',
  'avg',
  'final',
  'net',
  'area',
  'soap',
  'per',
  'min',
  'max',
  'sin',
  'cos',
  'tan',
  'log',
]);

const SUBSCRIPT_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  'ₙ': 'n',
  '₋': '-',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
};

function convertScripts(input: string): string {
  // Replace runs of unicode superscripts -> ^{...}
  let out = input.replace(/[⁰¹²³⁴]+/g, (m) => {
    const body = [...m].map((ch) => SUPERSCRIPT_MAP[ch] ?? ch).join('');
    return `^{${body}}`;
  });
  // Replace runs of unicode subscripts -> _{...}
  out = out.replace(/[₀₁₂₃₄₅₆₇₈₉ₙ₋]+/g, (m) => {
    const body = [...m].map((ch) => SUBSCRIPT_MAP[ch] ?? ch).join('');
    return `_{${body}}`;
  });
  // Convert named underscore subscripts like v_avg, A_final, a_20
  out = out.replace(/([A-Za-z])_([A-Za-z0-9]+)/g, (_m, base: string, sub: string) => {
    if (sub.length > 1 && /^[a-z]+$/i.test(sub)) {
      return `${base}_{\\text{${sub}}}`;
    }
    return `${base}_{${sub}}`;
  });
  return out;
}

/**
 * Pure converter from Arithma's Unicode mathematical notation to KaTeX-compatible LaTeX.
 * Never imports React, DOM, or KaTeX.
 */
export function toLatexFormula(raw: string): string {
  let s = raw.trim();
  if (!s) return '';

  // Normalize square roots √(...) or √[...] or √digits
  s = s.replace(/√\[([^\]]+)\]/g, '\\sqrt{[$1]}');
  s = s.replace(/√\(([^()]+)\)/g, '\\sqrt{$1}');
  s = s.replace(/√([A-Za-z0-9]+)/g, '\\sqrt{$1}');

  // Normalize floors ⌊x⌋
  s = s.replace(/⌊([^⌋]+)⌋/g, '\\lfloor $1 \\rfloor');

  // Normalize scripts before replacing operators
  s = convertScripts(s);

  // Convert standalone word math helpers
  s = s.replace(/\bLCM\b/g, '\\operatorname{LCM}');
  s = s.replace(/\bgcd\b/g, '\\gcd');
  s = s.replace(/\bArea\b/g, '\\operatorname{Area}');
  s = s.replace(/\bmod\b/g, '\\bmod');

  // Convert operators and punctuation
  s = s
    .replace(/;\s{2,}/g, ';\\quad ')
    .replace(/÷/g, ' \\div ')
    .replace(/×/g, ' \\times ')
    .replace(/−/g, '-')
    .replace(/±/g, '\\pm ')
    .replace(/∓/g, '\\mp ')
    .replace(/·/g, ' \\cdot ')
    .replace(/→/g, ' \\to ')
    .replace(/⇒/g, ' \\Rightarrow ')
    .replace(/⇔/g, ' \\Leftrightarrow ')
    .replace(/≥/g, ' \\ge ')
    .replace(/≤/g, ' \\le ')
    .replace(/≡/g, ' \\equiv ')
    .replace(/∩/g, ' \\cap ')
    .replace(/Σ/g, '\\sum ')
    .replace(/△/g, '\\triangle ')
    .replace(/…/g, '\\ldots ')
    .replace(/\*/g, ' \\cdot ')
    .replace(/%/g, '\\%')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return s;
}

/**
 * Returns true when `raw` is purely mathematical notation rather than an English sentence.
 */
export function isPureMathExpression(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  // Require at least one math symbol/operator/script/relation/fraction
  if (!/[+−×÷=²³⁴^·→⇒⇔≥≤≡√±∓Σ△⌊⌋/()]/.test(trimmed)) {
    return false;
  }
  const words = trimmed.match(/[A-Za-z]{3,}/g) ?? [];
  for (const word of words) {
    if (!PROSE_WORD_ALLOWLIST.has(word.toLowerCase())) {
      return false;
    }
  }
  return true;
}

const MATH_TOKEN_CHAR_CLASS = /[0-9A-Za-z+−×÷=±∓·²³⁴⁰¹₀₁₂₃₄₅₆₇₈₉ₙ₋^_√Σ△⌊⌋()[\]/%.,*<>|≥≤≡∩…−-]/;
const HAS_MATH_SIGNAL = /[+−×÷=±∓²³⁴⁰¹₀₁₂₃₄₅₆₇₈₉ₙ₋^√Σ△⌊⌋·≥≤≡∩*→⇒⇔]/;

function isWordBoundary(text: string, idx: number): boolean {
  if (idx < 0 || idx >= text.length) return true;
  return /[\s:;!?'"“”‘’]/.test(text[idx]!);
}

function isMathCandidate(candidate: string): boolean {
  const s = candidate.trim();
  if (!s) return false;
  if (HAS_MATH_SIGNAL.test(s)) return true;
  // Match fractions like 1/2, m/n, (a+b)/c, 12/30 (avoid plain prose pairs like Q1/Q10 handled safely)
  if (/^[0-9A-Za-z()]+[/][0-9A-Za-z()]+$/.test(s) && !/^[A-Za-z]{3,}\/[A-Za-z]{3,}$/.test(s)) {
    return true;
  }
  // Match C(n,k) or d(36)
  if (/^[Cd]\([^)]+\)$/.test(s)) {
    return true;
  }
  return false;
}

/**
 * Splits mixed English + inline math prose (hints, worked steps, AMC word problems)
 * into plain text spans and KaTeX-rendered math segments.
 */
export function tokenizeMathText(text: string): MathToken[] {
  if (!text) return [];
  if (!/[+−×÷=±∓²³⁴⁰¹₀₁₂₃₄₅₆₇₈₉ₙ₋^√Σ△⌊⌋·≥≤≡∩*/→⇒⇔]/.test(text) && !/[Cd]\([^)]+\)/.test(text)) {
    return [{ kind: 'text', value: text }];
  }

  const tokens: MathToken[] = [];
  let cursor = 0;

  // Match contiguous inline math expressions bounded carefully so English words remain prose.
  const exprRe =
    /(?:⌊[^⌋]+⌋|√\([^()]+\)|√\[[^\]]+\]|√[A-Za-z0-9]+|[Cd]\([^)]+\)|[0-9A-Za-z(²³⁴⁰¹₀₁₂₃₄₅₆₇₈₉ₙ₋][0-9A-Za-z+−×÷=±∓·²³⁴⁰¹₀₁₂₃₄₅₆₇₈₉ₙ₋^_√Σ△()/*<>|≥≤≡∩…%.,-]*)/g;

  const isMathGlue = (segment: string): boolean =>
    /^\s*(?:[+−×÷=±∓·→⇒⇔≥≤≡∩−-]|mod)\s*$/.test(segment);

  const rawMatches: { start: number; end: number; value: string }[] = [];
  let match: RegExpExecArray | null;
  while ((match = exprRe.exec(text)) !== null) {
    const start = match.index;
    let value = match[0];
    let end = start + value.length;

    // Trim trailing sentence punctuation (period, comma, colon, unmatched close paren)
    while (value.length > 0 && /[.,;:!?]/.test(value[value.length - 1]!)) {
      if (value.endsWith('…')) break;
      value = value.slice(0, -1);
      end -= 1;
    }
    while (value.endsWith(')')) {
      const opens = (value.match(/\(/g) ?? []).length;
      const closes = (value.match(/\)/g) ?? []).length;
      if (closes > opens) {
        value = value.slice(0, -1);
        end -= 1;
      } else {
        break;
      }
    }
    while (value.startsWith('(')) {
      const opens = (value.match(/\(/g) ?? []).length;
      const closes = (value.match(/\)/g) ?? []).length;
      if (opens > closes) {
        value = value.slice(1);
      } else {
        break;
      }
    }

    const trimStart = end - value.length;
    if (!value) continue;
    // Skip hyphenated English words like "two-digit", "right-triangle", "Q1–10"
    if (/^[A-Za-z]+-[A-Za-z]+$/.test(value)) continue;
    if (!MATH_TOKEN_CHAR_CLASS.test(value[0]!)) continue;
    if (!isWordBoundary(text, trimStart - 1) && text[trimStart - 1] !== '(') continue;
    if (rawMatches.length > 0) {
      const prev = rawMatches[rawMatches.length - 1]!;
      const between = text.slice(prev.end, trimStart);
      if (isMathGlue(between)) {
        prev.end = end;
        prev.value = text.slice(prev.start, end);
        continue;
      }
      // Join simple spaced equations like "435 ÷ 5" or "6 + 3 = 9"
      if (
        between === ' ' &&
        (isMathCandidate(prev.value) || /^[0-9A-Za-z()²³⁴₀₁₂₃₄₅₆₇₈₉ₙ₋]+$/.test(prev.value)) &&
        /^[+−×÷=±∓·→⇒⇔≥≤≡∩]/.test(value)
      ) {
        prev.end = end;
        prev.value = text.slice(prev.start, end);
        continue;
      }
      if (
        between === ' ' &&
        /[+−×÷=±∓·→⇒⇔≥≤≡∩]$/.test(prev.value) &&
        /^[0-9A-Za-z(√⌊Σ△²³⁴₀₁₂₃₄₅₆₇₈₉ₙ₋]/.test(value)
      ) {
        prev.end = end;
        prev.value = text.slice(prev.start, end);
        continue;
      }
    }
    rawMatches.push({ start: trimStart, end, value });
  }

  for (const m of rawMatches) {
    // Reject spans containing long English prose words (except allowlisted math keywords)
    const words = m.value.match(/[A-Za-z]{3,}/g) ?? [];
    if (words.some((w) => !PROSE_WORD_ALLOWLIST.has(w.toLowerCase()))) continue;
    if (!isMathCandidate(m.value)) continue;

    if (m.start > cursor) {
      tokens.push({ kind: 'text', value: text.slice(cursor, m.start) });
    }
    tokens.push({
      kind: 'math',
      value: m.value,
      latex: toLatexFormula(m.value),
    });
    cursor = m.end;
  }

  if (cursor < text.length) {
    tokens.push({ kind: 'text', value: text.slice(cursor) });
  }

  return tokens;
}
