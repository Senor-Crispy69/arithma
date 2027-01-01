import katex from 'katex';
import { useMemo } from 'react';
import {
  isPureMathExpression,
  tokenizeMathText,
  toLatexFormula,
} from '../engine/latex';

function renderLatexHtml(latex: string): string {
  return katex.renderToString(latex, {
    output: 'html',
    throwOnError: false,
    strict: false,
  });
}

export function MathTex({
  latex,
  raw,
  className = '',
}: {
  latex: string;
  raw: string;
  className?: string;
}) {
  const html = useMemo(() => renderLatexHtml(latex), [latex]);
  return (
    <span className={`math-tex ${className}`.trim()}>
      <span className="sr-only">{raw}</span>
      <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
    </span>
  );
}

/**
 * Renders a standalone formula or identity with KaTeX when purely mathematical
 * (or when an explicit LaTeX string is provided), otherwise inline math tokens.
 */
export function MathFormula({
  text,
  latex,
  className = '',
}: {
  text: string;
  latex?: string;
  className?: string;
}) {
  if (latex) {
    return (
      <MathTex
        latex={latex}
        raw={text}
        className={`math-formula ${className}`.trim()}
      />
    );
  }
  if (isPureMathExpression(text)) {
    return (
      <MathTex
        latex={toLatexFormula(text)}
        raw={text}
        className={`math-formula ${className}`.trim()}
      />
    );
  }
  return <MathText text={text} className={className} />;
}

/**
 * Renders prose mixed with inline equations/expressions using KaTeX.
 */
export function MathText({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  const tokens = useMemo(() => tokenizeMathText(text), [text]);
  if (tokens.length === 1 && tokens[0]!.kind === 'text') {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }
  return (
    <span className={className || undefined}>
      {tokens.map((tok, i) =>
        tok.kind === 'math' && tok.latex ? (
          <MathTex key={i} latex={tok.latex} raw={tok.value} />
        ) : (
          <span key={i}>{tok.value}</span>
        ),
      )}
    </span>
  );
}

/**
 * Renders active prompt equations using LaTeX Computer Modern typography while
 * keeping textContent byte-for-byte identical for tests, screen readers, and copy-paste.
 */
export function MathPrompt({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  const parts = useMemo(() => text.split(/([xyabn])/), [text]);
  const hasVars = /[xyabn]/.test(text);
  if (!hasVars) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }
  return (
    <span className={className || undefined}>
      {parts.map((part, i) =>
        /^[xyabn]$/.test(part) ? (
          <var key={i} className="math-var">
            {part}
          </var>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </span>
  );
}
