import { useEffect, useState, type ReactNode } from 'react';
import { useCloudSync } from '../state/cloudSync';
import { useArithmaStore } from '../state/store';
import { THEMES_BY_ID } from '../themes/themes';
import { Icon } from './Icon';

interface FooterProps {
  onTheme: () => void;
  onSound: () => void;
  onCommands: () => void;
  onHelp: () => void;
  children: ReactNode;
}

export function FooterBar({ onTheme, onSound, onCommands, onHelp, children }: FooterProps) {
  const { state: { prefs } } = useArithmaStore();
  const cloud = useCloudSync();
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  let statusText = offline ? 'Offline · Local only' : 'Local profile';
  let statusDot = 'bg-success';
  if (cloud.user) {
    if (cloud.syncStatus === 'offline-queued') {
      statusText = cloud.queuedCount > 0 ? `Offline · ${cloud.queuedCount} queued` : 'Offline · Local only';
      statusDot = 'bg-warn';
    } else if (offline || cloud.syncStatus === 'offline-local') {
      statusText = cloud.queuedCount > 0 ? `Offline · ${cloud.queuedCount} queued` : 'Offline · Local only';
      statusDot = 'bg-warn';
    } else if (cloud.syncStatus === 'syncing') {
      statusText = 'Syncing…';
      statusDot = 'bg-accent';
    } else if (cloud.syncStatus === 'error') {
      statusText = cloud.queuedCount > 0 ? `Sync error · ${cloud.queuedCount} queued` : 'Sync error';
      statusDot = 'bg-danger';
    } else {
      statusText = cloud.profile?.handle ? `Synced · @${cloud.profile.handle}` : 'Synced';
      statusDot = 'bg-success';
    }
  }

  return (
    <footer className="w-full shrink-0 border-t border-border/70 bg-bg text-xs text-muted">
      <div className="stage-px flex min-h-11 w-full items-center justify-between gap-2 sm:min-h-12 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className="flex items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={onTheme}
            aria-label={'Themes · ' + THEMES_BY_ID[prefs.themeId].name}
            title="Themes (T to cycle)"
            className="flex items-center gap-2 py-2 hover:text-text"
          >
            <span className="flex -space-x-1" aria-hidden="true">
              {['bg-surface', 'bg-text', 'bg-accent'].map(c => (
                <span key={c} className={'size-3.5 rounded-full border border-border ' + c} />
              ))}
            </span>
            <span className="hidden sm:inline">{THEMES_BY_ID[prefs.themeId].name}</span>
          </button>
          <button
            type="button"
            onClick={onSound}
            aria-label={'Sound ' + prefs.sound}
            title="Sound (M)"
            className="flex items-center gap-2 py-2 hover:text-text"
          >
            <Icon name={prefs.sound === 'off' ? 'muted' : 'volume'} size={15} />
            <span className="hidden sm:inline">Sound {prefs.sound}</span>
          </button>
        </div>

        <div className="hidden items-center gap-5 lg:flex">
          <button type="button" onClick={onCommands} className="hover:text-text">
            <kbd>esc</kbd> Commands
          </button>
          <button type="button" onClick={onHelp} className="hover:text-text">
            <kbd>?</kbd> Shortcuts
          </button>
          <a href="#/privacy" className="hover:text-text">
            Privacy
          </a>
        </div>

        <div className="flex items-center justify-end gap-3 sm:gap-5">
          <span role="status" className="flex items-center gap-2">
            <span className={'size-1.5 rounded-full ' + statusDot} />
            {statusText}
          </span>
          {children}
        </div>
      </div>
    </footer>
  );
}
