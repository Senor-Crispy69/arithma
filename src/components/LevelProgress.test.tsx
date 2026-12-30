import { act, render, renderHook, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { parseAndValidateBackupJson, serializeBackupJson } from '../engine/export';
import type { SessionRecord } from '../engine/types';
import { loadPersistedState, MAX_STORED_RUNS, STORAGE_KEYS } from '../state/storage';
import { ArithmaStoreProvider, useArithmaStore } from '../state/store';
import { LevelProgress } from './LevelProgress';

it('keeps earned XP after a legacy run rolls out of history, including in the portable backup', () => {
  localStorage.clear();
  const legacy: SessionRecord = {
    mode: 'practice', id: 'legacy', startedAt: '2026-12-11T12:00:00',
    solvedCount: 1, avgMs: 1800, durationMs: 2200, configLabel: 'Practice • Addition • Untimed', isPB: false,
  };
  const runs = Array.from({ length: MAX_STORED_RUNS }, (_, i) => ({ ...legacy, id: String(i) }));
  localStorage.setItem(STORAGE_KEYS.runs, JSON.stringify(runs));
  localStorage.setItem(STORAGE_KEYS.activity, JSON.stringify({
    '2026-12-11': { problems: runs.length, sessions: runs.length },
  }));
  const { result, unmount } = renderHook(useArithmaStore, { wrapper: ArithmaStoreProvider });
  const drill = { ...legacy, drill: true, startedAt: '2026-12-12T12:00:00' };
  act(() => {
    result.current.recordPracticeSession({ ...drill, id: 'first' });
    result.current.recordPracticeSession({ ...drill, id: 'second' });
  });
  unmount();
  const { state } = loadPersistedState();
  const expected = MAX_STORED_RUNS * 5 + 12 + 8;
  expect(state.runs).toHaveLength(MAX_STORED_RUNS);
  expect(state.runs.slice(0, 2).map(run => run.xp)).toEqual([8, 12]);
  expect(state.meta.xp).toBe(expected);
  const backup = parseAndValidateBackupJson(serializeBackupJson(state));
  expect(backup).toMatchObject({ ok: true, payload: { meta: { xp: expected } } });
  render(<ArithmaStoreProvider><LevelProgress /></ArithmaStoreProvider>);
  expect(screen.getByText(`${expected.toLocaleString()} XP total`)).toBeVisible();
});
