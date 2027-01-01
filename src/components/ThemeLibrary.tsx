import { useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { COLOR_KEYS, customThemeError, isCustomTheme, type CustomTheme } from '../engine/palette';
import { applyTheme } from '../hooks/useStudio';
import type { UserPrefs } from '../state/storage';
import { THEME_LIBRARY, resolveTheme, type ThemeDefinition, type ThemeId } from '../themes/themes';

interface ThemeProps {
  prefs: UserPrefs;
  update: (patch: Partial<UserPrefs>) => void;
}

function exportTheme(theme: CustomTheme) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'arithma-theme.json';
  link.click();
  URL.revokeObjectURL(url);
}

function asColors({ tokens: t }: ThemeDefinition): CustomTheme {
  return {
    '--bg': t.bg, '--surface': t.surface, '--accent': t.accent,
    '--text': t.text, '--warn': t.warn, '--danger': t.danger,
  };
}

function ThemeEditor({ prefs, update }: ThemeProps) {
  const applied = resolveTheme(prefs.themeId, prefs.studio.customTheme);
  const [draft, setDraft] = useState(() => asColors(applied));
  const [message, setMessage] = useState('');
  const [readError, setReadError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const problem = customThemeError(draft);

  async function importTheme(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('');
    setReadError('');
    if (file.size > 4096) {
      setReadError('Theme files must be smaller than 4 KB.');
      return;
    }
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!isCustomTheme(data)) {
        setReadError(customThemeError(data) ?? 'Invalid theme.');
        return;
      }
      setDraft(data);
      setMessage('Theme loaded. Choose Save and apply to use it.');
    } catch {
      setReadError('This file could not be read as theme JSON.');
    }
  }

  function edit(key: keyof CustomTheme, color: string) {
    setReadError('');
    setMessage('');
    setDraft({ ...draft, [key]: color });
  }

  return (
    <div className="theme-editor">
      <p>Start from your current palette. Text and ink colors need 4.5∶1 contrast on both backgrounds.</p>
      <div className="theme-editor-preview" style={!problem ? { background: draft['--bg'], color: draft['--text'] } : {}}>
        <span style={!problem ? { background: draft['--surface'] } : {}}>
          72 ÷ 9 = <b style={!problem ? { color: draft['--accent'] } : {}}>8</b>
        </span>
        {!problem && (
          <div>
            <span style={{ color: draft['--warn'] }}>Last 10s</span>
            <span style={{ color: draft['--danger'] }}>Mistake</span>
          </div>
        )}
      </div>
      <div className="theme-colors">
        {COLOR_KEYS.map(key => (
          <div key={key}>
            <input
              type="color"
              aria-label={`Pick ${key}`}
              value={/^#[a-f0-9]{6}$/i.test(draft[key]) ? draft[key] : '#000000'}
              onChange={e => edit(key, e.target.value)}
            />
            <label>{key}
              <input type="text" aria-label={key} value={draft[key]} spellCheck={false} maxLength={7}
                onChange={e => edit(key, e.target.value)} />
            </label>
          </div>
        ))}
      </div>
      <div className="settings-actions">
        <button type="button" className="settings-primary" disabled={!!problem} onClick={() => {
          update({ themeId: 'custom', studio: { ...prefs.studio, customTheme: draft } });
          setMessage('Custom theme applied.');
          setReadError('');
        }}>Save and apply</button>
        <button type="button" onClick={() => input.current?.click()}>Import JSON</button>
        <button type="button" onClick={() => exportTheme(draft)} disabled={!!problem}>Export JSON</button>
        <input type="file" ref={input} data-testid="theme-import" hidden accept=".json,application/json"
          onChange={importTheme} aria-label="Import theme JSON" />
      </div>
      {(readError || problem) && <p className="text-danger" role="alert">{readError || problem}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}

const filters = ['All', 'Light', 'Dark', 'Favorites', 'Custom'] as const;

export function ThemeLibrary({ prefs, update, query }: ThemeProps & { query: string }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>('All');
  const [preview, setPreview] = useState<ThemeDefinition | null>(null);
  const { customTheme, favorites } = prefs.studio;
  const current = resolveTheme(prefs.themeId, customTheme);
  const custom = resolveTheme('custom', customTheme);
  const library = [...THEME_LIBRARY, custom];
  const visible = library.filter(theme => {
    const match = `themes ${theme.name} ${theme.mode} ${theme.description}`.toLowerCase().includes(query);
    return match && (filter === 'All' || (filter === 'Favorites' && favorites.includes(theme.id)) ||
      theme.mode === filter.toLowerCase());
  });

  // Preview only changes rendered tokens. Leaving the picker always restores the saved theme.
  useLayoutEffect(() => {
    if (!preview) return;
    applyTheme(preview);
    return () => applyTheme(resolveTheme(prefs.themeId, customTheme));
  }, [preview, prefs.themeId, customTheme]);

  function favorite(id: ThemeId) {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
    update({ studio: { ...prefs.studio, favorites: next } });
  }

  return (
    <section className="settings-group theme-library" aria-label="Theme library">
      <div className="theme-heading">
        <h3>Themes</h3>
        <span>{preview ? 'Preview' : 'Current'} · {(preview ?? current).name}</span>
      </div>
      <div className="theme-filters" role="group" aria-label="Filter themes">
        {filters.map(label => (
          <button type="button" key={label} aria-pressed={label === filter}
            onClick={() => { setFilter(label); setPreview(null); }}>
            {label}
            {label === 'All' && <span> {library.length}</span>}
          </button>
        ))}
      </div>
      {filter === 'Custom' ? <ThemeEditor prefs={prefs} update={update} /> : (
        <>
          <p>Hover or focus to preview. Select a palette to apply it.</p>
          <div className="theme-grid" onMouseLeave={() => setPreview(null)}>
            {visible.map(theme => {
              const t = theme.tokens;
              const saved = favorites.includes(theme.id);
              return (
                <div key={theme.id} className="theme-card" data-selected={prefs.themeId === theme.id}>
                  <button type="button" aria-pressed={prefs.themeId === theme.id}
                    data-testid={`theme-${theme.id}`}
                    onMouseEnter={() => setPreview(theme)} onMouseLeave={() => setPreview(null)}
                    onFocus={() => setPreview(theme)} onBlur={() => setPreview(null)}
                    onClick={() => { update({ themeId: theme.id }); setPreview(null); }}>
                    <span aria-hidden="true" className="theme-sample" style={{ background: t.bg, color: t.text }}>
                      <span>7 <span style={{ color: t.muted }}>×</span> 8 <b style={{ color: t.accent }}>= 56</b></span>
                    </span>
                    <span className="theme-name">{theme.id === 'custom' ? 'Saved custom theme' : theme.name}</span>
                  </button>
                  <button type="button" aria-label={`Favorite ${theme.name}`} aria-pressed={saved}
                    onClick={() => favorite(theme.id)}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'}
                      stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                      <path d="m12 2 3 6.5 7 .9-5.2 5 1.4 7.1L12 18l-6.2 3.5 1.4-7.1L2 9.4l7-.9Z" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
          {!visible.length && <p role="status">{filter === 'Favorites' ? 'Use the star on a theme to save it here.' : 'No palettes match these filters.'}</p>}
        </>
      )}
    </section>
  );
}
