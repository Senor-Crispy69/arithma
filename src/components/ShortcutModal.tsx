import { useEffect } from 'react';

interface ShortcutModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    title: 'Global Navigation (Outside Runs)',
    items: [
      ['1 – 7', 'Switch Sprint, Tricks, Practice, Carry, Factoring, AMC, Stats'],
      ['T', 'Cycle through the 6 light & dark themes'],
      ['?', 'Toggle this shortcuts reference'],
    ],
  },
  {
    title: 'Anytime (Including Active Runs)',
    items: [
      ['Z', 'Toggle distraction-free Zen mode'],
      ['M', 'Cycle sound mode (Off / Subtle / On)'],
      ['Esc', 'Abort Sprint, end Practice / Factoring / AMC set, or close dialog'],
    ],
  },
  {
    title: 'Protocol Run Controls',
    items: [
      ['Enter', 'Start run from setup or restart from summary'],
      ['0 – 9 / x, y', 'Auto-submits immediately on exact arithmetic or factored match'],
      ['H', 'Practice / Factoring / AMC: reveal next progressive hint step'],
      ['R / Space', 'Reveal worked derivation & answer, or advance to next problem'],
    ],
  },
] as const;

export function ShortcutModal({ open, onClose }: ShortcutModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
    >
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-5 shadow-lg">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 id="shortcuts-title" className="text-base font-semibold text-text">
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-border bg-surface-2 px-2.5 py-1 text-xs font-medium text-text hover:border-accent"
          >
            Close (Esc)
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                {group.title}
              </h3>
              <ul className="mt-2 space-y-1.5">
                {group.items.map(([keys, desc]) => (
                  <li key={keys} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-text">{desc}</span>
                    <kbd className="shrink-0 rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-accent">
                      {keys}
                    </kbd>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
