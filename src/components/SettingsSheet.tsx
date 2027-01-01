import { useLayoutEffect, useRef, useState } from 'react';
import '@fontsource-variable/manrope';
import '@fontsource-variable/roboto-mono';
import '../themes/studio.css';
import '../themes/settings.css';
import { SECTIONS, STUDIO_GROUPS, type Control, type SettingsSection, type StudioSettings } from '../engine/settings';
import { useCloudSync } from '../state/cloudSync';
import type { UserPrefs } from '../state/storage';
import { soundEngine } from '../utils/sound';
import { ProtocolSettings } from './ProtocolSettings';
import { ThemeLibrary } from './ThemeLibrary';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  prefs: UserPrefs;
  soundUnavailable: boolean;
  onUpdatePrefs: (patch: Partial<UserPrefs>) => void;
  onResetAll: () => void;
  onOpenStatsPortability?: () => void;
  initialSection?: SettingsSection;
  initialQuery?: string;
}

interface ControlProps {
  spec: Control;
  value: boolean | number | string;
  change: (value: Control['initial']) => void;
}

function Setting({ spec, value, change }: ControlProps) {
  const label = spec.label;
  return (
    <label className="setting-row">
      <span>{label}{spec.help && <small>{spec.help}</small>}</span>
      {spec.kind === 'flag' && (
        <input type="checkbox" role="switch" aria-label={label} checked={!!value}
          onChange={e => change(e.target.checked)} />
      )}
      {spec.kind === 'pick' && (
        <select aria-label={label} value={String(value)} onChange={e => change(spec.choices[e.target.selectedIndex]!)}>
          {spec.choices.map(choice => (
            <option key={choice} value={choice}>
              {choice === 'tab-enter' ? 'Tab + Enter' : choice === 'escape' ? 'Esc' : choice}
            </option>
          ))}
        </select>
      )}
      {spec.kind === 'range' && (
        <span className="setting-range">
          <input type="range" aria-label={label} min={spec.min} max={spec.max} step={spec.step}
            value={Number(value)} onChange={e => change(e.target.valueAsNumber)} />
          <span>{value}{spec.unit}</span>
        </span>
      )}
    </label>
  );
}

const descriptions = {
  Behavior: 'Set the rules for each run.',
  Input: 'Fine-tune the answer field and touch keypad.',
  Appearance: 'Fonts are stored offline with the app.',
  HUD: 'Choose what stays on screen during a run.',
  Stats: 'Set the default view for charts, history and personal records.',
  Data: 'This browser saves your runs and preferences for offline use.',
  Audio: 'Sound cues are synthesized locally.',
};

function SettingsDialog({
  prefs, onClose, soundUnavailable, onUpdatePrefs: update, onResetAll, onOpenStatsPortability,
  initialSection = 'Behavior', initialQuery = '',
}: SettingsSheetProps) {
  const cloud = useCloudSync();
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(initialSection);
  const [search, setSearch] = useState(initialQuery);
  const [confirmReset, setConfirmReset] = useState(false);
  const [unavailable, setUnavailable] = useState(soundUnavailable);
  const q = search.trim().toLowerCase();
  const themeMode = selected === 'Themes';
  const globalSearch = q !== '' && !themeMode;

  useLayoutEffect(() => {
    const el = dialog.current!;
    if (typeof el.showModal === 'function') el.showModal();
    else el.open = true;
    return () => el.close?.();
  }, []);

  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
    setConfirmReset(false);
  }, [q, selected]);

  function previewSound() {
    const mode = prefs.sound === 'off' ? 'subtle' : prefs.sound;
    soundEngine.playKey(mode);
    soundEngine.playFinish(mode, false);
    setUnavailable(soundEngine.isUnavailable());
  }

  function changeControl(key: string, value: Control['initial']) {
    const studio: StudioSettings = { ...prefs.studio, [key]: value };
    if (key === 'autoRestartMistake' && value) studio.suddenDeath = false;
    if (key === 'suddenDeath' && value) studio.autoRestartMistake = false;
    update({ studio });
  }

  function controls(section: keyof typeof STUDIO_GROUPS) {
    const match = (text: string) => `${section} ${text}`.toLowerCase().includes(q);
    const fields = Object.entries(STUDIO_GROUPS[section]).map(([key, spec]) => {
      if (!match(`${spec.label} ${spec.help} ${spec.kind === 'pick' ? spec.choices.join(' ') : ''}`)) return null;
      const value = prefs.studio[key as keyof typeof prefs.studio];
      if (typeof value === 'object') return null;
      return <Setting key={key} spec={spec} value={value} change={next => changeControl(key, next)} />;
    });
    const audio = section === 'Audio' && match('sound level volume preview');
    const motion = section === 'Appearance' && match('reduced motion animations');
    const keypad = section === 'Input' && match('touch keypad');
    const data = section === 'Data' && match('JSON CSV export backup import restore reset local storage cloud sync');
    if (!fields.some(Boolean) && !audio && !motion && !keypad && !data) return null;
    return (
      <section key={section} className="settings-group">
        <h3>{section === 'HUD' ? 'Live HUD' : section === 'Data' ? 'Data & sync' : section}</h3>
        <p>{descriptions[section]}</p>
        {audio && (
          <>
            <label className="setting-row">
              <span>Sound level</span>
              <select value={prefs.sound} disabled={unavailable} onChange={e => {
                const sound = e.target.value as UserPrefs['sound'];
                soundEngine.playKey(sound);
                setUnavailable(soundEngine.isUnavailable());
                update({ sound: soundEngine.isUnavailable() ? 'off' : sound });
              }}>
                <option value="off">Off</option><option value="subtle">Subtle</option><option value="on">On</option>
              </select>
            </label>
            <div className="settings-actions">
              <button type="button" disabled={unavailable} onClick={previewSound}>Preview sound</button>
              {unavailable && <p role="alert">Audio is unavailable in this browser.</p>}
            </div>
          </>
        )}
        {motion && (
          <label className="setting-row">
            <span>Reduced motion</span>
            <select value={prefs.reducedMotion} onChange={e => update({ reducedMotion: e.target.value as UserPrefs['reducedMotion'] })}>
              <option value="auto">Follow device</option><option value="on">On</option><option value="off">Off</option>
            </select>
          </label>
        )}
        {keypad && (
          <label className="setting-row">
            <span>Touch keypad</span>
            <select value={prefs.keypad} onChange={e => update({ keypad: e.target.value as UserPrefs['keypad'] })}>
              <option value="auto">Auto</option><option value="always">Always</option><option value="never">Never</option>
            </select>
          </label>
        )}
        {fields}
        {data && (
          <div className="settings-data">
            <h4>Cloud sync</h4>
            {!cloud.isConfigured && (
              <p>Local profile · Sync is unavailable in this build. Download a JSON backup to move your history to another device.</p>
            )}
            {cloud.isConfigured && !cloud.user && (
              <>
                <p>
                  Sign in to sync runs, private replays, mastery and settings. Claim a cloud handle in Community to publish scores.
                </p>
                <div className="settings-actions">
                  <button
                    type="button"
                    className="settings-primary"
                    disabled={!cloud.online || cloud.authLoading}
                    onClick={() => void cloud.signIn('google')}
                  >
                    Continue with Google
                  </button>
                  <button
                    type="button"
                    disabled={!cloud.online || cloud.authLoading}
                    onClick={() => void cloud.signIn('github')}
                  >
                    Continue with GitHub
                  </button>
                </div>
                {cloud.authError && <p role="alert" className="text-danger">{cloud.authError}</p>}
              </>
            )}
            {cloud.isConfigured && cloud.user && (
              <>
                <p>
                  Signed in as <strong>{cloud.profile?.handle ? `@${cloud.profile.handle}` : cloud.user.email ?? 'Arithma player'}</strong> ·{' '}
                  {cloud.syncStatus === 'syncing'
                    ? 'Syncing…'
                    : cloud.syncStatus === 'offline-queued'
                      ? `Offline · ${cloud.queuedCount} queued`
                      : cloud.syncStatus === 'offline-local'
                        ? 'Offline'
                        : cloud.syncStatus === 'error'
                          ? `Sync error${cloud.queuedCount > 0 ? ` (${cloud.queuedCount} queued)` : ''}${cloud.syncError ? `: ${cloud.syncError}` : ''}`
                          : 'Synced'}
                  {cloud.lastSyncedAt && cloud.syncStatus === 'synced'
                    ? ` (${new Date(cloud.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                    : ''}
                </p>
                <div className="settings-actions">
                  <button
                    type="button"
                    disabled={!cloud.online || cloud.syncStatus === 'syncing'}
                    onClick={() => void cloud.syncNow()}
                  >
                    Sync now
                  </button>
                  <button type="button" onClick={() => void cloud.signOut()}>
                    Sign out
                  </button>
                </div>
              </>
            )}
            <div className="settings-actions">
              {onOpenStatsPortability && (
                <button type="button" onClick={() => { onClose(); onOpenStatsPortability(); }}>
                  Export JSON / CSV or import backup ↗
                </button>
              )}
              <a href="#/privacy" onClick={onClose} className="text-xs font-medium text-accent underline underline-offset-2">
                Privacy policy
              </a>
            </div>
            <h4>Reset local data</h4>
            <p>This clears local runs, progress, friends and queued uploads. Your theme and studio preferences stay in place. Cloud records can return on sync.</p>
            <div className="settings-actions">
              {confirmReset ? (
                <>
                  <button type="button" className="text-danger" onClick={() => { onResetAll(); setConfirmReset(false); }}>
                    Click again to permanently clear history
                  </button>
                  <button type="button" onClick={() => setConfirmReset(false)}>Cancel</button>
                </>
              ) : (
                <button type="button" className="text-danger" onClick={() => setConfirmReset(true)}>Reset Local Data</button>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <dialog
      ref={dialog} className="settings-dialog" aria-labelledby="settings-title"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      }}
      onClick={e => { if (e.target === dialog.current) onClose(); }}
    >
      <div className="settings-frame">
        <div className="settings-heading">
          <h2 id="settings-title">Studio settings</h2>
          <label className="settings-search">
            <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="6.5" /><path d="m15 15 6 6" />
            </svg>
            <input type="search" aria-label={themeMode ? 'Search themes' : 'Search settings'}
              value={search} onChange={e => setSearch(e.target.value)}
              placeholder={themeMode ? 'Search themes' : 'Search all settings'} />
          </label>
          <button type="button" onClick={onClose} aria-label="Close settings" title="Close (Esc)">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M6 18 18 6" />
            </svg>
          </button>
        </div>

        <nav className="settings-nav" aria-label="Settings categories">
          {SECTIONS.map((section, i) => (
            <button type="button" key={section}
              aria-pressed={!globalSearch && selected === section}
              onClick={e => {
                setSelected(section); setSearch('');
                e.currentTarget.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
              }}>
              <span aria-hidden="true">0{i + 1}</span>{section}
            </button>
          ))}
        </nav>
        <div ref={panel} className="settings-panel" tabIndex={0} role="region" aria-label="Settings options">
          {SECTIONS.map(section => {
            if (!globalSearch && section !== selected) return null;
            if (section === 'Protocols') return <ProtocolSettings key={section} query={q} prefs={prefs} update={update} />;
            if (section === 'Themes') return <ThemeLibrary key={section} prefs={prefs} query={q} update={update} />;
            return controls(section);
          })}
          {globalSearch && <p className="settings-empty" role="status">No settings match “{search}”. Try “timer” or “keypad”.</p>}
        </div>
      </div>
    </dialog>
  );
}

export function SettingsSheet(props: SettingsSheetProps) {
  return props.open ? <SettingsDialog {...props} /> : null;
}
