import { describe, expect, it } from 'vitest';
import { THEMES, getNextThemeId, isThemeId } from './themes';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('themes', () => {
  it('defines 3 light and 3 dark themes with unique ids', () => {
    expect(THEMES).toHaveLength(6);
    expect(THEMES.filter((t) => t.mode === 'light')).toHaveLength(3);
    expect(THEMES.filter((t) => t.mode === 'dark')).toHaveLength(3);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(6);
  });

  it('cycles through all themes and validates theme ids', () => {
    expect(isThemeId('paper-slate')).toBe(true);
    expect(isThemeId('not-a-theme')).toBe(false);
    expect(getNextThemeId('graphite-lime')).toBe('paper-slate');
  });

  it('meets WCAG AA (>= 4.5:1) contrast across text, muted, and accent pairs in all 6 themes', () => {
    for (const theme of THEMES) {
      const { bg, surface, surface2, text, muted, accent, accentFg } = theme.tokens;
      for (const container of [bg, surface, surface2]) {
        expect(contrastRatio(text, container), `${theme.id} text vs ${container}`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(muted, container), `${theme.id} muted vs ${container}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(accentFg, accent), `${theme.id} accentFg vs accent`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, bg), `${theme.id} accent vs bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, surface), `${theme.id} accent vs surface`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
