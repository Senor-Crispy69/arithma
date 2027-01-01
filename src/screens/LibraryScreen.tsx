import { useEffect, useMemo, useRef, useState } from 'react';
import { MasteryRing } from '../components/MasteryRing';
import { MathFormula, MathPrompt, MathText } from '../components/MathText';
import { computeMasteryPercent } from '../engine/mastery';
import { createRng, type Rng } from '../engine/rng';
import {
  ALL_TRICKS,
  TRICKS_BY_FAMILY,
  TRICKS_BY_ID,
  TRICK_FAMILIES,
  TRICK_FAMILIES_BY_ID,
} from '../engine/tricks';
import type {
  PracticeSetup,
  TrickDefinition,
  TrickFamilyId,
  TrickProblem,
} from '../engine/types';
import { useArithmaStore } from '../state/store';

interface LibraryScreenProps {
  onPracticeTrick: (setup: PracticeSetup) => void;
}

export function LibraryScreen({ onPracticeTrick }: LibraryScreenProps) {
  const { state } = useArithmaStore();
  const [query, setQuery] = useState('');
  const [selectedFamily, setSelectedFamily] = useState<TrickFamilyId | 'all'>('all');
  const [activeTrickId, setActiveTrickId] = useState<TrickDefinition['id'] | null>(null);
  const [sample, setSample] = useState<TrickProblem | null>(null);
  const [sampleHintsShown, setSampleHintsShown] = useState(0);
  const [sampleAnswerShown, setSampleAnswerShown] = useState(false);

  const rngRef = useRef<Rng>(createRng());

  const activeTrick = activeTrickId ? TRICKS_BY_ID[activeTrickId] : null;

  const openTrick = (trick: TrickDefinition) => {
    setActiveTrickId(trick.id);
    setSample(trick.generate(rngRef.current));
    setSampleHintsShown(0);
    setSampleAnswerShown(false);
  };

  useEffect(() => {
    if (!activeTrickId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveTrickId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTrickId]);

  const normalizedQuery = query.trim().toLowerCase();

  const visibleFamilies = useMemo(() => {
    const fams =
      selectedFamily === 'all'
        ? TRICK_FAMILIES
        : TRICK_FAMILIES.filter((f) => f.id === selectedFamily);

    return fams
      .map((fam) => {
        const tricks = TRICKS_BY_FAMILY[fam.id].filter((t) => {
          if (!normalizedQuery) return true;
          return (
            t.title.toLowerCase().includes(normalizedQuery) ||
            t.cue.toLowerCase().includes(normalizedQuery) ||
            t.shortFormula.toLowerCase().includes(normalizedQuery) ||
            fam.title.toLowerCase().includes(normalizedQuery)
          );
        });
        return { fam, tricks };
      })
      .filter((group) => group.tricks.length > 0);
  }, [selectedFamily, normalizedQuery]);

  const totalMatches = visibleFamilies.reduce((sum, g) => sum + g.tricks.length, 0);

  return (
    <section
      aria-label="Trick Library"
      className="stage-px w-full py-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-bold text-text">Trick Library</h1>
          <p className="mt-0.5 text-xs text-muted">
            {ALL_TRICKS.length} mental-math shortcuts organized across 6 algebraic families.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label htmlFor="library-search" className="sr-only">
            Search tricks
          </label>
          <input
            id="library-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tricks, cues, formulas..."
            className="w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Family filter pills */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedFamily('all')}
          aria-pressed={selectedFamily === 'all'}
          className={`rounded-full border px-3 py-1 text-xs font-medium ${
            selectedFamily === 'all'
              ? 'border-accent bg-accent text-accent-fg'
              : 'border-border bg-surface text-text hover:border-accent'
          }`}
        >
          All ({ALL_TRICKS.length})
        </button>
        {TRICK_FAMILIES.map((fam) => {
          const active = selectedFamily === fam.id;
          return (
            <button
              key={fam.id}
              type="button"
              onClick={() => setSelectedFamily(fam.id)}
              aria-pressed={active}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                active
                  ? 'border-accent bg-accent text-accent-fg'
                  : 'border-border bg-surface text-text hover:border-accent'
              }`}
            >
              <span className="mr-1 font-mono">{fam.operationSymbol}</span>
              {fam.title} ({TRICKS_BY_FAMILY[fam.id].length})
            </button>
          );
        })}
      </div>

      {totalMatches === 0 ? (
        <div className="mt-8 rounded-lg border border-border bg-surface p-6 text-center text-sm text-muted">
          No tricks match “{query}”.
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {visibleFamilies.map(({ fam, tricks }) => (
            <section key={fam.id} aria-labelledby={`fam-${fam.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
                <h2 id={`fam-${fam.id}`} className="text-sm font-bold text-text">
                  <span className="mr-2 font-mono text-accent">{fam.operationSymbol}</span>
                  {fam.title}
                </h2>
                <span className="text-xs text-muted">{fam.description}</span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {tricks.map((trick) => {
                  const rec = state.mastery[trick.id];
                  const pct = rec ? computeMasteryPercent(rec) : 0;
                  return (
                    <button
                      key={trick.id}
                      type="button"
                      data-testid="trick-card"
                      onClick={() => openTrick(trick)}
                      className="flex flex-col justify-between rounded-lg border border-border bg-surface p-4 text-left hover:border-accent"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-text">{trick.title}</h3>
                          <MasteryRing percent={pct} label={`${trick.title} mastery ${pct}%`} />
                        </div>
                        <div className="mt-2 overflow-x-auto text-xs text-accent">
                          <MathFormula text={trick.shortFormula} latex={trick.latexFormula} />
                        </div>
                        <p className="mt-2 text-xs text-muted">{trick.cue}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted">
                        <span>{rec?.cleanAttempts ?? 0} clean solves</span>
                        <span className="font-medium text-text">Inspect →</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Detail Dialog */}
      {activeTrick && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trick-detail-title"
        >
          <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  {TRICK_FAMILIES_BY_ID[activeTrick.familyId].title}
                </span>
                <h2 id="trick-detail-title" className="mt-0.5 text-lg font-bold text-text">
                  {activeTrick.title}
                </h2>
                <div className="mt-1 overflow-x-auto text-xs text-muted">
                  <MathFormula text={activeTrick.shortFormula} latex={activeTrick.latexFormula} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTrickId(null)}
                className="rounded border border-border bg-surface-2 px-2.5 py-1 text-xs text-text hover:border-accent"
              >
                Close (Esc)
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="rounded-lg border border-border bg-surface-2 p-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  When to use
                </div>
                <p className="mt-1 text-xs text-text">{activeTrick.cue}</p>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  How it works
                </div>
                <p className="mt-1 text-xs leading-relaxed text-text">{activeTrick.explanation}</p>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Worked Examples
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeTrick.workedExamples.map((ex) => (
                    <div
                      key={ex.display}
                      className="rounded-lg border border-border bg-bg p-3 text-xs"
                    >
                      <div className="font-mono text-sm font-bold text-text">
                        <MathPrompt text={ex.display} /> = <span className="text-accent">{ex.answer}</span>
                      </div>
                      <ol className="mt-2 list-decimal space-y-1 pl-4 text-muted">
                        {ex.steps.map((step, idx) => (
                          <li key={idx}><MathText text={step} /></li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fresh Sample Generator */}
              <div className="rounded-lg border border-border bg-surface-2 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Interactive Sample
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSample(activeTrick.generate(rngRef.current));
                      setSampleHintsShown(0);
                      setSampleAnswerShown(false);
                    }}
                    className="rounded border border-border bg-surface px-2.5 py-1 text-xs font-medium text-text hover:border-accent"
                  >
                    Generate sample
                  </button>
                </div>

                {sample && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between gap-3">
                      <span
                        data-testid="library-sample-display"
                        className="font-mono text-2xl font-bold tabular-nums text-text"
                      >
                        <MathPrompt text={sample.display} />
                        {sampleAnswerShown && (
                          <span className="text-accent"> = {sample.answer}</span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={sampleHintsShown >= sample.hintSteps.length}
                          onClick={() =>
                            setSampleHintsShown((n) => Math.min(sample.hintSteps.length, n + 1))
                          }
                          className="rounded border border-border bg-surface px-2 py-1 text-xs text-text disabled:opacity-40"
                        >
                          Step Hint
                        </button>
                        <button
                          type="button"
                          onClick={() => setSampleAnswerShown((v) => !v)}
                          className="rounded border border-border bg-surface px-2 py-1 text-xs text-text"
                        >
                          {sampleAnswerShown ? 'Hide Answer' : 'Show Answer'}
                        </button>
                      </div>
                    </div>

                    {sampleHintsShown > 0 && (
                      <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-muted">
                        {sample.hintSteps.slice(0, sampleHintsShown).map((step, i) => (
                          <li key={i}><MathText text={step} /></li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-muted">
                  Mastery:{' '}
                  <strong className="font-mono text-text">
                    {computeMasteryPercent(state.mastery[activeTrick.id])}%
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const id = activeTrick.id;
                    setActiveTrickId(null);
                    onPracticeTrick({
                      scope: { kind: 'trick', trickId: id },
                      timed: false,
                      durationSeconds: 60,
                    });
                  }}
                  className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-accent-fg"
                >
                  Practice this trick →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
