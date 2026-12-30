import { useArithmaStore } from '../state/store';
import { DigitGrid } from './DigitGrid';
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
export function AlgebraKeypad({
  onToken,
  onBackspace,
  onClear,
  actions,
}: AlgebraKeypadProps) {
  const { state } = useArithmaStore();
  const tokens = state.prefs.studio.algebraOrder === 'operators first'
    ? [...ALGEBRA_TOKENS.slice(4), ...ALGEBRA_TOKENS.slice(0, 4)]
    : ALGEBRA_TOKENS;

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
        {tokens.map((tok) => (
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

      <DigitGrid onDigit={onToken} onClear={onClear} onBackspace={onBackspace} />
    </div>
  );
}
