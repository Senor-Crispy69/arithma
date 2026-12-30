import { useEffect, useState } from 'react';
import { SECTIONS, SETTINGS_INDEX, type SettingsSection } from '../engine/settings';
import { useDialog } from '../hooks/useDialog';
import type { ScreenId } from '../hooks/useHashRoute';
import { useArithmaStore } from '../state/store';
import { THEME_LIBRARY } from '../themes/themes';
import { Icon } from './Icon';

interface Props {
  onNavigate: (screen: ScreenId) => void;
  onStats: (id: string) => void;
  onSettings: (section?: SettingsSection, query?: string) => void;
  onSound: () => void;
  onZen: () => void;
  onHelp: () => void;
  onClose: () => void;
}

const routes = [
  ['home','Studio'], ['sprint','Sprint setup'], ['library','Trick library'], ['practice','Practice tricks'],
  ['carry','Carry ladder'], ['factoring','Factoring'], ['amc','AMC 10/12'], ['stats','Stats & progress'], ['community','Leaderboards & friends'],
  ['privacy','Privacy policy'],
] as const;

export function CommandPalette({onNavigate,onStats,onSettings,onSound,onZen,onHelp,onClose}: Props) {
  const { updatePrefs } = useArithmaStore();
  const ref = useDialog();
  const [query,setQuery] = useState('');
  const [index,setIndex] = useState(0);
  const items = [
    {label:'Studio settings', hint:'Settings', action:() => onSettings()},
    {label:'Browse themes',hint:'Appearance', action:() => onSettings('Themes')},
    {label:'Weakness finder', hint:'Stats', action:() => onStats('weakness-finder')},
    {label:'Run history & replay', hint:'Stats', action:() => onStats('archive')},
    ...routes.map(([screen,label],i) => ({label, hint:i ? String(i) : 'Home', action:() => onNavigate(screen)})),
    {label:'Toggle Zen mode',hint:'Z',action:onZen},
    {label:'Cycle sound',hint:'M',action:onSound},
    {label:'Keyboard shortcuts',hint:'?',action:onHelp},
    ...SECTIONS.map(section => ({label:section + ' settings',hint:'Settings',action:() => onSettings(section)})),
    ...SETTINGS_INDEX.map(({label,section}) => ({label,hint:section,action:() => onSettings(section,label)})),
    ...THEME_LIBRARY.map(t => ({label:t.name,hint:t.mode + ' theme',action:() => updatePrefs({themeId:t.id})})),
  ].filter(item => query.toLowerCase().trim().split(/\s+/).every(q => (item.label + ' ' + item.hint).toLowerCase().includes(q)));
  function execute(i: number) {
    const item = items[i];
    if (!item) return;
    onClose();
    item.action();
  }
  useEffect(() => {
    document.getElementById('action-' + index)?.scrollIntoView?.({block:'nearest'});
  },[index,query]);

  return (
    <dialog ref={ref} onCancel={onClose} aria-label="Command palette" data-testid="command-palette"
      className="studio-dialog w-[min(35rem,94vw)]" onClick={e => { if (e.currentTarget === e.target) onClose(); }}>
      <div className="palette-search flex items-center gap-3 border-b border-border px-4 py-4 text-muted">
        <Icon name="search" size={21}/>
        <input autoFocus role="combobox" aria-expanded="true" aria-controls="commands"
          aria-activedescendant={items.length ? 'action-' + index : undefined}
          aria-label="Search commands" placeholder="Search actions, settings, themes…"
          value={query} onChange={e => { setQuery(e.target.value); setIndex(0); }}
          className="min-w-0 flex-1 text-text placeholder:text-muted focus-visible:outline-none"
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); execute(index); }
            if (items.length && ['ArrowDown','ArrowUp'].includes(e.key)) {
              e.preventDefault();
              setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
            }
          }}/>
        <button type="button" className="rounded border border-border px-2 py-1 text-xs hover:text-text" onClick={onClose} title="Close commands"><span className="sr-only">Close commands </span>Esc</button>
      </div>
      <div role="listbox" id="commands" aria-label="Commands" className="max-h-[min(52dvh,25rem)] overflow-auto p-2">
        {items.map(({label,hint},i) =>
          <div role="option" id={'action-' + i} key={label + hint} aria-selected={i===index} onPointerMove={() => setIndex(i)}
            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-3 text-sm font-medium aria-selected:bg-surface-2 aria-selected:text-accent"
            onClick={() => execute(i)}>{label}<span className="font-mono text-xs text-muted">{hint}</span></div>)}
      </div>
      {!items.length && <p role="status" className="p-6 text-center text-sm text-muted">No matches. Try “timer” or “theme”.</p>}
      <div className="flex gap-5 border-t border-border px-5 py-3 text-xs text-muted"><span>↑ ↓ Navigate</span><span>↵ Select</span></div>
    </dialog>
  );
}
