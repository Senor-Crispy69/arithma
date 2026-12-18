import { useEffect, useState } from 'react';
import {
  THEMES,
  type ThemeId,
} from '../themes/themes';
import type {
  KeypadMode,
  ReducedMotionMode,
  SoundMode,
  UserPrefs,
} from '../state/storage';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  prefs: UserPrefs;
  soundUnavailable: boolean;
  onUpdatePrefs: (patch: Partial<UserPrefs>) => void;
  onResetAll: () => void;
  onOpenStatsPortability?: () => void;
}

export function SettingsSheet({
  open,
  onClose,
  prefs,
  soundUnavailable,
  onUpdatePrefs,
  onResetAll,
  onOpenStatsPortability,
}: SettingsSheetProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!open) setConfirmReset(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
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
      aria-labelledby="settings-title"
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-surface p-5 shadow-lg">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 id="settings-title" className="text-base font-semibold text-text">
            Studio Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-border bg-surface-2 px-2.5 py-1 text-xs font-medium text-text hover:border-accent"
          >
            Close (Esc)
          </button>
        </div>

        <div className="mt-4 space-y-5">
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Theme (3 Light • 3 Dark)
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {THEMES.map((theme) => {
                const selected = prefs.themeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ themeId: theme.id as ThemeId })}
                    aria-pressed={selected}
                    className={`flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs ${
                      selected
                        ? 'border-accent bg-surface-2 font-semibold text-text'
                        : 'border-border bg-bg text-muted hover:text-text'
                    }`}
                  >
                    <span>
                      <span className="block text-text">{theme.name}</span>
                      <span className="text-[11px] text-muted capitalize">{theme.mode}</span>
                    </span>
                    <span
                      className="h-4 w-4 rounded-full border border-border"
                      style={{ backgroundColor: theme.tokens.accent }}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Sound
              </h3>
              <div className="mt-2 flex flex-col gap-1">
                {(['off', 'subtle', 'on'] as const satisfies readonly SoundMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={soundUnavailable && mode !== 'off'}
                    onClick={() => onUpdatePrefs({ sound: mode })}
                    aria-pressed={prefs.sound === mode}
                    className={`rounded border px-2.5 py-1.5 text-left text-xs capitalize ${
                      prefs.sound === mode
                        ? 'border-accent bg-accent text-accent-fg font-semibold'
                        : 'border-border bg-surface-2 text-text'
                    } disabled:opacity-40`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Reduced Motion
              </h3>
              <div className="mt-2 flex flex-col gap-1">
                {(['auto', 'on', 'off'] as const satisfies readonly ReducedMotionMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdatePrefs({ reducedMotion: mode })}
                    aria-pressed={prefs.reducedMotion === mode}
                    className={`rounded border px-2.5 py-1.5 text-left text-xs capitalize ${
                      prefs.reducedMotion === mode
                        ? 'border-accent bg-accent text-accent-fg font-semibold'
                        : 'border-border bg-surface-2 text-text'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Touch Keypad
              </h3>
              <div className="mt-2 flex flex-col gap-1">
                {(['auto', 'always', 'never'] as const satisfies readonly KeypadMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdatePrefs({ keypad: mode })}
                    aria-pressed={prefs.keypad === mode}
                    className={`rounded border px-2.5 py-1.5 text-left text-xs capitalize ${
                      prefs.keypad === mode
                        ? 'border-accent bg-accent text-accent-fg font-semibold'
                        : 'border-border bg-surface-2 text-text'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="border-t border-border pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Data &amp; Backups
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {onOpenStatsPortability && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStatsPortability();
                  }}
                  className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-accent"
                >
                  Open Export / Import in Stats →
                </button>
              )}

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="rounded-md border border-danger/50 bg-surface-2 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger hover:text-accent-fg"
                >
                  Reset Local Data
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetAll();
                      setConfirmReset(false);
                    }}
                    className="rounded-md bg-danger px-3 py-1.5 text-xs font-semibold text-bg"
                  >
                    Click again to permanently clear history
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
