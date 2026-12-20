import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEYS,
  boundActivityMap,
  boundRuns,
  createDefaultState,
  loadPersistedState,
  persistStateImmediate,
} from './storage';

describe('storage layer', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loads default state on empty localStorage with zero corruption warnings', () => {
    const { state, corruptedKeysReset } = loadPersistedState();
    expect(corruptedKeysReset).toBe(false);
    expect(state.runs).toEqual([]);
    expect(state.meta.schemaVersion).toBe(1);
    expect(state.prefs.lastSprintConfig.durationSeconds).toBe(120);
  });

  it('migrates data saved under the former calx.v1.* keys to arithma.v1.*', () => {
    const activity = { '2026-12-01': { problems: 12, sessions: 1 } };
    localStorage.setItem('calx.v1.activity', JSON.stringify(activity));
    const { state, corruptedKeysReset } = loadPersistedState();
    expect(corruptedKeysReset).toBe(false);
    expect(state.activity).toEqual(activity);
    expect(localStorage.getItem('arithma.v1.activity')).toBe(JSON.stringify(activity));
    expect(localStorage.getItem('calx.v1.activity')).toBeNull();
  });

  it('resets only the corrupted key while preserving sibling valid keys', () => {
    const defaults = createDefaultState();
    defaults.prefs.themeId = 'midnight-cyan';
    defaults.runs = [
      {
        id: 'run-1',
        mode: 'sprint',
        startedAt: '2026-12-17T10:00:00.000Z',
        durationMs: 30000,
        configLabel: '30s • + − × ÷ • Standard',
        solvedCount: 15,
        avgMs: 2000,
        isPB: true,
      },
    ];
    persistStateImmediate(defaults);

    // Corrupt only pbs
    localStorage.setItem(STORAGE_KEYS.pbs, '{broken json');

    const { state, corruptedKeysReset } = loadPersistedState();
    expect(corruptedKeysReset).toBe(true);
    expect(state.prefs.themeId).toBe('midnight-cyan');
    expect(state.runs).toHaveLength(1);
    expect(state.pbs).toEqual({});
  });

  it('bounds runs to 500 newest and activity to 400 most recent days', () => {
    const manyRuns = Array.from({ length: 550 }, (_, i) => ({
      id: `r-${i}`,
      mode: 'sprint' as const,
      startedAt: '2026-12-17T10:00:00.000Z',
      durationMs: 30000,
      configLabel: '30s',
      solvedCount: i,
      avgMs: 1000,
      isPB: false,
    }));
    expect(boundRuns(manyRuns)).toHaveLength(500);
    expect(boundRuns(manyRuns)[0]?.id).toBe('r-0');

    const manyDays: Record<string, { problems: number; sessions: number }> = {};
    for (let i = 0; i < 420; i++) {
      const month = String(Math.floor(i / 28) + 1).padStart(2, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      manyDays[`2025-${month}-${day}`] = { problems: 1, sessions: 1 };
    }
    const bounded = boundActivityMap(manyDays);
    expect(Object.keys(bounded)).toHaveLength(400);
  });

  it('handles QuotaExceededError by trimming runs in half and retrying once', () => {
    const defaults = createDefaultState();
    defaults.runs = Array.from({ length: 20 }, (_, i) => ({
      id: `r-${i}`,
      mode: 'sprint' as const,
      startedAt: '2026-12-17T10:00:00.000Z',
      durationMs: 30000,
      configLabel: '30s',
      solvedCount: 5,
      avgMs: 1000,
      isPB: false,
    }));

    let fails = true;
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key, value) => {
      if (fails && key === STORAGE_KEYS.runs) {
        fails = false;
        const err = new DOMException('Quota exceeded', 'QuotaExceededError');
        throw err;
      }
      void value;
    });

    const result = persistStateImmediate(defaults);
    expect(result.storageFailed).toBe(false);
    expect(result.trimmedRunsCount).toBe(10);
    spy.mockRestore();
  });

  it('hydrates legacy v1 prefs missing lastFactoringSetup/lastAmcSetup without flagging corruption and persists contest mastery', () => {
    const defaults = createDefaultState();
    const legacyPrefs = {
      themeId: defaults.prefs.themeId,
      sound: defaults.prefs.sound,
      reducedMotion: defaults.prefs.reducedMotion,
      keypad: defaults.prefs.keypad,
      lastSprintConfig: defaults.prefs.lastSprintConfig,
      lastPracticeSetup: defaults.prefs.lastPracticeSetup,
    };
    localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(legacyPrefs));

    const { state, corruptedKeysReset } = loadPersistedState();
    expect(corruptedKeysReset).toBe(false);
    expect(state.prefs.lastFactoringSetup.scope).toEqual({ kind: 'all' });
    expect(state.prefs.lastAmcSetup.scope).toEqual({ kind: 'all' });
    expect(Object.keys(state.factoringMastery)).toHaveLength(7);
    expect(Object.keys(state.amcMastery)).toHaveLength(6);
    expect(Object.keys(state.carryMastery)).toHaveLength(5);
    expect(state.prefs.lastCarrySetup.scaffoldMode).toBe('auto');
  });
});
