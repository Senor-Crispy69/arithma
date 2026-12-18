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

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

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

      <div className="grid grid-cols-3 gap-1.5">
        {KEYS.map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => onDigit(digit)}
            className="h-11 rounded-md border border-border bg-surface-2 font-mono text-lg font-semibold text-text active:bg-accent active:text-accent-fg"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={onClear}
          className="h-11 rounded-md border border-border bg-bg font-sans text-xs font-semibold uppercase tracking-wide text-muted active:bg-surface-2"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => onDigit('0')}
          className="h-11 rounded-md border border-border bg-surface-2 font-mono text-lg font-semibold text-text active:bg-accent active:text-accent-fg"
        >
          0
        </button>
        <button
          type="button"
          onClick={onBackspace}
          aria-label="Backspace"
          className="h-11 rounded-md border border-border bg-bg font-mono text-base font-semibold text-text active:bg-surface-2"
        >
          ⌫
        </button>
      </div>
    </div>
  );
}
