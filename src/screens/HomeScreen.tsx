import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createRng } from '../engine/rng';
import {
  ALL_TRICKS,
  TRICKS_BY_FAMILY,
  TRICKS_BY_ID,
  TRICK_FAMILIES,
  TRICK_FAMILIES_BY_ID,
} from '../engine/tricks';
import type { TrickId, TrickProblem } from '../engine/types';
import type { ScreenId } from '../hooks/useHashRoute';

interface HomeScreenProps {
  onNavigate: (screen: ScreenId) => void;
}

type CssVars = CSSProperties & Record<`--${string}`, string | number>;

/* ---------- Decorative floating glyphs (deterministic so layout is stable) ---------- */
const GLYPHS = ['+', '−', '×', '÷', '=', '²', '7', '3', '9', '4', '%', '√', '1', '0', '5', '8'];
const FLOATERS = (() => {
  const rng = createRng(1729);
  return Array.from({ length: 34 }, (_, i) => ({
    glyph: GLYPHS[i % GLYPHS.length] ?? '+',
    left: rng() * 100,
    top: rng() * 100,
    size: 1 + rng() * 3.2,
    dur: 9 + rng() * 12,
    delay: -rng() * 20,
    dx: (rng() - 0.5) * 90,
    dy: (rng() - 0.5) * 120,
    rot: (rng() - 0.5) * 60,
    o: 0.08 + rng() * 0.14,
  }));
})();

/* ---------- Hooks ---------- */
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
      { threshold: 0.15 },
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
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const [ref, visible] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`lp-reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{ '--delay': `${delay}s` } as CssVars}
    >
      {children}
    </div>
  );
}

function CountUp({ to, suffix = '' }: { to: number; suffix?: string }) {
  const [ref, visible] = useInView<HTMLSpanElement>();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const reduced = document.documentElement.dataset.reducedMotion === 'true';
    if (reduced || to === 0) {
      setValue(to);
      return;
    }
    const start = performance.now();
    const duration = 1400;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(Math.round(to * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, to]);
  return (
    <span ref={ref} className="tabular-nums">
      {value}
      {suffix}
    </span>
  );
}

/* ---------- Hero live demo: auto-solves real generated trick problems ---------- */
const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '·', '0', '⌫'] as const;

function LiveDemo() {
  const rngRef = useRef(createRng(20261217));
  const nextProblem = (): TrickProblem => {
    const rng = rngRef.current;
    const trick = ALL_TRICKS[Math.floor(rng() * ALL_TRICKS.length)] ?? ALL_TRICKS[0]!;
    return trick.generate(rng);
  };
  const [problem, setProblem] = useState<TrickProblem>(nextProblem);
  const [typed, setTyped] = useState('');
  const [solved, setSolved] = useState(false);
  const [count, setCount] = useState(0);
  const [lastKey, setLastKey] = useState<string | null>(null);

  useEffect(() => {
    const answer = String(problem.answer);
    if (solved) {
      const t = window.setTimeout(() => {
        setProblem(nextProblem());
        setTyped('');
        setSolved(false);
        setLastKey(null);
      }, 1500);
      return () => window.clearTimeout(t);
    }
    if (typed.length < answer.length) {
      const delay = typed.length === 0 ? 1100 : 170 + Math.random() * 160;
      const t = window.setTimeout(() => {
        const digit = answer[typed.length] ?? '';
        setTyped((prev) => prev + digit);
        setLastKey(digit);
      }, delay);
      return () => window.clearTimeout(t);
    }
    setSolved(true);
    setCount((c) => c + 1);
    return undefined;
  }, [typed, solved, problem]);

  const trick = TRICKS_BY_ID[problem.trickId];
  const family = TRICK_FAMILIES_BY_ID[problem.familyId];

  return (
    <div className="relative mx-auto w-full max-w-2xl" aria-hidden="true">
      <div className="lp-glow absolute -inset-10 -z-10 rounded-full" />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        {/* Window chrome */}
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-warn/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
          </div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-muted">
            Practice • live
          </span>
          <span className="font-mono text-xs tabular-nums text-accent">{count} solved</span>
        </div>
        <div className="h-[3px] w-full bg-surface-2">
          <div className="lp-timer h-full w-full bg-accent" />
        </div>

        <div className="grid gap-5 p-5 sm:p-7">
          <div className="flex min-h-7 items-center justify-between gap-3">
            <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] text-muted">
              {family.operationSymbol} {family.title}
            </span>
            {solved ? (
              <span key={`t-${count}`} className="lp-pop truncate text-xs font-semibold text-success">
                ✓ {trick.title}
              </span>
            ) : (
              <span className="text-xs italic text-muted">Trick hidden until solved</span>
            )}
          </div>

          <div
            key={problem.display}
            className="lp-pop text-center font-mono text-[clamp(1.75rem,3.4vw,3.25rem)] font-bold tracking-tight tabular-nums text-text"
          >
            {problem.display}
          </div>

          <div
            key={`a-${count}-${solved}`}
            className={`mx-auto flex h-16 w-full max-w-xs items-center justify-center rounded-xl border-2 bg-bg font-mono text-3xl font-bold tabular-nums ${
              solved ? 'lp-solved border-success text-success' : 'border-accent text-text'
            }`}
          >
            {typed}
            {!solved && <span className="lp-caret ml-0.5 inline-block h-8 w-[3px] bg-accent" />}
          </div>

          <div className="min-h-10 text-center text-xs text-muted">
            {solved ? (
              <span key={`h-${count}`} className="lp-step inline-block">
                {problem.hintSteps[0]}
              </span>
            ) : (
              <span>Auto-submits the instant the digits match — no Enter.</span>
            )}
          </div>

          <div className="mx-auto grid w-full max-w-xs grid-cols-3 gap-1.5">
            {KEYPAD.map((k) => {
              const active = !solved && lastKey === k && typed.length > 0;
              return (
                <span
                  key={`${k}-${active ? typed.length : 'idle'}`}
                  className={`flex h-9 items-center justify-center rounded-md border font-mono text-sm transition-colors duration-150 ${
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
];

function Walkthrough() {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const trick = TRICKS_BY_ID[SHOWCASE[index % SHOWCASE.length] ?? 'mul-by-11'];
  const example = trick.workedExamples[0];
  const total = example.steps.length;

  useEffect(() => {
    const t = window.setTimeout(
      () => {
        if (step < total + 1) {
          setStep((s) => s + 1);
        } else {
          setStep(0);
          setIndex((i) => i + 1);
        }
      },
      step === 0 ? 900 : step > total ? 2600 : 1500,
    );
    return () => window.clearTimeout(t);
  }, [step, total]);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-widest text-accent">
          {TRICK_FAMILIES_BY_ID[trick.familyId].title}
        </span>
        <div className="flex gap-1">
          {SHOWCASE.map((id, i) => (
            <span
              key={id}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                i === index % SHOWCASE.length ? 'w-6 bg-accent' : 'w-1.5 bg-border'
              }`}
            />
          ))}
        </div>
      </div>
      <h3 key={trick.id} className="lp-step mt-2 text-xl font-bold text-text sm:text-2xl">
        {trick.title}
      </h3>
      <p className="mt-1 font-mono text-xs text-muted">{trick.shortFormula}</p>

      <div className="mt-6 font-mono text-3xl font-bold tabular-nums text-text sm:text-4xl">
        {example.display} ={' '}
        <span
          className={`inline-block transition-all duration-500 ${
            step > total ? 'text-accent opacity-100' : 'translate-y-2 opacity-0'
          }`}
        >
          {example.answer}
        </span>
      </div>

      <ol className="mt-6 flex-1 space-y-3">
        {example.steps.slice(0, Math.min(step, total)).map((s, i) => (
          <li key={`${trick.id}-${i}`} className="lp-step flex gap-3 text-sm text-text">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-[11px] font-bold text-accent-fg">
              {i + 1}
            </span>
            <span className="pt-0.5">{s}</span>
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
          style={{ '--dur': `${5 + i}s`, '--delay': `${-i}s`, '--dx': '0px', '--dy': `${-6 - i * 2}px`, '--rot': `${(i - 1) * 4}deg`, '--o': 1 } as CssVars}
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
  const len = 2 * Math.PI * 30;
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
        strokeDasharray={len * (20 / 30)}
        className="lp-ring"
        style={{ '--len': len * (20 / 30), transform: 'rotate(-90deg)', transformOrigin: '50px 30px' } as CssVars}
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
      d: ((i % 12) + Math.floor(i / 12)) * 0.12,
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
    body: '30, 60 or 120 seconds of + − × ÷ with instant auto-submit, personal bests per config, and slowest-operation diagnostics.',
    art: () => <TimerArt />,
  },
  {
    id: 'library',
    key: '2',
    title: 'Trick Library',
    body: '42 genuine shortcuts across 6 families — each with a recognition cue, formula, worked examples and fresh samples.',
    art: () => <CardsArt />,
  },
  {
    id: 'practice',
    key: '3',
    title: 'Adaptive Practice',
    body: 'The trick name stays hidden until you solve it. Progressive hints, reveal cards, and 0–100% mastery that adapts what comes next.',
    art: () => <MasteryArt />,
  },
  {
    id: 'carry',
    key: '4',
    title: 'Carry Ladder',
    body: '100% real carries across 5 rungs — split-beat micro-steps fade into a +1 ghost cue and then raw unassisted recall.',
    art: () => <MasteryArt />,
  },
  {
    id: 'factoring',
    key: '5',
    title: 'Symbolic Factoring',
    body: 'Quadratics, cubes, SFFT, and Sophie Germain quartics — parsed in Z[x, y] on every keystroke with instant auto-submit.',
    art: () => <CardsArt />,
  },
  {
    id: 'amc',
    key: '6',
    title: 'AMC 10/12 Word Sets',
    body: 'Parametric Q1–10, Q11–18, and Q19–25 contest word problems across 6 archetypes with strategy hints and integer auto-submit.',
    art: () => <TimerArt />,
  },
  {
    id: 'stats',
    key: '7',
    title: 'Deep Telemetry',
    body: 'Streaks, a 52-week heatmap, trend charts, per-trick mastery and CSV/JSON export — all stored locally, offline.',
    art: () => <HeatmapArt />,
  },
];

/* ---------- Ultrawide-only third hero column: floating telemetry cards ---------- */
function HeroTelemetry() {
  const cards: readonly { label: string; value: string; sub: string; art: ReactNode; dur: string; delay: string }[] = [
    { label: 'Personal best • 120s', value: '87 solved', sub: '43.5 PPM • 1,379 ms avg', art: <TimerArt />, dur: '9s', delay: '0s' },
    { label: 'Trick mastery', value: '73%', sub: 'Same Tens, Ones Sum to 10', art: <MasteryArt />, dur: '11s', delay: '-3s' },
    { label: '52-week streak', value: '21 days', sub: '1,204 problems this year', art: <HeatmapArt />, dur: '10s', delay: '-6s' },
  ];
  return (
    <div className="mx-auto grid w-full max-w-md gap-5" aria-hidden="true">
      {cards.map((c, i) => (
        <div
          key={c.label}
          className="lp-float flex items-center gap-5 rounded-2xl border border-border bg-surface/90 p-5 shadow-xl backdrop-blur"
          style={{ '--dur': c.dur, '--delay': c.delay, '--dx': `${i % 2 ? -10 : 10}px`, '--dy': '-14px', '--rot': '0deg', '--o': 1, opacity: 1 } as CssVars}
        >
          <div className="h-20 w-20 shrink-0">{c.art}</div>
          <div className="min-w-0">
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted">{c.label}</div>
            <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-text">{c.value}</div>
            <div className="mt-0.5 truncate text-xs text-muted">{c.sub}</div>
          </div>
        </div>
      ))}
      <p className="text-center text-[11px] text-muted">Sample telemetry — yours builds as you play.</p>
    </div>
  );
}

/* ---------- Page ---------- */
export function HomeScreen({ onNavigate }: HomeScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A') return;
      e.preventDefault();
      onNavigate('sprint');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNavigate]);

  const half = Math.ceil(ALL_TRICKS.length / 2);
  const rowA = ALL_TRICKS.slice(0, half);
  const rowB = ALL_TRICKS.slice(half);

  return (
    <div className="relative w-full flex-1 overflow-x-hidden">
      {/* ================= HERO ================= */}
      <section
        aria-label="Welcome"
        className="relative isolate flex min-h-full items-center overflow-hidden"
      >
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
          <div className="lp-grid-bg absolute inset-0" />
          <div className="lp-glow absolute -left-[10%] -top-[20%] h-[70vh] w-[70vh] rounded-full" />
          <div
            className="lp-glow absolute -bottom-[25%] right-[-5%] h-[60vh] w-[60vh] rounded-full"
            style={{ animationDelay: '-7s' }}
          />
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

        <div className="stage-px grid w-full items-center gap-12 py-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16 xl:gap-24 lp-hero-grid">
          <div>
            <p
              className="lp-rise inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-muted backdrop-blur"
              style={{ '--delay': '0s' } as CssVars}
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
              </span>
              Precision arithmetic at keystroke speed
            </p>

            <h1
              className="lp-rise mt-6 text-[clamp(2.4rem,5.2vw,5.5rem)] font-extrabold leading-[1.02] tracking-tight text-text"
              style={{ '--delay': '0.12s' } as CssVars}
            >
              Think faster
              <br />
              than you <span className="lp-underline text-accent">type.</span>
            </h1>

            <p
              className="lp-rise mt-6 max-w-[38rem] text-[clamp(1rem,1.25vw,1.25rem)] leading-relaxed text-muted"
              style={{ '--delay': '0.24s' } as CssVars}
            >
              Arithma is a tactile mental-math studio. Race the clock on core arithmetic, then learn the
              42 shortcuts that make hard problems feel obvious — with hints, mastery tracking and
              zero distractions.
            </p>

            <div
              className="lp-rise mt-9 flex flex-wrap items-center gap-3"
              style={{ '--delay': '0.36s' } as CssVars}
            >
              <button
                type="button"
                onClick={() => onNavigate('sprint')}
                className="group relative inline-flex items-center gap-3 overflow-hidden rounded-xl bg-accent px-6 py-3.5 text-sm font-semibold text-accent-fg shadow-lg transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
              >
                Start a Sprint
                <kbd className="rounded border border-accent-fg/30 bg-accent-fg/15 px-1.5 font-mono text-[11px]">
                  Enter
                </kbd>
                <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-6 py-3.5 text-sm font-semibold text-text transition-all duration-200 hover:-translate-y-0.5 hover:border-accent"
              >
                Explore 42 tricks
              </button>
            </div>

            <div
              className="lp-rise mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-muted"
              style={{ '--delay': '0.48s' } as CssVars}
            >
              {[
                ['1–7', 'jump screens'],
                ['Z', 'zen mode'],
                ['H', 'hint'],
                ['?', 'all shortcuts'],
              ].map(([k, label]) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <kbd className="rounded-md border border-b-2 border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-text">
                    {k}
                  </kbd>
                  {label}
                </span>
              ))}
            </div>
          </div>

          <div className="lp-rise" style={{ '--delay': '0.3s' } as CssVars}>
            <LiveDemo />
          </div>

          <div
            className="lp-rise hidden min-[1800px]:block"
            style={{ '--delay': '0.45s' } as CssVars}
          >
            <HeroTelemetry />
          </div>
        </div>

        <div
          className="pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-[10px] uppercase tracking-widest text-muted sm:flex"
          aria-hidden="true"
        >
          <span>Scroll</span>
          <span className="block h-8 w-px animate-pulse bg-border" />
        </div>
      </section>

      {/* ================= STATS BAND ================= */}
      <section aria-label="At a glance" className="border-y border-border bg-surface">
        <div className="stage-px grid grid-cols-2 divide-border py-10 sm:py-14 lg:grid-cols-4 lg:divide-x">
          {[
            { n: 42, suffix: '', label: 'Mental-math tricks', sub: 'each with cue, formula & worked steps' },
            { n: 6, suffix: '', label: 'Trick families', sub: 'addition through division' },
            { n: 4, suffix: '', label: 'Operations drilled', sub: '+ − × ÷ with custom ranges' },
            { n: 100, suffix: '%', label: 'Offline & local', sub: 'no accounts, no servers' },
          ].map((s, i) => (
            <Reveal key={s.label} delay={i * 0.08} className="px-2 py-4 text-center lg:px-6">
              <div className="font-mono text-[clamp(2.5rem,4.5vw,4.5rem)] font-extrabold leading-none text-accent">
                <CountUp to={s.n} suffix={s.suffix} />
              </div>
              <div className="mt-2 text-sm font-semibold text-text">{s.label}</div>
              <div className="mt-0.5 text-xs text-muted">{s.sub}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ================= FORMULA MARQUEE ================= */}
      <section aria-label="Formula ticker" className="lp-marquee-wrap overflow-hidden py-8">
        {[rowA, rowB].map((row, r) => (
          <div key={r} className={`flex ${r === 1 ? 'mt-3' : ''}`} aria-hidden="true">
            <div className="lp-marquee gap-3" data-reverse={r === 1} style={{ '--dur': `${70 + r * 15}s` } as CssVars}>
              {[...row, ...row].map((t, i) => (
                <span
                  key={`${t.id}-${i}`}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-xs"
                >
                  <span className="font-mono font-bold text-accent">
                    {TRICK_FAMILIES_BY_ID[t.familyId].operationSymbol}
                  </span>
                  <span className="font-medium text-text">{t.title}</span>
                  <span className="font-mono text-muted">{t.shortFormula}</span>
                </span>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* ================= MODES ================= */}
      <section aria-labelledby="modes-heading" className="stage-px pb-16 pt-8 sm:pb-24 sm:pt-12">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Seven protocols, one flow</p>
            <h2 id="modes-heading" className="mt-2 text-[clamp(1.75rem,3vw,3rem)] font-bold tracking-tight text-text">
              Everything you need to get faster.
            </h2>
          </div>
          <p className="max-w-md text-sm text-muted">
            Sprint to find your weakest operation, master 42 shortcuts, then level up into
            symbolic factoring and AMC 10/12 contest word sets.
          </p>
        </Reveal>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {MODES.map((m, i) => (
            <Reveal key={m.id} delay={i * 0.1}>
              <button
                type="button"
                onClick={() => onNavigate(m.id)}
                className="lp-card group flex h-full w-full flex-col rounded-2xl border border-border bg-surface p-6 text-left"
              >
                <div className="flex items-start justify-between">
                  <div className="h-24 w-24">{m.art()}</div>
                  <kbd className="rounded-md border border-b-2 border-border bg-bg px-2 py-0.5 font-mono text-xs text-muted">
                    {m.key}
                  </kbd>
                </div>
                <h3 className="mt-6 text-lg font-bold text-text">{m.title}</h3>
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
      <section aria-labelledby="learn-heading" className="border-t border-border bg-surface-2/40">
        <div className="stage-px grid gap-10 py-16 sm:py-24 lg:grid-cols-[1fr_1.2fr] lg:gap-14">
          <Reveal className="flex flex-col">
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent">See a trick unfold</p>
            <h2 id="learn-heading" className="mt-2 text-[clamp(1.75rem,3vw,3rem)] font-bold tracking-tight text-text">
              Shortcuts, step by step.
            </h2>
            <p className="mt-3 max-w-lg text-sm text-muted">
              Every trick ships with a recognition cue and worked examples. In Practice, press{' '}
              <kbd className="rounded border border-border bg-surface px-1 font-mono text-[11px] text-text">H</kbd> to
              reveal one step at a time.
            </p>
            <div className="mt-8 flex-1">
              <Walkthrough />
            </div>
          </Reveal>

          <div className="grid content-start gap-4 sm:grid-cols-2">
            {TRICK_FAMILIES.map((fam, i) => (
              <Reveal key={fam.id} delay={i * 0.07}>
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="lp-card group relative flex h-full w-full overflow-hidden rounded-2xl border border-border bg-surface p-6 text-left"
                >
                  <span
                    className="pointer-events-none absolute -right-3 -top-6 select-none font-mono text-[7rem] font-black leading-none text-accent opacity-[0.08] transition-transform duration-500 group-hover:-rotate-12 group-hover:scale-110"
                    aria-hidden="true"
                  >
                    {fam.operationSymbol}
                  </span>
                  <div className="relative">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent font-mono text-lg font-bold text-accent-fg">
                      {fam.operationSymbol}
                    </span>
                    <h3 className="mt-4 text-base font-bold text-text">{fam.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{fam.description}</p>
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
      <section aria-label="Get started" className="relative isolate overflow-hidden border-t border-border">
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
          <div className="lp-grid-bg absolute inset-0" />
          <div className="lp-glow absolute left-1/2 top-1/2 h-[50vh] w-[80vw] -translate-x-1/2 -translate-y-1/2 rounded-full" />
        </div>
        <Reveal className="stage-px flex flex-col items-center py-20 text-center sm:py-28">
          <h2 className="text-[clamp(2rem,4vw,4rem)] font-extrabold tracking-tight text-text">
            Two minutes. <span className="text-accent">Every day.</span>
          </h2>
          <p className="mt-4 max-w-xl text-sm text-muted sm:text-base">
            Build a streak, watch your heatmap fill in, and feel arithmetic turn into reflex.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('sprint')}
              className="rounded-xl bg-accent px-7 py-3.5 text-sm font-semibold text-accent-fg shadow-lg transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.02]"
            >
              Start your first Sprint →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="rounded-xl border border-border bg-surface px-7 py-3.5 text-sm font-semibold text-text transition-all duration-200 hover:-translate-y-0.5 hover:border-accent"
            >
              Practice tricks
            </button>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
