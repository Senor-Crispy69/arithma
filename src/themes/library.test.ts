import { describe, expect, it } from 'vitest';
import { contrast } from '../engine/palette';
import { THEME_LIBRARY, isThemeId } from './themes';

describe('theme library', () => {
  it('meets AA for all foreground colors on every library surface', () => {
    for (const { id, tokens } of THEME_LIBRARY) {
      expect(isThemeId(id)).toBe(true);
      for (const fg of ['text', 'muted', 'accent', 'warn', 'danger', 'success'] as const) {
        for (const bg of ['bg', 'surface', 'surface2'] as const) {
          expect(contrast(tokens[fg], tokens[bg]), `${id} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(tokens.accentFg, tokens.accent)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

