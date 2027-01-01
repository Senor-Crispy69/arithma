import type { ScreenId } from '../hooks/useHashRoute';
import { useArithmaStore } from '../state/store';
import { Icon } from './Icon';

interface TopBarProps {
  screen: ScreenId;
  onNavigate: (next: ScreenId) => void;
  onOpenSettings: () => void;
  onCommands: () => void;
  onToggleZen: () => void;
  active: boolean;
}

const NAV_LINKS: readonly { id: Exclude<ScreenId, 'privacy'>; label: string; desktopOnly?: boolean }[] = [
  { id: 'home', label: 'Studio' },
  { id: 'sprint', label: 'Sprint', desktopOnly: true },
  { id: 'library', label: 'Tricks' },
  { id: 'practice', label: 'Practice', desktopOnly: true },
  { id: 'carry', label: 'Carry', desktopOnly: true },
  { id: 'factoring', label: 'Factoring', desktopOnly: true },
  { id: 'amc', label: 'AMC', desktopOnly: true },
  { id: 'stats', label: 'Stats' },
  { id: 'community', label: 'Community' },
];

export function TopBar({ screen, onNavigate, onOpenSettings, onCommands, onToggleZen, active }: TopBarProps) {
  const compact = useArithmaStore().state.prefs.studio.landing === 'minimal' && screen === 'home';
  return (
    <header className="shrink-0 border-b border-border/70 bg-bg">
      <div className="stage-px grid h-14 w-full grid-cols-[auto_1fr_auto] items-center gap-2 sm:h-16 xl:grid-cols-[1fr_auto_1fr]">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 justify-self-start rounded-lg"
          aria-label="Arithma Home"
        >
          <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
            <rect width="36" height="36" rx="10" fill="var(--accent)" />
            <path d="M8 12h8m-4-4v8m9-4h7M9 21l6 6m-6 0 6-6m6 1h7m-7 5h7" fill="none" stroke="var(--accent-fg)" strokeWidth="2.3" strokeLinecap="round" />
          </svg>
          <span className="hidden text-[1.4rem] font-bold tracking-[-.055em] sm:block">Arithma</span>
        </button>

        <nav aria-label="Primary navigation" className="flex items-center justify-center gap-0.5 lg:gap-1">
          {NAV_LINKS.filter(link => !compact || !link.desktopOnly).map(({ id, label, desktopOnly }) => (
            <button
              type="button"
              key={id}
              aria-current={screen === id ? 'page' : undefined}
              className={`studio-nav ${desktopOnly ? 'hidden lg:inline-flex' : ''}`}
              title={label}
              aria-label={label}
              onClick={() => onNavigate(id)}
            >
              <Icon name={id} size={17} />
              <span className={compact ? 'hidden md:inline' : 'hidden xl:inline'}>{label}</span>
            </button>
          ))}
        </nav>

        <div className="flex items-center justify-end gap-1 sm:gap-2">
          {active && (
            <button
              type="button"
              title="Zen mode (Z)"
              aria-label="Toggle Zen mode"
              className="studio-nav"
              onClick={onToggleZen}
            >
              <Icon name="zen" />
            </button>
          )}
          <button
            type="button"
            onClick={onCommands}
            aria-label="Command palette"
            title="Command palette (Ctrl/⌘ K)"
            className="flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-muted hover:bg-surface-2 hover:text-text sm:min-h-8 sm:border sm:border-border sm:px-2.5"
          >
            <Icon name="command" size={16} />
            <span aria-hidden="true" className="hidden font-mono text-xs sm:inline">K</span>
          </button>
          <button
            type="button"
            aria-label="Settings"
            title="Settings"
            onClick={onOpenSettings}
            className="studio-nav"
          >
            <Icon name="settings" size={19} />
          </button>
        </div>
      </div>
    </header>
  );
}
