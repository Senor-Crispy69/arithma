/** Canonical IDs and color validation shared by the theme editor and v1 backups. */
const ORIGINAL = [
  'paper-slate', 'architect-linen', 'polar-mint',
  'obsidian-amber', 'midnight-cyan', 'graphite-lime',
] as const;

// Each paper has a corresponding dark ground and six ink choices.
export const GROUNDS = [
  ['Ivory', '#f9f4e6', 'Carbon', '#181818'],
  ['Salt', '#f3f6f7', 'Basalt', '#20272b'],
  ['Rose', '#faeef2', 'Plum', '#2b1a28'],
  ['Porcelain', '#eaf1ff', 'Marine', '#0c243d'],
  ['Celadon', '#e5f4ed', 'Pine', '#112d29'],
  ['Lilac', '#f1edfb', 'Iris', '#251f36'],
  ['Sand', '#f6eddc', 'Umber', '#2b211c'],
  ['Glacier', '#e3f6f7', 'Lagoon', '#03262e'],
  ['Peach', '#fcefe6', 'Clay', '#341c18'],
  ['Parchment', '#efefdf', 'Moss', '#22291d'],
] as const;

export const INKS = [
  ['Carmine', '#a41137', 'Coral', '#ff9979'],
  ['Sienna', '#8c3d0a', 'Honey', '#f9cd5b'],
  ['Pine', '#066044', 'Leaf', '#9ada73'],
  ['Marine', '#164da1', 'Sky', '#7edbff'],
  ['Violet', '#6731a4', 'Orchid', '#daa7ff'],
  ['Lagoon', '#005d6c', 'Mint', '#57dfc6'],
] as const;

type Ground = (typeof GROUNDS)[number][0 | 2];
type Ink = (typeof INKS)[number][0 | 2];
type LibraryId = Lowercase<`${Ground}-${Ink}`>;
export type ThemeId = (typeof ORIGINAL)[number] | LibraryId | 'custom';

export const PALETTES = GROUNDS.flatMap((stock) =>
  INKS.flatMap((ink) => ([0, 2] as const).map((i) => {
    const dark = i === 2;
    return {
      id: `${stock[i]}-${ink[i]}`.toLowerCase() as LibraryId,
      name: `${stock[i]} ${ink[i]}`,
      mode: dark ? 'dark' as const : 'light' as const,
      bg: dark ? stock[3] : stock[1],
      accent: dark ? ink[3] : ink[1],
    };
  })),
);

export const THEME_IDS = new Set<string>([...ORIGINAL, ...PALETTES.map(p => p.id), 'custom']);

export function isThemeId(id: unknown): id is ThemeId {
  return typeof id === 'string' && THEME_IDS.has(id);
}

export const COLOR_KEYS = ['--bg', '--surface', '--accent', '--text', '--warn', '--danger'] as const;
export type CustomTheme = Record<(typeof COLOR_KEYS)[number], string>;

export const PAPER_COLORS: CustomTheme = {
  '--bg': '#f8f6f1',
  '--surface': '#fffefa',
  '--accent': '#ae3216',
  '--text': '#24211d',
  '--warn': '#8e4809',
  '--danger': '#a6163a',
};

function channels(hex: string): number[] {
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16));
}

function luminance(hex: string): number {
  return channels(hex).reduce((total, value, i) => {
    const s = value / 255;
    const linear = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    return total + linear * [0.2126, 0.7152, 0.0722][i]!;
  }, 0);
}

export function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function blend(a: string, b: string, fraction: number): string {
  const target = channels(b);
  return '#' + channels(a).map((c, i) =>
    Math.round(c + (target[i]! - c) * fraction).toString(16).padStart(2, '0'),
  ).join('');
}

export function customThemeError(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== COLOR_KEYS.length) {
    return 'Include exactly six colors in a JSON object.';
  }
  const theme = value as CustomTheme;
  for (const key of COLOR_KEYS) {
    if (typeof theme[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(theme[key])) {
      return `Enter a six-digit hex color for ${key}.`;
    }
  }
  for (const fg of ['--text', '--accent', '--warn', '--danger'] as const) {
    for (const bg of ['--bg', '--surface'] as const) {
      if (contrast(theme[fg], theme[bg]) < 4.5) {
        return `${fg} needs 4.5∶1 contrast against ${bg}.`;
      }
    }
  }
  return null;
}

export function isCustomTheme(value: unknown): value is CustomTheme {
  return customThemeError(value) === null;
}

