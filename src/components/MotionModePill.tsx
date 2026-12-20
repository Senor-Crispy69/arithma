import type { ReducedMotionMode } from '../state/storage';

interface MotionModePillProps {
  mode: ReducedMotionMode;
  reducedMotionActive: boolean;
  onToggle: () => void;
  hidden?: boolean;
}

export function MotionModePill({
  mode,
  reducedMotionActive,
  onToggle,
  hidden = false,
}: MotionModePillProps) {
  if (hidden) return null;

  const isAuto = mode === 'auto';
  const currentLabel = reducedMotionActive ? 'Lite' : 'Advanced';
  const nextLabel = reducedMotionActive ? 'Advanced' : 'Lite';
  const titleText = isAuto
    ? `Auto-detected: ${currentLabel}. Click to switch to ${nextLabel} motion.`
    : `Motion mode: ${currentLabel}. Click to switch to ${nextLabel} motion.`;

  return (
    <button
      type="button"
      onClick={onToggle}
      title={titleText}
      data-testid="motion-mode-pill"
      className="group fixed bottom-3 right-3 z-40 flex items-center gap-2 rounded-full border border-border bg-surface px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted shadow-sm transition-colors duration-200 hover:border-accent hover:text-text focus-visible:outline-none"
    >
      <span
        aria-hidden="true"
        className="relative flex h-3.5 w-6 items-center rounded-full border border-border bg-surface-2 px-0.5"
      >
        <span
          className={`h-2.5 w-2.5 rounded-full transition-transform duration-200 ${
            reducedMotionActive ? 'translate-x-0 bg-muted' : 'translate-x-2.5 bg-accent'
          }`}
        />
      </span>
      <span className="sr-only">Motion mode: </span>
      <span className="font-semibold text-text">{currentLabel}</span>
      {isAuto && <span className="text-muted">auto</span>}
      <span className="hidden text-muted group-hover:inline">→ {nextLabel}</span>
    </button>
  );
}
