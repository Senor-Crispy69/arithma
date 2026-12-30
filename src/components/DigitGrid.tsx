import { useArithmaStore } from '../state/store';

const DIGITS = {
  phone: '123456789',
  calculator: '789456123',
};

interface DigitGridProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
}

export function DigitGrid({ onDigit, onBackspace, onClear }: DigitGridProps) {
  const { state: { prefs: { studio } } } = useArithmaStore();
  const left = studio.backspaceSide === 'left';
  const keys = [
    ...DIGITS[studio.padLayout].split(''),
    left ? 'Backspace' : 'Clear', '0', left ? 'Clear' : 'Backspace',
  ];
  return (
    <div className="digit-grid grid grid-cols-3">
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={key}
          onClick={key === 'Backspace' ? onBackspace : key === 'Clear' ? onClear : () => onDigit(key)}
          className={key.length === 1 ? 'digit-key' : 'edit-key'}
        >
          {key === 'Backspace' ? '⌫' : key}
        </button>
      ))}
    </div>
  );
}

