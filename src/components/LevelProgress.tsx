import { levelProgress, lifetimeXp } from '../engine/xp';
import { useArithmaStore } from '../state/store';

export function LevelProgress() {
  const { state } = useArithmaStore();
  const xp = state.meta.xp ?? lifetimeXp(state.runs);
  const { level, earned, required, remaining } = levelProgress(xp);
  return (
    <section aria-label="Level progress" className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-mono tabular-nums">
        <h2 className="text-base font-semibold text-accent">Level {level}</h2>
        <span className="text-xs text-muted">{xp.toLocaleString()} XP total</span>
      </div>
      <div
        role="progressbar"
        aria-label={`XP toward level ${level + 1}`}
        aria-valuemin={0}
        aria-valuemax={required}
        aria-valuenow={earned}
        className="h-1.5 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full origin-left bg-accent transition-transform"
          style={{ transform: `scaleX(${earned / required})` }}
        />
      </div>
      <div className="flex flex-wrap items-start justify-between gap-2 text-xs text-muted">
        <span>{remaining.toLocaleString()} XP to level {level + 1}</span>
        <details className="group open:w-full">
          <summary className="cursor-pointer text-accent hover:underline">How XP works</summary>
          <p className="mt-2 max-w-prose leading-relaxed">
            Earn 5 XP per solve, plus 3 in a weakness drill. Accuracy and consistent solve times
            each add up to 2 XP per solve. Your first solve each day adds 2 XP per streak day,
            up to 14 XP.
          </p>
        </details>
      </div>
    </section>
  );
}
