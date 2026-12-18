export type ThemeId =
  | 'paper-slate'
  | 'architect-linen'
  | 'polar-mint'
  | 'obsidian-amber'
  | 'midnight-cyan'
  | 'graphite-lime';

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
    description: 'Warm white studio grid with cobalt ink',
    tokens: {
      bg: '#fafafa',
      surface: '#ffffff',
      surface2: '#f1f3f5',
      border: '#d8dee4',
      text: '#111827',
      muted: '#4b5563',
      accent: '#1d4ed8',
      accentFg: '#ffffff',
      success: '#15803d',
      warn: '#b45309',
      danger: '#b91c1c',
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
      accent: '#0f766e',
      accentFg: '#ffffff',
      success: '#15803d',
      warn: '#a16207',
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

export const THEMES_BY_ID: Record<ThemeId, ThemeDefinition> = Object.fromEntries(
  THEMES.map((theme) => [theme.id, theme]),
) as Record<ThemeId, ThemeDefinition>;

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(THEMES_BY_ID, value);
}

export function getNextThemeId(current: ThemeId): ThemeId {
  const index = THEMES.findIndex((t) => t.id === current);
  const next = THEMES[(index + 1) % THEMES.length];
  return next ? next.id : 'paper-slate';
}
