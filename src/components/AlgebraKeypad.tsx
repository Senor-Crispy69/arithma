interface AlgebraKeypadProps {
  onToken: (token: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  actions?: {
    onHint: () => void;
    onReveal: () => void;
    hintsRemaining: number;
  };
}

const ALGEBRA_TOKENS = ['x', 'y', '(', ')', '+', '-', '^', '*'] as const;
const DIGIT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function AlgebraKeypad({
  onToken,
  onBackspace,
  onClear,
  actions,
}: AlgebraKeypadProps) {
  return (
    <div
      data-testid="algebra-keypad"
      className="mx-auto w-full max-w-sm shrink-0 select-none border-t border-border bg-surface px-2.5 pb-2.5 pt-2"
    >
      {actions && (
        <div className="mb-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={actions.onHint}
            disabled={actions.hintsRemaining <= 0}
            className="rounded-md border border-border bg-surface-2 py-1.5 text-xs font-medium text-text hover:border-accent disabled:opacity-40"
          >
            Hint ({actions.hintsRemaining})
          </button>
          <button
            type="button"
            onClick={actions.onReveal}
            className="rounded-md border border-border bg-surface-2 py-1.5 text-xs font-medium text-text hover:border-accent"
          >
            Reveal &amp; Next
          </button>
        </div>
      )}

      <div className="mb-1.5 grid grid-cols-8 gap-1">
        {ALGEBRA_TOKENS.map((tok) => (
          <button
            key={tok}
            type="button"
            onClick={() => onToken(tok)}
            className="h-9 rounded-md border border-border bg-bg font-mono text-sm font-semibold text-accent active:bg-accent active:text-accent-fg"
          >
            {tok}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1">
        {DIGIT_KEYS.map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => onToken(digit)}
            className="h-10 rounded-md border border-border bg-surface-2 font-mono text-base font-semibold text-text active:bg-accent active:text-accent-fg"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={onClear}
          className="h-10 rounded-md border border-border bg-bg font-sans text-xs font-semibold uppercase tracking-wide text-muted active:bg-surface-2"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => onToken('0')}
          className="h-10 rounded-md border border-border bg-surface-2 font-mono text-base font-semibold text-text active:bg-accent active:text-accent-fg"
        >
          0
        </button>
        <button
          type="button"
          onClick={onBackspace}
          aria-label="Backspace"
          className="h-10 rounded-md border border-border bg-bg font-mono text-base font-semibold text-text active:bg-surface-2"
        >
          ⌫
        </button>
      </div>
    </div>
  );
}
