import type { ScreenId } from '../hooks/useHashRoute';
import type { SoundMode } from '../state/storage';
import { THEMES_BY_ID, type ThemeId } from '../themes/themes';

interface TopBarProps {
  screen: ScreenId;
  onNavigate: (next: ScreenId) => void;
  themeId: ThemeId;
  onCycleTheme: () => void;
  sound: SoundMode;
  soundUnavailable: boolean;
  onCycleSound: () => void;
  zen: boolean;
  onToggleZen: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

const NAV_ITEMS: readonly { id: ScreenId; label: string; keycap: string }[] = [
  { id: 'sprint', label: 'Sprint', keycap: '1' },
  { id: 'library', label: 'Library', keycap: '2' },
  { id: 'practice', label: 'Practice', keycap: '3' },
  { id: 'stats', label: 'Stats', keycap: '4' },
];

export function TopBar({
  screen,
  onNavigate,
  themeId,
  onCycleTheme,
  sound,
  soundUnavailable,
  onCycleSound,
  zen,
  onToggleZen,
  onOpenSettings,
  onOpenShortcuts,
}: TopBarProps) {
  const theme = THEMES_BY_ID[themeId];
  const soundLabel = soundUnavailable
    ? 'Audio unavailable'
    : sound === 'off'
      ? 'Sound: Off'
      : sound === 'subtle'
        ? 'Sound: Subtle'
        : 'Sound: On';

  return (
    <header className="border-b border-border bg-surface/90">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('sprint')}
            className="flex items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-surface-2"
            aria-label="CALX Home"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="64" height="64" rx="14" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="3" />
              <path d="M21 15v12M15 21h12" stroke="var(--accent)" strokeWidth="5" strokeLinecap="square" />
              <path d="M37 21h12" stroke="var(--text)" strokeWidth="5" strokeLinecap="square" />
              <circle cx="21" cy="43" r="5" fill="var(--accent)" />
              <path d="M37 39h12M37 47h12" stroke="var(--text)" strokeWidth="5" strokeLinecap="square" />
            </svg>
            <span className="font-mono text-sm font-bold tracking-widest text-text">CALX</span>
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium sm:text-sm ${
                    active
                      ? 'bg-accent text-accent-fg'
                      : 'text-muted hover:bg-surface-2 hover:text-text'
                  }`}
                >
                  <span>{item.label}</span>
                  <kbd
                    className={`hidden rounded border px-1 font-mono text-[10px] sm:inline-block ${
                      active
                        ? 'border-accent-fg/30 bg-accent-fg/15 text-accent-fg'
                        : 'border-border bg-bg text-muted'
                    }`}
                  >
                    {item.keycap}
                  </kbd>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCycleTheme}
            title={`Theme: ${theme.name} (T)`}
            className="hidden rounded-md border border-border bg-surface-2 px-2 py-1 text-xs font-medium text-text hover:border-accent sm:inline-flex items-center gap-1.5"
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full border border-border"
              style={{ backgroundColor: 'var(--accent)' }}
              aria-hidden="true"
            />
            <span className="sr-only">Theme: </span>
            <span>{theme.name}</span>
          </button>

          <button
            type="button"
            onClick={onCycleSound}
            disabled={soundUnavailable}
            title={`${soundLabel} (M)`}
            className="rounded-md border border-border bg-surface-2 px-2 py-1 font-mono text-xs text-text hover:border-accent disabled:opacity-50"
          >
            {soundUnavailable
              ? 'Audio Off'
              : sound === 'off'
                ? 'Muted'
                : sound === 'subtle'
                  ? 'Sound 1'
                  : 'Sound 2'}
          </button>

          <button
            type="button"
            onClick={onToggleZen}
            aria-pressed={zen}
            title="Toggle Zen Mode (Z)"
            className="hidden rounded-md border border-border bg-surface-2 px-2 py-1 font-mono text-xs text-text hover:border-accent sm:inline-flex"
          >
            Zen
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className="hidden rounded-md border border-border bg-surface-2 px-2 py-1 font-mono text-xs text-muted hover:text-text sm:inline-flex"
          >
            ?
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className="rounded-md border border-border bg-surface-2 px-2.5 py-1 text-xs font-medium text-text hover:border-accent"
          >
            Settings
          </button>
        </div>
      </div>
    </header>
  );
}
