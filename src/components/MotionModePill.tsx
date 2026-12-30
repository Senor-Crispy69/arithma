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
      className="group flex items-center gap-2 py-2 text-xs text-muted hover:text-text"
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
      <span>{currentLabel} motion</span>
    </button>
  );
}
