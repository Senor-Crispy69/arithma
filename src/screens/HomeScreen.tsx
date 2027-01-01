import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { Icon } from '../components/Icon';
import { MathFormula, MathPrompt, MathText } from '../components/MathText';
import { BOARD_DURATIONS, PROTOCOLS } from '../engine/community';
import { createRng } from '../engine/rng';
import { computeStreaks, toLocalDateKey } from '../engine/scoring';
import { generateSprintProblem, SPRINT_PRESETS } from '../engine/sprint';
import {
  ALL_TRICKS,
  TRICKS_BY_FAMILY,
  TRICKS_BY_ID,
  TRICK_FAMILIES,
  TRICK_FAMILIES_BY_ID,
} from '../engine/tricks';
import type { SessionMode, SprintConfig, TrickId } from '../engine/types';
import type { DrillTarget } from '../engine/weakness';
import { levelProgress, lifetimeXp } from '../engine/xp';
import type { ScreenId } from '../hooks/useHashRoute';
import { useArithmaStore } from '../state/store';
import { isKeyboardNavigating } from '../utils/inputModality';

interface HomeScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onStart: (target: DrillTarget) => void;
  reduced: boolean;
}

type CssVars = CSSProperties & Record<`--${string}`, string | number>;


const GLYPHS = ['+', '−', '×', '÷', '=', '²', '7', '3', '9', '4', '%', '√', '1', '0', '5', '8'];
const FLOATERS = (() => {
  const rng = createRng(1729);
  return Array.from({ length: 34 }, (_, i) => ({
    glyph: GLYPHS[i % GLYPHS.length] ?? '+',
    left: rng() * 100,
    top: rng() * 100,
    size: 1.05 + rng() * 3,
    dur: 9 + rng() * 12,
    delay: -rng() * 20,
    dx: (rng() - 0.5) * 90,
    dy: (rng() - 0.5) * 110,
    rot: (rng() - 0.5) * 56,
    o: 0.08 + rng() * 0.13,
  }));
})();

function useInView<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return [ref, visible];
}

function Reveal({
  children,
  delay = 0,
  className = '',
  reduced,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  reduced: boolean;
}) {
  const [ref, visible] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`lp-reveal ${visible || reduced ? 'is-visible' : ''} ${className}`}
      style={{ '--delay': `${delay}s` } as CssVars}
    >
      {children}
    </div>
  );
}

function CountUp({
  to,
  suffix = '',
  reduced,
  onScroll = false,
}: {
  to: number;
  suffix?: string;
  reduced: boolean;
  onScroll?: boolean;
}) {
  const [ref, visible] = useInView<HTMLSpanElement>();
  const active = !onScroll || visible;
  const [value, setValue] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!active) return;
    if (reduced || to === 0) {
      setValue(to);
      return;
    }
    const start = performance.now();
    const duration = onScroll ? 1200 : 700;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(Math.round(to * (1 - Math.pow(1 - t, 4))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, to, reduced, onScroll]);
  return (
    <b ref={ref} className="tabular-nums">
      {reduced || to === 0 ? to : value}
      {suffix}
    </b>
  );
}

/* ---------- Hero LiveDemo: animated studio cockpit card ---------- */
const DEMO_KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '·', '0', '⌫'] as const;

interface DemoItem {
  display: string;
  answer: string;
  badge: string;
  label: string;
  hint: string;
}

function LiveDemo({
  config,
  mode,
  reduced,
}: {
  config: SprintConfig;
  mode: SessionMode;
  reduced: boolean;
}) {
  const minimal = useArithmaStore().state.prefs.studio.landing === 'minimal';
  const items = useMemo<readonly DemoItem[]>(() => {
    if (mode === 'sprint') {
      const rng = createRng(929);
      return Array.from({ length: 12 }, () => {
        const p = generateSprintProblem(config, rng);
        return {
          display: p.display,
          answer: String(p.answer),
          badge: `Sprint · ${config.durationSeconds}s`,
          label: 'Zero-Enter auto-submit',
          hint: 'Solves the instant the final digit matches.',
        };
      });
    }
    if (mode === 'practice') {
      const rng = createRng(20261217);
      return Array.from({ length: 12 }, (_, i) => {
        const trick = ALL_TRICKS[(i * 3) % ALL_TRICKS.length] ?? ALL_TRICKS[0]!;
        const p = trick.generate(rng);
        return {
          display: p.display,
          answer: String(p.answer),
          badge: `${TRICK_FAMILIES_BY_ID[p.familyId].operationSymbol} ${TRICK_FAMILIES_BY_ID[p.familyId].title}`,
          label: trick.title,
          hint: p.hintSteps[0] ?? trick.cue,
        };
      });
    }
    if (mode === 'carry') {
      return [
        { display: '68 + 57', answer: '125', badge: 'Carry · Split-Beat', label: 'Anchor + Bump', hint: '68 + 50 = 118, then 118 + 7 = 125.' },
        { display: '87 + 48', answer: '135', badge: 'Carry · Ghost +1', label: 'Double-digit carry', hint: '87 + 40 = 127, then 127 + 8 = 135.' },
        { display: '296 + 47', answer: '343', badge: 'Carry · Ripple Nine', label: 'Carry chain', hint: '296 + 4 = 300, then + 43 = 343.' },
      ];
    }
    if (mode === 'factoring') {
      return [
        { display: 'x² − 9', answer: '(x+3)(x-3)', badge: 'Factoring · Z[x,y]', label: 'Difference of squares', hint: 'Match a² − b² = (a + b)(a − b).' },
        { display: 'x² + 5x + 6', answer: '(x+2)(x+3)', badge: 'Factoring · Early', label: 'Monic quadratic', hint: 'Find p, q with p·q = 6 and p + q = 5.' },
        { display: 'x³ − 8', answer: '(x-2)(x^2+2x+4)', badge: 'Factoring · Mid', label: 'Difference of cubes', hint: 'Use a³ − b³ = (a − b)(a² + ab + b²).' },
      ];
    }
    return [
      { display: '20% of 85', answer: '17', badge: 'AMC · Q1–10', label: 'Mixtures & percents', hint: '10% is 8.5, so 20% is 17.' },
      { display: '3² + 4²', answer: '25', badge: 'AMC · Q1–10', label: 'Geometry word sets', hint: 'Classic (3, 4, 5) Pythagorean triple.' },
      { display: '1 + 2 + … + 12', answer: '78', badge: 'AMC · Q11–18', label: 'Sequences & series', hint: 'Gauss sum n(n+1)/2 = 12×13/2 = 78.' },
    ];
  }, [config, mode]);

  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(0);
  const [paused, setPaused] = useState(false);
  const item = items[step % items.length]!;
  const isComplete = reduced || typed >= item.answer.length;
  const shown = isComplete ? item.answer : item.answer.slice(0, typed);
  const lastKey = !isComplete && typed > 0 ? item.answer[typed - 1] ?? null : null;

  useEffect(() => {
    setStep(0);
    setTyped(0);
  }, [mode, config]);

  useEffect(() => {
    if (reduced || paused) return;
    const delay = isComplete ? 2100 : typed === 0 ? 1800 : 245;
    const timer = window.setTimeout(() => {
      if (isComplete) {
        setTyped(0);
        setStep((s) => s + 1);
      } else {
        setTyped((t) => t + 1);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [reduced, paused, isComplete, typed]);

  if (minimal) {
    const slots = Math.max(2, item.answer.length);
    const symbols = item.display.split(/([+−×÷])/);
    const columns = slots + item.display.length + 4;
    return (
      <div className="preview-area" data-testid="live-demo">
        <button type="button" className="demo-control" aria-pressed={paused} disabled={reduced}
          onClick={() => setPaused(p => !p)}
          aria-label={reduced ? 'Example problem' : paused ? 'Resume live preview' : 'Pause live preview'}>
          <span className="equalizer" data-play={!(reduced || paused)} aria-hidden="true"><i/><i/><i/></span>
          {reduced ? 'Preview' : paused ? 'Paused' : 'Live preview'}
        </button>
        <div className="demo-equation" aria-hidden="true"
          style={{ fontSize: 'min(1em, ' + (148 / columns) + 'vw, ' + (110 / columns) + 'rem)' }}>
          <span>{symbols.map((part, i) => <span className={i % 2 ? 'text-accent' : ''} key={i}>{part}</span>)}</span>
          <span className="font-normal text-muted">=</span>
          <span className="demo-answer" style={{width: slots + 'ch'}}>
            {shown}
            {!isComplete && <span className={paused ? 'demo-caret' : 'demo-caret lp-caret'}/>}
          </span>
        </div>
        <p className="sr-only">Example problem. {item.display} equals {item.answer}.</p>
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-2xl" data-testid="live-demo">
      <div className="lp-glow pointer-events-none absolute -inset-8 -z-10 rounded-full" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        {/* Window chrome */}
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-warn/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
          </div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-muted">
            {PROTOCOLS[mode]} · live
          </span>
          <button
            type="button"
            aria-pressed={paused}
            disabled={reduced}
            onClick={() => setPaused((p) => !p)}
            aria-label={reduced ? 'Example problem' : paused ? 'Resume live preview' : 'Pause live preview'}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-2 py-0.5 font-mono text-[11px] font-medium text-text hover:border-accent disabled:opacity-60"
          >
            <span className="equalizer" data-play={!(reduced || paused)} aria-hidden="true">
              <i /><i /><i />
            </span>
            {reduced ? 'Preview' : paused ? 'Paused' : 'Pause'}
          </button>
        </div>

        <div className="h-[3px] w-full bg-surface-2" aria-hidden="true">
          <div
            key={`${mode}-${step}-${paused}`}
            className={reduced || paused ? 'h-full w-3/5 bg-accent' : 'lp-timer h-full w-full bg-accent'}
          />
        </div>

        <div className="grid gap-4 p-5 sm:gap-5 sm:p-6">
          <div className="flex min-h-7 items-center justify-between gap-3">
            <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] text-muted">
              {item.badge}
            </span>
            {isComplete ? (
              <span key={`ok-${mode}-${step}`} className="lp-pop truncate text-xs font-semibold text-success">
                ✓ {item.label}
              </span>
            ) : (
              <span className="text-xs italic text-muted">Auto-submits on match</span>
            )}
          </div>

          <div
            key={`eq-${mode}-${step}`}
            aria-hidden="true"
            className="lp-pop text-center font-mono text-[clamp(1.75rem,3.4vw,3.1rem)] font-bold tracking-tight tabular-nums text-text"
          >
            {item.display}
          </div>

          <div
            key={`ans-${mode}-${step}-${isComplete}`}
            aria-hidden="true"
            className={`mx-auto flex h-14 w-full max-w-sm items-center justify-center rounded-xl border-2 bg-bg px-3 font-mono font-bold tabular-nums ${
              item.answer.length > 9 ? 'text-xl' : 'text-3xl'
            } ${isComplete ? 'lp-solved border-success text-success' : 'border-accent text-text'}`}
          >
            <span>{shown}</span>
            {!isComplete && <span className="lp-caret ml-0.5 inline-block h-7 w-[3px] bg-accent" />}
          </div>

          <p className="min-h-8 text-center text-xs text-muted">
            {isComplete ? item.hint : 'Type the answer — no Enter key needed.'}
          </p>

          <div className="mx-auto grid w-full max-w-xs grid-cols-3 gap-1.5" aria-hidden="true">
            {DEMO_KEYPAD.map((k) => {
              const active = !isComplete && lastKey === k;
              return (
                <span
                  key={`${k}-${active ? typed : 'idle'}`}
                  className={`flex h-8 items-center justify-center rounded-md border font-mono text-sm ${
                    active
                      ? 'lp-pop border-accent bg-accent text-accent-fg'
                      : 'border-border bg-surface-2 text-muted'
                  }`}
                >
                  {k}
                </span>
              );
            })}
          </div>
          <p className="sr-only">
            Example problem. {item.display} equals {item.answer}.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------- Step-by-step trick walkthrough ---------- */
const SHOWCASE: readonly TrickId[] = [
  'mul-same-tens-ones-sum-10',
  'sq-ending-in-5',
  'mul-by-11',
  'sub-from-power-of-ten',
  'mul-difference-of-squares',
  'div-by-25',
  'div-by-125',
  'div-by-37-repdigit',
];

function Walkthrough({ reduced }: { reduced: boolean }) {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const trick = TRICKS_BY_ID[SHOWCASE[index % SHOWCASE.length] ?? 'mul-by-11'];
  const example = trick.workedExamples[0];
  const total = example.steps.length;
  const shownSteps = reduced ? total : Math.min(step, total);
  const showAnswer = reduced || step > total;

  useEffect(() => {
    if (reduced) return;
    const t = window.setTimeout(
      () => {
        if (step < total + 1) {
          setStep((s) => s + 1);
        } else {
          setStep(0);
          setIndex((i) => (i + 1) % SHOWCASE.length);
        }
      },
      step === 0 ? 900 : step > total ? 2400 : 1400,
    );
    return () => window.clearTimeout(t);
  }, [step, total, reduced]);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-widest text-accent">
          {TRICK_FAMILIES_BY_ID[trick.familyId].title}
        </span>
        <div className="flex gap-1.5" role="group" aria-label="Choose walkthrough trick">
          {SHOWCASE.map((id, i) => {
            const active = i === index % SHOWCASE.length;
            return (
              <button
                key={id}
                type="button"
                aria-label={TRICKS_BY_ID[id].title}
                aria-pressed={active}
                onClick={() => {
                  setIndex(i);
                  setStep(reduced ? TRICKS_BY_ID[id].workedExamples[0].steps.length + 1 : 1);
                }}
                className={`h-2 rounded-full ${active ? 'w-7 bg-accent' : 'w-2 bg-border hover:bg-muted'}`}
              />
            );
          })}
        </div>
      </div>

      <h3 key={trick.id} className="lp-step mt-3 text-xl font-bold text-text sm:text-2xl">
        {trick.title}
      </h3>
      <p className="mt-1 font-mono text-xs text-muted">
        <MathFormula text={trick.shortFormula} latex={trick.latexFormula} />
      </p>

      <div className="mt-6 font-mono text-3xl font-bold tabular-nums text-text sm:text-4xl">
        <MathPrompt text={example.display} /> ={' '}
        <span
          className={`inline-block transition-all duration-300 ${
            showAnswer ? 'translate-y-0 text-accent opacity-100' : 'translate-y-2 opacity-0'
          }`}
        >
          {example.answer}
        </span>
      </div>

      <ol className="mt-6 flex-1 space-y-3">
        {example.steps.slice(0, shownSteps).map((s, i) => (
          <li key={`${trick.id}-${i}`} className="lp-step flex gap-3 text-sm text-text">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-[11px] font-bold text-accent-fg">
              {i + 1}
            </span>
            <span className="pt-0.5"><MathText text={s} /></span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-muted">
        <span className="font-semibold text-text">When to use:</span> {trick.cue}
      </p>
    </div>
  );
}

/* ---------- Animated mini illustrations for mode cards ---------- */
function TimerArt() {
  const len = 2 * Math.PI * 34;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      <circle cx="50" cy="50" r="34" fill="none" stroke="var(--border)" strokeWidth="6" />
      <circle
        cx="50"
        cy="50"
        r="34"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={len}
        className="lp-ring"
        style={{ '--len': len, transform: 'rotate(-90deg)', transformOrigin: '50% 50%' } as CssVars}
      />
      <g className="lp-spin-slow" style={{ transformOrigin: '50% 50%' }}>
        <line x1="50" y1="50" x2="50" y2="24" stroke="var(--text)" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="50" cy="50" r="4" fill="var(--text)" />
    </svg>
  );
}

function CardsArt() {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <g
          key={i}
          className="lp-float"
          style={
            {
              '--dur': `${5 + i}s`,
              '--delay': `${-i}s`,
              '--dx': '0px',
              '--dy': `${-6 - i * 2}px`,
              '--rot': `${(i - 1) * 4}deg`,
              '--o': 1,
            } as CssVars
          }
        >
          <rect
            x={18 + i * 8}
            y={22 + i * 10}
            width="52"
            height="40"
            rx="6"
            fill="var(--surface)"
            stroke={i === 2 ? 'var(--accent)' : 'var(--border)'}
            strokeWidth="2.5"
          />
          <rect x={25 + i * 8} y={31 + i * 10} width="24" height="4" rx="2" fill={i === 2 ? 'var(--accent)' : 'var(--muted)'} />
          <rect x={25 + i * 8} y={40 + i * 10} width="36" height="3" rx="1.5" fill="var(--border)" />
        </g>
      ))}
    </svg>
  );
}

function MasteryArt() {
  const len = 2 * Math.PI * 20;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <rect
          key={i}
          x={14 + i * 15}
          y="58"
          width="10"
          height="30"
          rx="2"
          fill="var(--accent)"
          opacity={0.35 + i * 0.13}
          className="lp-bar"
          style={{ '--delay': `${i * 0.25}s`, transformBox: 'fill-box' } as CssVars}
        />
      ))}
      <circle cx="50" cy="30" r="20" fill="none" stroke="var(--border)" strokeWidth="5" />
      <circle
        cx="50"
        cy="30"
        r="20"
        fill="none"
        stroke="var(--success)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={len}
        className="lp-ring"
        style={{ '--len': len, transform: 'rotate(-90deg)', transformOrigin: '50px 30px' } as CssVars}
      />
    </svg>
  );
}

function HeatmapArt() {
  const cells = useMemo(() => {
    const rng = createRng(52);
    return Array.from({ length: 7 * 12 }, (_, i) => ({
      x: (i % 12) * 7.6 + 5,
      y: Math.floor(i / 12) * 12 + 10,
      o: 0.25 + rng() * 0.75,
      d: ((i % 12) + Math.floor(i / 12)) * 0.1,
    }));
  }, []);
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      {cells.map((c, i) => (
        <rect
          key={i}
          x={c.x}
          y={c.y}
          width="6"
          height="9"
          rx="1.5"
          fill="var(--accent)"
          className="lp-cell"
          style={{ '--o': c.o, '--delay': `${c.d}s` } as CssVars}
        />
      ))}
    </svg>
  );
}

const MODES: readonly {
  id: ScreenId;
  key: string;
  title: string;
  body: string;
  art: () => ReactNode;
}[] = [
  {
    id: 'sprint',
    key: '1',
    title: 'Timed Sprints',
    body: '30s to 300s of + − × ÷ with instant auto-submit, personal bests per config, and slowest-operation diagnostics.',
    art: () => <TimerArt />,
  },
  {
    id: 'library',
    key: '2',
    title: 'Trick Library',
    body: `${ALL_TRICKS.length} genuine shortcuts across 6 families — each with a recognition cue, formula, worked examples, and fresh samples.`,
    art: () => <CardsArt />,
  },
  {
    id: 'practice',
    key: '3',
    title: 'Adaptive Practice',
    body: 'The trick name stays hidden until solved. Progressive hints, reveal cards, and 0–100% mastery adapt what comes next.',
    art: () => <MasteryArt />,
  },
  {
    id: 'carry',
    key: '4',
    title: 'Carry Ladder',
    body: '100% real carries across 5 rungs — split-beat micro-steps fade into a +1 ghost cue and then raw recall.',
    art: () => <MasteryArt />,
  },
  {
    id: 'factoring',
    key: '5',
    title: 'Symbolic Factoring',
    body: 'Quadratics, cubes, SFFT, and Sophie Germain quartics parsed in Z[x, y] on every keystroke with auto-submit.',
    art: () => <CardsArt />,
  },
  {
    id: 'amc',
    key: '6',
    title: 'AMC 10/12 Word Sets',
    body: 'Parametric Q1–10, Q11–18, and Q19–25 contest problems across 6 archetypes with strategy hints and integer auto-submit.',
    art: () => <TimerArt />,
  },
  {
    id: 'stats',
    key: '7',
    title: 'Telemetry & Replay',
    body: 'Multi-metric PPM/consistency graphs, Weakness Finder drills, 52-week heatmap, and keystroke-by-keystroke run replay.',
    art: () => <HeatmapArt />,
  },
  {
    id: 'community',
    key: '8',
    title: 'Leaderboards & Friends',
    body: 'Daily, weekly, and all-time standings, XP levels, and offline invite codes for head-to-head PB comparisons.',
    art: () => <CardsArt />,
  },
];

/* ---------- Ultrawide-only third hero column ---------- */
function HeroTelemetry({
  bestLabel,
  masteredCount,
  streak,
}: {
  bestLabel: string | null;
  masteredCount: number;
  streak: number;
}) {
  const hasReal = bestLabel !== null || masteredCount > 0 || streak > 0;
  const cards: readonly { label: string; value: string; sub: string; art: ReactNode; dur: string; delay: string }[] = [
    {
      label: hasReal ? 'Personal best' : 'Personal best • 120s',
      value: bestLabel ?? (hasReal ? 'No sprints yet' : '87 solved'),
      sub: hasReal ? 'Across saved Sprint configs' : '43.5 PPM • 1,379 ms avg',
      art: <TimerArt />,
      dur: '9s',
      delay: '0s',
    },
    {
      label: 'Trick mastery',
      value: hasReal ? `${Math.round((masteredCount / ALL_TRICKS.length) * 100)}%` : '73%',
      sub: hasReal ? `${masteredCount} of ${ALL_TRICKS.length} mastered` : 'Same Tens, Ones Sum to 10',
      art: <MasteryArt />,
      dur: '11s',
      delay: '-3s',
    },
    {
      label: 'Daily streak',
      value: hasReal ? `${streak} ${streak === 1 ? 'day' : 'days'}` : '21 days',
      sub: hasReal ? 'Keep your local cadence going' : '1,204 problems this year',
      art: <HeatmapArt />,
      dur: '10s',
      delay: '-6s',
    },
  ];
  return (
    <div className="mx-auto grid w-full max-w-md gap-4" aria-hidden="true">
      {cards.map((c, i) => (
        <div
          key={c.label}
          className="lp-float flex items-center gap-4 rounded-2xl border border-border bg-surface/90 p-5 shadow-xl backdrop-blur"
          style={
            {
              '--dur': c.dur,
              '--delay': c.delay,
              '--dx': `${i % 2 ? -10 : 10}px`,
              '--dy': '-12px',
              '--rot': '0deg',
              '--o': 1,
              opacity: 1,
            } as CssVars
          }
        >
          <div className="h-16 w-16 shrink-0">{c.art}</div>
          <div className="min-w-0">
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted">{c.label}</div>
            <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-text">{c.value}</div>
            <div className="mt-0.5 truncate text-xs text-muted">{c.sub}</div>
          </div>
        </div>
      ))}
      <p className="text-center text-[11px] text-muted">
        {hasReal ? 'Live telemetry from this browser.' : 'Sample telemetry — yours builds as you play.'}
      </p>
    </div>
  );
}

/* ---------- Page ---------- */
export function HomeScreen({ onNavigate, onStart, reduced }: HomeScreenProps) {
  const { state, updatePrefs } = useArithmaStore();
  const { prefs } = state;
  const [mode, setMode] = useState<SessionMode>('sprint');
  const config = prefs.lastSprintConfig;

  const target: DrillTarget = useMemo(() => {
    if (mode === 'sprint') return { mode: 'sprint', config };
    if (mode === 'practice') return { mode: 'practice', setup: prefs.lastPracticeSetup };
    if (mode === 'factoring') return { mode: 'factoring', setup: prefs.lastFactoringSetup };
    if (mode === 'carry') return { mode: 'carry', setup: prefs.lastCarrySetup };
    return { mode: 'amc', setup: prefs.lastAmcSetup };
  }, [mode, config, prefs.lastPracticeSetup, prefs.lastFactoringSetup, prefs.lastCarrySetup, prefs.lastAmcSetup]);

  const start = useCallback(() => onStart(target), [onStart, target]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.key !== 'Enter' ||
        document.querySelector('dialog[open], [role="dialog"]')
      ) return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.closest('input, textarea, select') || (e.target.closest('a, button') && isKeyboardNavigating(e.target)))
      ) return;
      e.preventDefault();
      start();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [start]);

  const today = toLocalDateKey(new Date());
  const streak = computeStreaks(state.activity, today).currentStreak;
  const progress = levelProgress(state.meta.xp ?? lifetimeXp(state.runs));
  const bestPb = Object.values(state.pbs).sort((a, b) => b.solvedCount - a.solvedCount)[0];
  const masteredCount = Object.values(state.mastery).filter(
    (m) => m.ewma !== null && Math.round(m.ewma * 100) >= 80,
  ).length;

  const setConfig = (patch: Partial<SprintConfig>) =>
    updatePrefs({ lastSprintConfig: { ...config, ...patch } });

  const chooseTime = (seconds: number) => {
    const timing = { timed: seconds > 0 };
    if (mode === 'sprint') {
      setConfig({ durationSeconds: seconds as SprintConfig['durationSeconds'] });
    } else if (mode === 'amc') {
      updatePrefs({
        lastAmcSetup: {
          ...prefs.lastAmcSetup,
          ...timing,
          durationSeconds: (seconds || prefs.lastAmcSetup.durationSeconds) as 120 | 300 | 600,
        },
      });
    } else if (mode === 'carry') {
      updatePrefs({
        lastCarrySetup: {
          ...prefs.lastCarrySetup,
          ...timing,
          durationSeconds: (seconds || prefs.lastCarrySetup.durationSeconds) as 60 | 120 | 180 | 300,
        },
      });
    } else if (mode === 'factoring') {
      updatePrefs({
        lastFactoringSetup: {
          ...prefs.lastFactoringSetup,
          ...timing,
          durationSeconds: (seconds || prefs.lastFactoringSetup.durationSeconds) as 60 | 120 | 180 | 300,
        },
      });
    } else {
      updatePrefs({
        lastPracticeSetup: {
          ...prefs.lastPracticeSetup,
          ...timing,
          durationSeconds: (seconds || prefs.lastPracticeSetup.durationSeconds) as SprintConfig['durationSeconds'],
        },
      });
    }
  };

  const seconds = target.mode === 'sprint' ? config.durationSeconds : target.setup.timed ? target.setup.durationSeconds : 0;
  const times = BOARD_DURATIONS[mode];
  const minimal = prefs.studio.landing === 'minimal';

  const half = Math.ceil(ALL_TRICKS.length / 2);
  const rowA = ALL_TRICKS.slice(0, half);
  const rowB = ALL_TRICKS.slice(half);

  const controls = (
    <>
      <div className="protocols" role="group" aria-label="Quick protocol">
        {(Object.keys(PROTOCOLS) as SessionMode[]).map((id) => (
          <button type="button" key={id} aria-pressed={id === mode} onClick={() => setMode(id)}>
            <Icon name={id} size={15} />
            {PROTOCOLS[id]}
          </button>
        ))}
      </div>

      <div className="quick-settings mt-3">
        <div role="group" aria-label="Duration">
          {times.map((n) => (
            <button key={n} type="button" aria-pressed={n === seconds} onClick={() => chooseTime(n)}>
              {n ? `${n}s` : 'Free'}
            </button>
          ))}
        </div>
        {mode === 'sprint' && (
          <>
            <span className="quick-divider" aria-hidden="true" />
            <div role="group" aria-label="Preset">
              {(['gentle', 'standard', 'heavy'] as const).map((presetId) => (
                <button
                  type="button"
                  className="capitalize"
                  key={presetId}
                  aria-pressed={config.presetId === presetId}
                  onClick={() => setConfig({ presetId, ...SPRINT_PRESETS[presetId] })}
                >
                  {presetId}
                </button>
              ))}
              {config.presetId === 'custom' && (
                <button type="button" aria-pressed="true" onClick={() => onNavigate(mode)}>
                  Custom
                </button>
              )}
            </div>
          </>
        )}
        <button
          type="button"
          className="ml-auto"
          onClick={() => onNavigate(mode)}
          aria-label={'Configure ' + PROTOCOLS[mode]}
          title="Advanced setup"
        >
          <Icon name="adjust" size={16} />
        </button>
      </div>

    </>
  );
  const startButton = (
    <button
      type="button"
      onClick={start}
      className="group inline-flex min-h-11 items-center gap-2.5 rounded-xl bg-accent px-6 py-2.5 text-sm font-semibold text-accent-fg shadow-md transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
    >
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
        <path d="M3 2.7a1 1 0 0 1 1.54-.84l9 5.3a1 1 0 0 1 0 1.68l-9 5.3A1 1 0 0 1 3 13.3z" />
      </svg>
      Start {PROTOCOLS[mode]}
      <kbd aria-hidden="true" className="hidden rounded border border-accent-fg/40 px-1.5 py-0.5 font-mono text-[11px] font-medium sm:inline">
        Enter ↵
      </kbd>
    </button>
  );
  const progressButton = (
    <button
      type="button"
      onClick={() => onNavigate('stats')}
      className="today-stats hover:bg-surface/70"
      title="View progress in Stats"
    >
      <span>
        <Icon name="solved" size={16} />
        <CountUp to={state.activity[today]?.problems ?? 0} reduced={reduced} /> solved today
      </span>
      <span>
        <Icon name="streak" size={16} />
        <CountUp to={streak} reduced={reduced} /> day streak
      </span>
      <span>
        <Icon name="level" size={16} />
        Level <b>{progress.level}</b>
        <span className="level-meter" aria-hidden="true">
          <span style={{ transform: `scaleX(${progress.percent / 100})` }} />
        </span>
        {progress.earned} XP
      </span>
    </button>
  );

  return (
    <div className="relative w-full flex-1 overflow-x-clip">
      {minimal ? (
        <section className="launcher" aria-label="Mental math studio">
          <h1 className="sr-only">Arithma · Tactile mental-math studio</h1>
          <div className="launcher-controls">{controls}</div>
          <div className="launch-focus">
            <LiveDemo config={config} mode={mode} reduced={reduced} />
            {startButton}
            <p className="mt-4 text-[13px] text-muted">Answers submit automatically as you type.</p>
          </div>
          {progressButton}
        </section>
      ) : (
      <section
        aria-label="Mental math studio"
        className="relative isolate flex min-h-[calc(100dvh-7rem)] items-center overflow-hidden"
      >
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
          <div className="lp-grid-bg absolute inset-0" />
          <div className="lp-glow absolute -left-[8%] -top-[18%] h-[68vh] w-[68vh] rounded-full" />
          <div className="lp-glow-2 absolute -bottom-[24%] -right-[6%] h-[60vh] w-[60vh] rounded-full" />
          {FLOATERS.map((f, i) => (
            <span
              key={i}
              className="lp-float absolute select-none font-mono font-bold text-text"
              style={
                {
                  left: `${f.left}%`,
                  top: `${f.top}%`,
                  fontSize: `${f.size}rem`,
                  '--dur': `${f.dur}s`,
                  '--delay': `${f.delay}s`,
                  '--dx': `${f.dx}px`,
                  '--dy': `${f.dy}px`,
                  '--rot': `${f.rot}deg`,
                  '--o': f.o,
                  opacity: f.o,
                } as CssVars
              }
            >
              {f.glyph}
            </span>
          ))}
        </div>

        <div className="stage-px lp-hero-grid grid w-full items-center gap-10 py-8 sm:py-12 lg:grid-cols-[1.15fr_1fr] lg:gap-14 xl:gap-20">
          <div className="min-w-0">
            <p
              className="lp-rise inline-flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-muted backdrop-blur"
              style={{ '--delay': '0s' } as CssVars}
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
              </span>
              Precision arithmetic at keystroke speed
            </p>

            <h1
              className="lp-rise mt-5 text-[clamp(2.35rem,4.9vw,5.15rem)] font-extrabold leading-[1.03] tracking-tight text-text"
              style={{ '--delay': '0.05s' } as CssVars}
            >
              Think faster
              <br />
              than you <span className="lp-underline text-accent">type.</span>
            </h1>

            <p
              className="lp-rise mt-4 max-w-[38rem] text-[clamp(0.95rem,1.2vw,1.15rem)] leading-relaxed text-muted"
              style={{ '--delay': '0.1s' } as CssVars}
            >
              Tactile mental-math sprints, {ALL_TRICKS.length} shortcuts, symbolic factoring, and AMC word sets —
              with instant auto-submit, keystroke replay, and 126 built-in themes.
            </p>

            {/* Inline Quick-Launch Dock */}
            <div
              className="lp-rise mt-6 rounded-2xl border border-border bg-surface/90 p-3.5 shadow-sm backdrop-blur sm:p-4"
              style={{ '--delay': '0.14s' } as CssVars}
            >
              {controls}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {startButton}
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-bg px-5 py-2.5 text-sm font-semibold text-text hover:border-accent"
                >
                  Explore {ALL_TRICKS.length} tricks
                </button>
              </div>
            </div>

            <div className="lp-rise mt-4" style={{ '--delay': '0.18s' } as CssVars}>
              {progressButton}
            </div>
          </div>

          <div className="lp-rise min-w-0" style={{ '--delay': '0.12s' } as CssVars}>
            <LiveDemo config={config} mode={mode} reduced={reduced} />
          </div>

          <div className="lp-rise hidden min-[1800px]:block" style={{ '--delay': '0.18s' } as CssVars}>
            <HeroTelemetry
              bestLabel={bestPb ? `${bestPb.solvedCount} solved` : null}
              masteredCount={masteredCount}
              streak={streak}
            />
          </div>
        </div>
      </section>

      )}

      {/* ================= STATS BAND ================= */}
      <section aria-label="At a glance" className="w-full border-y border-border bg-surface">
        <div className="stage-px grid w-full grid-cols-2 divide-border py-10 sm:py-12 lg:grid-cols-4 lg:divide-x">
          {[
            { n: ALL_TRICKS.length, suffix: '', label: 'Mental-math tricks', sub: 'cues, formulas & worked steps' },
            { n: 126, suffix: '', label: 'Built-in themes', sub: 'light, dark & custom editor' },
            { n: 100, suffix: '+', label: 'Studio settings', sub: 'caret, audio, HUD & rules' },
            { n: 100, suffix: '%', label: 'Offline & local', sub: 'zero accounts required' },
          ].map((s, i) => (
            <Reveal key={s.label} delay={i * 0.06} reduced={reduced} className="px-2 py-3 text-center lg:px-6">
              <div className="font-mono text-[clamp(2.25rem,4vw,4rem)] font-extrabold leading-none text-accent">
                <CountUp to={s.n} suffix={s.suffix} reduced={reduced} onScroll />
              </div>
              <div className="mt-2 text-sm font-semibold text-text">{s.label}</div>
              <div className="mt-0.5 text-xs text-muted">{s.sub}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ================= SEAMLESS FORMULA CAROUSEL ================= */}
      <section aria-label="Formula ticker" data-testid="home-formula-carousel" className="lp-marquee-wrap w-full overflow-hidden border-b border-border bg-surface/40 py-6">
        {[rowA, rowB].map((row, r) => (
          <div key={r} className={`stats-marquee-mask w-full overflow-hidden ${r === 1 ? 'mt-3' : ''}`} aria-hidden="true">
            <div className="lp-marquee" data-reverse={r === 1 ? 'true' : 'false'} style={{ '--dur': `${70 + r * 14}s` } as CssVars}>
              {[0, 1].map((copy) => (
                <div key={copy} className="flex shrink-0 items-center gap-3 pr-3">
                  {row.map((t) => (
                    <span
                      key={`${copy}-${t.id}`}
                      className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-xs"
                    >
                      <span className="font-mono font-bold text-accent">
                        {TRICK_FAMILIES_BY_ID[t.familyId].operationSymbol}
                      </span>
                      <span className="whitespace-nowrap font-medium text-text">{t.title}</span>
                      <span className="whitespace-nowrap font-mono text-muted">
                        <MathFormula text={t.shortFormula} latex={t.latexFormula} />
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* ================= MODES ================= */}
      <section aria-labelledby="modes-heading" className="stage-px w-full pb-16 pt-12 sm:pb-20 sm:pt-16">
        <Reveal reduced={reduced} className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Eight hubs, one studio</p>
            <h2 id="modes-heading" className="mt-2 text-[clamp(1.75rem,3vw,2.75rem)] font-bold tracking-tight text-text">
              Everything you need to get faster.
            </h2>
          </div>
          <p className="max-w-lg text-sm text-muted">
            Sprint to surface your weakest operation, master {ALL_TRICKS.length} shortcuts, inspect every keystroke,
            and compare personal bests offline with friends.
          </p>
        </Reveal>

        <div className="mt-10 grid w-full gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {MODES.map((m, i) => (
            <Reveal key={m.id} delay={(i % 4) * 0.06} reduced={reduced}>
              <button
                type="button"
                onClick={() => onNavigate(m.id)}
                className="lp-card group flex h-full w-full flex-col rounded-2xl border border-border bg-surface p-6 text-left"
              >
                <div className="flex items-start justify-between">
                  <div className="h-20 w-20">{m.art()}</div>
                  <kbd className="rounded-md border border-b-2 border-border bg-bg px-2 py-0.5 font-mono text-xs text-muted">
                    {m.key}
                  </kbd>
                </div>
                <h3 className="mt-5 text-lg font-bold text-text">{m.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{m.body}</p>
                <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-accent">
                  Open
                  <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
                </span>
              </button>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ================= WALKTHROUGH + FAMILIES ================= */}
      <section aria-labelledby="learn-heading" className="w-full border-t border-border bg-surface-2/40">
        <div className="stage-px grid w-full gap-10 py-16 sm:py-20 lg:grid-cols-[1fr_1.35fr] lg:gap-12">
          <Reveal reduced={reduced} className="flex flex-col">
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">See a trick unfold</p>
            <h2 id="learn-heading" className="mt-2 text-[clamp(1.75rem,3vw,2.75rem)] font-bold tracking-tight text-text">
              Shortcuts, step by step.
            </h2>
            <p className="mt-3 max-w-lg text-sm text-muted">
              Every trick ships with a recognition cue and worked examples. In Practice, press{' '}
              <kbd className="rounded border border-border bg-surface px-1 font-mono text-[11px] text-text">H</kbd> to
              reveal one step at a time.
            </p>
            <div className="mt-8 flex-1">
              <Walkthrough reduced={reduced} />
            </div>
          </Reveal>

          <div className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {TRICK_FAMILIES.map((fam, i) => (
              <Reveal key={fam.id} delay={(i % 3) * 0.06} reduced={reduced}>
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="lp-card group relative flex h-full w-full overflow-hidden rounded-2xl border border-border bg-surface p-6 text-left"
                >
                  <span
                    className="pointer-events-none absolute -right-3 -top-6 select-none font-mono text-[6.5rem] font-black leading-none text-accent opacity-[0.09] transition-transform duration-500 group-hover:-rotate-12 group-hover:scale-110"
                    aria-hidden="true"
                  >
                    {fam.operationSymbol}
                  </span>
                  <div className="relative flex flex-col">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent font-mono text-lg font-bold text-accent-fg">
                      {fam.operationSymbol}
                    </span>
                    <h3 className="mt-4 text-base font-bold text-text">{fam.title}</h3>
                    <p className="mt-1 flex-1 text-xs leading-relaxed text-muted">{fam.description}</p>
                    <div className="mt-4 flex flex-wrap gap-1">
                      {TRICKS_BY_FAMILY[fam.id].slice(0, 3).map((t) => (
                        <span key={t.id} className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted">
                          {t.title}
                        </span>
                      ))}
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-accent">
                        +{TRICKS_BY_FAMILY[fam.id].length - 3} more
                      </span>
                    </div>
                  </div>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= FINAL CTA ================= */}
      <section aria-label="Get started" className="relative isolate w-full overflow-hidden border-t border-border">
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
          <div className="lp-grid-bg absolute inset-0" />
          <div className="lp-glow absolute left-1/2 top-1/2 h-[48vh] w-[72vw] -translate-x-1/2 -translate-y-1/2 rounded-full" />
        </div>
        <Reveal reduced={reduced} className="stage-px flex w-full flex-col items-center py-20 text-center sm:py-24">
          <h2 className="text-[clamp(2rem,4vw,3.75rem)] font-extrabold tracking-tight text-text">
            Two minutes. <span className="text-accent">Every day.</span>
          </h2>
          <p className="mt-4 max-w-xl text-sm text-muted sm:text-base">
            Build a streak, watch your heatmap fill in, and feel arithmetic turn into reflex.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onStart({ mode: 'sprint', config })}
              className="rounded-xl bg-accent px-7 py-3.5 text-sm font-semibold text-accent-fg shadow-lg transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.02]"
            >
              Start your first Sprint →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="rounded-xl border border-border bg-surface px-7 py-3.5 text-sm font-semibold text-text transition-transform duration-200 hover:-translate-y-0.5 hover:border-accent"
            >
              Practice tricks
            </button>
          </div>
          <p className="mt-6 text-xs text-muted">
            Offline-first · Keystrokes stay private ·{' '}
            <a href="#/privacy" className="font-medium text-accent underline underline-offset-2">
              Privacy policy
            </a>
          </p>
        </Reveal>
      </section>
    </div>
  );
}
