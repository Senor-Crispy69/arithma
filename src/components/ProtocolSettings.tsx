import { useState, type ReactNode } from 'react';
import { AMC_TOPICS } from '../engine/amc';
import { CARRY_RUNGS } from '../engine/carry';
import { FACTORING_TOPICS } from '../engine/factoring';
import { detectPresetId, SPRINT_PRESETS } from '../engine/sprint';
import { ALL_TRICKS, TRICK_FAMILIES } from '../engine/tricks';
import type { OperandRangePair, PracticeScope } from '../engine/types';
import type { UserPrefs } from '../state/storage';

interface ProtocolSettingsProps {
  prefs: UserPrefs;
  query: string;
  update: (patch: Partial<UserPrefs>) => void;
}

function BoundInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      min={1}
      max={9999}
      value={draft ?? value}
      onChange={e => {
        const field = e.target;
        setDraft(field.value);
        if (field.value && field.validity.valid) onChange(field.valueAsNumber);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

const times = [30, 60, 120, 180, 300] as const;
const longTimes = [60, 120, 180, 300] as const;
const difficulties = ['mixed', 'early', 'mid', 'late'] as const;
const operations = { add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division' } as const;

const practiceScopes: { title: string; value: PracticeScope }[] = [
  { title: 'All tricks', value: { kind: 'all' } },
  ...TRICK_FAMILIES.map(({ id, title }) => ({ title, value: { kind: 'family' as const, familyId: id } })),
  ...ALL_TRICKS.map(({ id, title }) => ({ title, value: { kind: 'trick' as const, trickId: id } })),
];

function scopeId(scope: PracticeScope): string {
  if (scope.kind === 'family') return scope.familyId;
  if (scope.kind === 'trick') return scope.trickId;
  return 'all';
}

function choose<const T extends string | number>(
  options: readonly T[], current: T, commit: (value: T) => void, titles?: readonly string[],
) {
  return (
    <select value={current} onChange={e => commit(options[e.target.selectedIndex]!)}>
      {options.map((option, i) => (
        <option key={option} value={option}>{titles?.[i] ?? (typeof option === 'number' ? `${option}s` : option)}</option>
      ))}
    </select>
  );
}

function toggle(value: boolean, commit: (next: boolean) => void, disabled = false) {
  return <input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={e => commit(e.target.checked)} />;
}

export function ProtocolSettings({ prefs, query, update }: ProtocolSettingsProps) {
  const { lastSprintConfig: sprint, lastPracticeSetup: practice, lastFactoringSetup: factoring,
          lastAmcSetup: amc, lastCarrySetup: carry } = prefs;
  const setSprint = (patch: Partial<typeof sprint>) => update({ lastSprintConfig: { ...sprint, ...patch } });

  function row(label: string, field: ReactNode) {
    if (query && !`protocols ${label}`.toLowerCase().includes(query)) return null;
    return <label className="setting-row" key={label}><span>{label}</span>{field}</label>;
  }

  function bound(group: 'addRange' | 'mulRange', key: keyof OperandRangePair, value: number) {
    const range = { ...sprint[group], [key]: value };
    for (const side of ['A', 'B'] as const) {
      if (range[`min${side}`] <= range[`max${side}`]) continue;
      if (key.startsWith('min')) range[`max${side}`] = value;
      else range[`min${side}`] = value;
    }
    const next = { ...sprint, [group]: range };
    setSprint({ [group]: range, presetId: detectPresetId(next.addRange, next.mulRange) });
  }

  return (
    <section className="settings-group">
      <h3>Protocols</h3>
      <p>Set the starting options for your next session. Starting a run also saves its setup here.</p>
      {row('Sprint duration', choose(times, sprint.durationSeconds, durationSeconds => setSprint({ durationSeconds })))}
      {row('Sprint preset',
        <select value={sprint.presetId} onChange={e => {
          const presetId = e.target.value as keyof typeof SPRINT_PRESETS;
          setSprint({ presetId, ...SPRINT_PRESETS[presetId] });
        }}>
          {Object.keys(SPRINT_PRESETS).map(id => <option key={id} value={id}>{id}</option>)}
          <option value="custom" disabled>Custom</option>
        </select>,
      )}
      {(['add', 'sub', 'mul', 'div'] as const).map(op => {
        const enabled = sprint.operations.includes(op);
        return row(`Sprint · ${operations[op]}`, toggle(enabled, checked =>
          setSprint({ operations: checked ? [...sprint.operations, op] : sprint.operations.filter(x => x !== op) }),
          enabled && sprint.operations.length === 1,
        ));
      })}
      {(['addRange', 'mulRange'] as const).map(group =>
        (['minA', 'maxA', 'minB', 'maxB'] as const).map(key => row(
          `${group === 'addRange' ? 'Addition / subtraction' : 'Multiplication / division'} · ${key[3]} ${key.slice(0, 3)}`,
          <BoundInput value={sprint[group][key]} onChange={n => bound(group, key, n)} />,
        )),
      )}
      {row('Practice scope', choose(practiceScopes.map(s => scopeId(s.value)), scopeId(practice.scope), id =>
        update({ lastPracticeSetup: { ...practice, scope: practiceScopes.find(s => scopeId(s.value) === id)!.value } }),
        practiceScopes.map(s => s.title),
      ))}
      {row('Timed practice', toggle(practice.timed, timed => update({ lastPracticeSetup: { ...practice, timed } })))}
      {row('Practice duration', choose(times, practice.durationSeconds, durationSeconds => update({ lastPracticeSetup: { ...practice, durationSeconds } })))}
      {row('Carry rung', choose(
        ['all', ...CARRY_RUNGS.map(r => r.id)] as const, carry.scope.kind === 'all' ? 'all' : carry.scope.rungId,
        id => update({ lastCarrySetup: { ...carry, scope: id === 'all' ? { kind: 'all' } : { kind: 'rung', rungId: id } } }),
        ['All rungs', ...CARRY_RUNGS.map(r => r.title)],
      ))}
      {row('Carry strategy', choose(['anchor-bump', 'look-ahead'], carry.strategy, strategy => update({ lastCarrySetup: { ...carry, strategy } })))}
      {row('Carry scaffolding', choose(['auto', 'split', 'ghost', 'raw'], carry.scaffoldMode, scaffoldMode => update({ lastCarrySetup: { ...carry, scaffoldMode } })))}
      {row('Timed carry', toggle(carry.timed, timed => update({ lastCarrySetup: { ...carry, timed } })))}
      {row('Carry duration', choose(longTimes, carry.durationSeconds, durationSeconds => update({ lastCarrySetup: { ...carry, durationSeconds } })))}
      {row('Factoring identity', choose(
        ['all', ...FACTORING_TOPICS.map(t => t.id)] as const, factoring.scope.kind === 'all' ? 'all' : factoring.scope.topicId,
        id => update({ lastFactoringSetup: { ...factoring, scope: id === 'all' ? { kind: 'all' } : { kind: 'topic', topicId: id } } }),
        ['All identities', ...FACTORING_TOPICS.map(t => t.title)],
      ))}
      {row('Factoring difficulty', choose(difficulties, factoring.difficulty, difficulty => update({ lastFactoringSetup: { ...factoring, difficulty } })))}
      {row('Timed factoring', toggle(factoring.timed, timed => update({ lastFactoringSetup: { ...factoring, timed } })))}
      {row('Factoring duration', choose(longTimes, factoring.durationSeconds, durationSeconds => update({ lastFactoringSetup: { ...factoring, durationSeconds } })))}
      {row('AMC archetype', choose(
        ['all', ...AMC_TOPICS.map(t => t.id)] as const, amc.scope.kind === 'all' ? 'all' : amc.scope.topicId,
        id => update({ lastAmcSetup: { ...amc, scope: id === 'all' ? { kind: 'all' } : { kind: 'topic', topicId: id } } }),
        ['All archetypes', ...AMC_TOPICS.map(t => t.title)],
      ))}
      {row('AMC difficulty', choose(difficulties, amc.difficulty, difficulty => update({ lastAmcSetup: { ...amc, difficulty } })))}
      {row('Timed AMC', toggle(amc.timed, timed => update({ lastAmcSetup: { ...amc, timed } })))}
      {row('AMC duration', choose([120, 300, 600], amc.durationSeconds, durationSeconds => update({ lastAmcSetup: { ...amc, durationSeconds } })))}
    </section>
  );
}

