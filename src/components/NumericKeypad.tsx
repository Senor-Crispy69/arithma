import { DigitGrid } from './DigitGrid';
interface NumericKeypadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  practiceActions?: {
    onHint: () => void;
    onReveal: () => void;
    hintsRemaining: number;
  };
}

export function NumericKeypad({
  onDigit,
  onBackspace,
  onClear,
  practiceActions,
}: NumericKeypadProps) {
  return (
    <div
      data-testid="numeric-keypad"
      className="w-full max-w-sm mx-auto select-none border-t border-border bg-surface px-3 pt-2 pb-3"
    >
      {practiceActions && (
        <div className="mb-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={practiceActions.onHint}
            disabled={practiceActions.hintsRemaining <= 0}
            className="rounded-md border border-border bg-surface-2 py-2 text-xs font-medium text-text hover:border-accent disabled:opacity-40"
          >
            Hint ({practiceActions.hintsRemaining})
          </button>
          <button
            type="button"
            onClick={practiceActions.onReveal}
            className="rounded-md border border-border bg-surface-2 py-2 text-xs font-medium text-text hover:border-accent"
          >
            Reveal &amp; Next
          </button>
        </div>
      )}

      <DigitGrid onDigit={onDigit} onClear={onClear} onBackspace={onBackspace} />
    </div>
  );
}
