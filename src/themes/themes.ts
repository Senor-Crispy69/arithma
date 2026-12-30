import { blend, contrast, PALETTES, PAPER_COLORS, type CustomTheme, type ThemeId } from '../engine/palette';
export { isThemeId, type ThemeId } from '../engine/palette';

export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly name: string;
  readonly mode: 'light' | 'dark';
  readonly description: string;
  readonly tokens: {
    readonly bg: string;
    readonly surface: string;
    readonly surface2: string;
    readonly border: string;
    readonly text: string;
    readonly muted: string;
    readonly accent: string;
    readonly accentFg: string;
    readonly success: string;
    readonly warn: string;
    readonly danger: string;
  };
}

export const THEMES: readonly ThemeDefinition[] = [
  {
    id: 'paper-slate',
    name: 'Studio Paper',
    mode: 'light',
    description: 'Warm paper with vermilion ink',
    tokens: {
      bg: '#f8f6f1',
      surface: '#fffefa',
      surface2: '#efede6',
      border: '#dedbd3',
      text: '#24211d',
      muted: '#655f57',
      accent: '#ae3216',
      accentFg: '#ffffff',
      success: '#136641',
      warn: '#8e4809',
      danger: '#a6163a',
    },
  },
  {
    id: 'architect-linen',
    name: 'Drafting Linen',
    mode: 'light',
    description: 'Soft alabaster stock with terracotta ink',
    tokens: {
      bg: '#f4f1ea',
      surface: '#faf8f3',
      surface2: '#eae5da',
      border: '#d3cbbd',
      text: '#1c1917',
      muted: '#57534e',
      accent: '#9a3412',
      accentFg: '#ffffff',
      success: '#166534',
      warn: '#92400e',
      danger: '#991b1b',
    },
  },
  {
    id: 'polar-mint',
    name: 'Polar Lab',
    mode: 'light',
    description: 'Cool clinical drafting surface with deep teal',
    tokens: {
      bg: '#f3f7f9',
      surface: '#ffffff',
      surface2: '#e6eff3',
      border: '#cbdbe3',
      text: '#0f172a',
      muted: '#475569',
      accent: '#0a6b63',
      accentFg: '#ffffff',
      success: '#126741',
      warn: '#8c5408',
      danger: '#b91c1c',
    },
  },
  {
    id: 'obsidian-amber',
    name: 'Obsidian Cockpit',
    mode: 'dark',
    description: 'Carbon cockpit with phosphor amber telemetry',
    tokens: {
      bg: '#0d0f12',
      surface: '#14181d',
      surface2: '#1c2128',
      border: '#2d343f',
      text: '#f3f4f6',
      muted: '#9ca3af',
      accent: '#f59e0b',
      accentFg: '#0d0f12',
      success: '#34d399',
      warn: '#fbbf24',
      danger: '#f87171',
    },
  },
  {
    id: 'midnight-cyan',
    name: 'Midnight Telemetry',
    mode: 'dark',
    description: 'Deep navy instrument panel with electric cyan',
    tokens: {
      bg: '#090d16',
      surface: '#101726',
      surface2: '#182235',
      border: '#273652',
      text: '#f1f5f9',
      muted: '#94a3b8',
      accent: '#22d3ee',
      accentFg: '#090d16',
      success: '#4ade80',
      warn: '#facc15',
      danger: '#fb7185',
    },
  },
  {
    id: 'graphite-lime',
    name: 'Terminal Matrix',
    mode: 'dark',
    description: 'Matte graphite console with signal lime',
    tokens: {
      bg: '#121314',
      surface: '#191b1d',
      surface2: '#222528',
      border: '#34383d',
      text: '#f4f4f5',
      muted: '#a1a1aa',
      accent: '#a3e635',
      accentFg: '#121314',
      success: '#4ade80',
      warn: '#fbbf24',
      danger: '#f87171',
    },
  },
] as const;

/** Keep supporting colors legible on both surfaces, even for user palettes. */
export function customDefinition(colors: CustomTheme): ThemeDefinition {
  const { '--bg': bg, '--surface': surface, '--text': text, '--accent': accent,
          '--warn': warn, '--danger': danger } = colors;
  const dark = contrast(bg, '#ffffff') > contrast(bg, '#000000');
  const tinted = blend(bg, text, dark ? 0.08 : 0.045);
  const surface2 = [accent, text, warn, danger].every(c => contrast(c, tinted) >= 4.5)
    ? tinted : bg;
  const legible = (ink: string) =>
    [bg, surface, surface2].every(c => contrast(ink, c) >= 4.5) ? ink : text;
  return {
    id: 'custom',
    name: 'Custom',
    description: 'Personal palette',
    mode: dark ? 'dark' : 'light',
    tokens: {
      bg, surface, surface2, text, accent, warn, danger,
      border: blend(bg, text, dark ? 0.2 : 0.15),
      muted: legible(blend(bg, text, dark ? 0.68 : 0.72)),
      accentFg: contrast(accent, '#ffffff') > contrast(accent, '#000000') ? '#ffffff' : '#000000',
      success: legible(dark ? '#7be59e' : '#0c6048'),
    },
  };
}

export const THEME_LIBRARY: readonly ThemeDefinition[] = [
  ...THEMES,
  ...PALETTES.map(({ id, name, mode, bg, accent }) => {
    const dark = mode === 'dark';
    const definition = customDefinition({
      '--bg': bg,
      '--surface': blend(bg, '#ffffff', dark ? 0.035 : 0.65),
      '--text': blend(bg, dark ? '#ffffff' : '#000000', 0.88),
      '--accent': accent,
      '--warn': dark ? '#ffd571' : '#864000',
      '--danger': dark ? '#ff98a3' : '#a01535',
    });
    return { ...definition, id, name, description: `${mode} · ${name}` };
  }),
];

export const THEMES_BY_ID = Object.fromEntries(
  [...THEME_LIBRARY, customDefinition(PAPER_COLORS)].map(theme => [theme.id, theme]),
) as Record<ThemeId, ThemeDefinition>;

export function resolveTheme(id: ThemeId, custom: CustomTheme): ThemeDefinition {
  return id === 'custom' ? customDefinition(custom) : THEMES_BY_ID[id];
}

export function getNextThemeId(current: ThemeId): ThemeId {
  // Preserve the six-theme shortcut cycle for existing profiles.
  const cycle = THEMES.some(t => t.id === current) ? THEMES : THEME_LIBRARY;
  const index = cycle.findIndex(t => t.id === current);
  return cycle[(index + 1) % cycle.length]?.id ?? 'paper-slate';
}
