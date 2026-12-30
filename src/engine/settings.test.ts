import { describe, expect, it } from 'vitest';
import { contrast, isCustomTheme, isThemeId, PAPER_COLORS, PALETTES } from './palette';
import { DEFAULT_STUDIO, isValidStudio, normalizeStudio, THEME_IDS } from './settings';
import { createBackupPayload, parseAndValidateBackupJson } from './export';
import { DEFAULT_SPRINT_CONFIG } from './sprint';
import { createInitialMasteryMap } from './mastery';

describe('studio settings and color validation', () => {
  it('accepts distinct palettes with AA ink, rejects unsupported IDs', () => {
    expect(PALETTES.length).toBeGreaterThanOrEqual(100);
    expect(THEME_IDS.size).toBe(PALETTES.length + 7);
    expect(isThemeId('custom')).toBe(true);
    expect(isThemeId('__proto__')).toBe(false);
    for (const theme of PALETTES) {
      expect(isThemeId(theme.id)).toBe(true);
      expect(contrast(theme.bg, theme.accent)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('limits custom themes to six explicit AA hex colors', () => {
    expect(isCustomTheme(PAPER_COLORS)).toBe(true);
    expect(isCustomTheme({ ...PAPER_COLORS, '--text': PAPER_COLORS['--surface'] })).toBe(false);
    expect(isCustomTheme({ ...PAPER_COLORS, '--danger': 'url(invalid)' })).toBe(false);
    expect(isCustomTheme({ ...PAPER_COLORS, '--extra': '#ffffff' })).toBe(false);
  });

  it('backfills missing values and repairs individual corrupt settings', () => {
    expect(normalizeStudio(undefined)).toEqual(DEFAULT_STUDIO);
    expect(isValidStudio(DEFAULT_STUDIO)).toBe(true);
    expect(isValidStudio({ blind: true })).toBe(true);
    expect(isValidStudio({ minAccuracy: 101 })).toBe(false);
    expect(isValidStudio({ caretPace: 23 })).toBe(false);
    expect(isValidStudio({ caretStyle: 'wat' })).toBe(false);
    expect(isValidStudio({ favorites: ['unknown'] })).toBe(false);
    expect(isValidStudio({ blind: 'false' })).toBe(false);
    expect(isValidStudio({ randomField: false })).toBe(false);
    expect(normalizeStudio({
      blind: true, minAccuracy: 102, favorites: ['invalid', 'paper-slate', 'paper-slate'],
    })).toEqual({ ...DEFAULT_STUDIO, blind: true, favorites: ['paper-slate'] });
  });

  it('round-trips the new preferences without relaxing v1 backup validation', () => {
    const op = { solved: 0, totalMs: 0 };
    const studio = normalizeStudio({ blind: true, favorites: ['custom'], timerStyle: 'mini' });
    const backup = createBackupPayload({
      meta: { schemaVersion: 1, createdAt: '2026-12-20' },
      prefs: {
        themeId: 'custom', studio, sound: 'off', reducedMotion: 'auto', keypad: 'auto',
        lastSprintConfig: DEFAULT_SPRINT_CONFIG,
        lastPracticeSetup: { scope: { kind: 'all' }, timed: false, durationSeconds: 60 },
      },
      runs: [], pbs: {}, mastery: createInitialMasteryMap(), activity: {},
      opStats: { add: op, sub: op, mul: op, div: op },
    });
    const read = (value: unknown) => parseAndValidateBackupJson(JSON.stringify({
      ...backup, prefs: { ...backup.prefs, studio: value },
    }));
    const good = read(studio);
    expect(good.ok && good.payload.prefs.studio).toEqual(studio);
    expect(read({ ...studio, timerStyle: 'bad' }).ok).toBe(false);
  });
});

