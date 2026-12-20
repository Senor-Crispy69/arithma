import type React from 'react';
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

const NAV_ITEMS: readonly { id: ScreenId; label: string; keycap: string; badge?: string }[] = [
  { id: 'sprint', label: 'Sprint', keycap: '1' },
  { id: 'library', label: 'Tricks', keycap: '2', badge: '42' },
  { id: 'practice', label: 'Practice', keycap: '3' },
  { id: 'carry', label: 'Carry', keycap: '4' },
  { id: 'factoring', label: 'Factoring', keycap: '5' },
  { id: 'amc', label: 'AMC', keycap: '6' },
  { id: 'stats', label: 'Stats', keycap: '7' },
];

const iconBtn =
  'h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40';

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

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
  const themeShort = theme.name.split(' ')[0] ?? theme.name;
  const soundLabel = soundUnavailable
    ? 'Audio unavailable'
    : sound === 'off'
      ? 'Sound: Off'
      : sound === 'subtle'
        ? 'Sound: Subtle'
        : 'Sound: On';

  return (
    <header className="shrink-0 border-b border-border bg-bg">
      <div className="mx-auto grid h-16 w-full max-w-[88rem] grid-cols-[auto_1fr_auto] items-center gap-2 px-2.5 sm:px-6 xl:grid-cols-[1fr_auto_1fr]">
        {/* Brand */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-3 rounded-lg p-1 pr-2 text-left transition-colors hover:bg-surface-2"
            aria-label="Arithma Home"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
              <svg width="18" height="18" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <path d="M21 13v16M13 21h16" stroke="var(--text)" strokeWidth="5" strokeLinecap="square" />
                <path d="M37 21h14" stroke="var(--text)" strokeWidth="5" strokeLinecap="square" />
                <circle cx="21" cy="43" r="5" fill="var(--accent)" />
                <path d="M37 38h14M37 48h14" stroke="var(--text)" strokeWidth="5" strokeLinecap="square" />
              </svg>
            </span>
            <span className="hidden text-base font-semibold tracking-tight text-text sm:inline">Arithma</span>
          </button>
        </div>

        {/* Centered tabs */}
        <nav
          aria-label="Primary navigation"
          className="flex min-w-0 items-center justify-start gap-0.5 self-stretch overflow-x-auto [scrollbar-width:none] sm:gap-1 lg:justify-center"
        >
          {NAV_ITEMS.map((item) => {
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-keyshortcuts={item.keycap}
                title={`${item.label} (${item.keycap})`}
                className={`relative flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium transition-colors sm:px-2.5 sm:text-sm ${
                  active ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="hidden rounded-full bg-surface-2 px-1.5 py-px font-mono text-[10px] leading-4 text-muted sm:inline">
                    {item.badge}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-2 -bottom-3 h-[2px] rounded-full bg-text transition-all duration-300 ${
                    active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Right controls */}
        <div className="flex items-center justify-end gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onToggleZen}
            aria-pressed={zen}
            aria-label="Toggle Zen mode"
            title="Zen mode (Z)"
            className={`${iconBtn} hidden sm:inline-flex`}
          >
            <Icon>
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </Icon>
          </button>

          <button
            type="button"
            onClick={onCycleSound}
            disabled={soundUnavailable}
            aria-label={soundLabel}
            title={`${soundLabel} (M)`}
            className={`${iconBtn} hidden sm:inline-flex`}
          >
            <Icon>
              <path d="M11 5 6 9H2v6h4l5 4V5Z" />
              {sound === 'off' || soundUnavailable ? (
                <>
                  <path d="m22 9-6 6" />
                  <path d="m16 9 6 6" />
                </>
              ) : (
                <>
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  {sound === 'on' && <path d="M19 5a10 10 0 0 1 0 14" />}
                </>
              )}
            </Icon>
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className={`${iconBtn} hidden lg:inline-flex`}
          >
            <Icon>
              <rect x="2" y="6" width="20" height="12" rx="2" />
              <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
            </Icon>
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            title={`Theme: ${theme.name} (T)`}
            className="hidden h-9 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-text sm:inline-flex"
          >
            <span className="flex items-center -space-x-1" aria-hidden="true">
              <span
                className="h-3 w-3 rounded-full border border-border"
                style={{ backgroundColor: theme.tokens.bg }}
              />
              <span
                className="h-3 w-3 rounded-full border border-border"
                style={{ backgroundColor: theme.tokens.surface2 }}
              />
              <span
                className="h-3 w-3 rounded-full border border-border"
                style={{ backgroundColor: theme.tokens.accent }}
              />
            </span>
            <span className="sr-only">Theme: </span>
            <span className="hidden lg:inline text-text">{themeShort}</span>
            <span className="sr-only lg:hidden">{themeShort}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-2.5 text-sm text-text transition-colors hover:border-muted sm:px-3"
          >
            <Icon>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </Icon>
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </div>
    </header>
  );
}
