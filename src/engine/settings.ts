import { isCustomTheme, isThemeId, PAPER_COLORS, type CustomTheme, type ThemeId } from './palette';
export { THEME_IDS } from './palette';

export const SECTIONS = [
  'Behavior', 'Protocols', 'Input', 'Audio', 'Appearance', 'HUD', 'Stats', 'Themes', 'Data',
] as const;
export type SettingsSection = (typeof SECTIONS)[number];

type Option = number | string;
const flag = (label: string, initial = false, help = '') =>
  ({ kind: 'flag' as const, label, help, initial });
const pick = <const T extends readonly Option[]>(label: string, choices: T, initial: T[number], help = '') =>
  ({ kind: 'pick' as const, label, help, choices, initial });
const range = (label: string, initial: number, min: number, max: number, step: number, unit: string, help = '') =>
  ({ kind: 'range' as const, label, help, initial, min, max, step, unit });

const behavior = {
  suddenDeath: flag('Sudden death', false, 'End the run on the first mistake.'),
  autoRestartMistake: flag('Auto-restart on mistake'),
  autoRestartSlow: flag('Auto-restart on slowdown'),
  slowSeconds: range('Slowdown limit', 8, 1, 60, 1, 's', 'Time allowed per problem when slowdown restarts are on.'),
  minPPM: range('Minimum PPM', 0, 0, 120, 1, '', 'Problems per minute. Zero disables the limit.'),
  minAccuracy: range('Minimum accuracy', 0, 0, 100, 1, '%', 'Zero disables the limit.'),
  blind: flag('Blind mode', false, 'Hide scores and feedback until the run ends.'),
  confidence: flag('Confidence mode', false, 'Prevent edits to digits already entered.'),
  restartKey: pick('Quick restart', ['tab-enter', 'escape'], 'tab-enter'),
};

const input = {
  caretStyle: pick('Caret style', ['line', 'block', 'underline', 'off'], 'line'),
  caretPace: range('Smooth caret pace', 80, 0, 300, 10, 'ms', 'Zero moves the caret instantly.'),
  caretWidth: range('Caret thickness', 2, 1, 5, 1, 'px', 'Applies to line and underline styles.'),
  caretBlink: flag('Blink caret', true),
  caretPeriod: range('Blink interval', 1000, 500, 2000, 100, 'ms'),
  caretInk: pick('Caret color', ['accent', 'text', 'muted', 'warn'], 'accent'),
  errorShake: flag('Error shake', false),
  errorFlash: flag('Error flash', true),
  showPlaceholder: flag('Answer placeholder', true),
  underline: pick('Answer underline', ['standard', 'bold', 'focus only'], 'standard'),
  padLayout: pick('Keypad layout', ['phone', 'calculator'], 'phone', 'Phone starts with 1. Calculator starts with 7.'),
  padSize: pick('Keypad size', ['compact', 'regular', 'large'], 'regular'),
  padWidth: range('Keypad width', 384, 280, 560, 8, 'px', 'Limited by available space.'),
  padAlign: pick('Keypad alignment', ['left', 'center', 'right'], 'center'),
  padGap: range('Key spacing', 5, 2, 8, 1, 'px'),
  padFont: range('Key label size', 18, 14, 24, 1, 'px'),
  padWeight: pick('Key label weight', [400, 500, 600, 700, 800], 600),
  padStyle: pick('Key faces', ['filled', 'outlined', 'flat'], 'filled'),
  padRound: range('Key corner radius', 6, 0, 20, 1, 'px'),
  backspaceSide: pick('Backspace position', ['left', 'right'], 'right'),
  algebraOrder: pick('Algebra symbols', ['variables first', 'operators first'], 'variables first'),
};

const audio = {
  soundPack: pick('Synth sound pack', ['classic', 'felt', 'glass', 'arcade', 'wood'], 'classic'),
  pitch: range('Pitch shift', 0, -12, 12, 1, ' st', 'Transpose all cues by semitones.'),
  decay: range('Note duration', 100, 50, 200, 10, '%'),
  volume: range('Master volume', 100, 0, 100, 5, '%'),
  keyVolume: range('Key volume', 100, 0, 100, 5, '%'),
  solveVolume: range('Solve volume', 100, 0, 100, 5, '%'),
  errorVolume: range('Mistake volume', 60, 0, 100, 5, '%'),
  hintVolume: range('Hint volume', 100, 0, 100, 5, '%'),
  finishVolume: range('Finish volume', 100, 0, 100, 5, '%'),
  pbVolume: range('Personal best volume', 100, 0, 100, 5, '%'),
};

const appearance = {
  landing: pick('Landing layout', ['minimal', 'showcase'], 'minimal', 'Showcase includes the animated introduction and keypad demonstration.'),
  font: pick('Interface font', ['LaTeX Math', 'Inter', 'Manrope', 'JetBrains Mono', 'Roboto Mono'], 'LaTeX Math'),
  monoFont: pick('Numbers font', ['LaTeX Math', 'JetBrains Mono', 'Roboto Mono'], 'LaTeX Math'),
  fontScale: range('Font scale', 100, 90, 120, 5, '%'),
  alignment: pick('Problem alignment', ['left', 'center', 'right'], 'center'),
  answerAlign: pick('Answer alignment', ['left', 'center', 'right'], 'center'),
  promptScale: range('Problem size', 100, 70, 125, 5, '%'),
  answerScale: range('Answer size', 100, 70, 120, 5, '%'),
  promptWeight: pick('Problem weight', [400, 500, 600, 700, 800], 600),
  answerWeight: pick('Answer weight', [400, 500, 600, 700, 800], 600),
  promptTracking: range('Problem letter spacing', 0, -1, 4, 1, 'px'),
  answerTracking: range('Answer letter spacing', 0, 0, 5, 1, 'px'),
  density: pick('Panel density', ['compact', 'regular', 'spacious'], 'regular'),
  panelRadius: range('Panel corner radius', 12, 0, 24, 1, 'px'),
  strongBorders: flag('Stronger panel borders'),
  focusWidth: range('Focus outline', 2, 2, 5, 1, 'px'),
  marquee: flag('Protocol tickers', true),
  promptMotion: flag('Animate new problems', true),
};

const hud = {
  timerStyle: pick('Timer style', ['both', 'bar', 'text', 'mini', 'hidden'], 'both', 'Both shows the clock and progress bar.'),
  timerHeight: range('Timer bar height', 2, 1, 8, 1, 'px'),
  timerInk: pick('Timer bar color', ['accent', 'text', 'success', 'warn'], 'accent'),
  timerOrigin: pick('Timer bar origin', ['left', 'center', 'right'], 'left'),
  showSolved: flag('Live score', true),
  showPPM: flag('Live PPM', true),
  showAccuracy: flag('Live accuracy', true),
  showFlash: flag('Post-solve details', true),
  helpVisible: flag('Run shortcut reminders', true),
  focusDim: range('Focus dimming', 0, 0, 85, 5, '%', 'Dim shortcut reminders while typing.'),
  zenDim: range('Zen dimming', 60, 0, 100, 5, '%'),
  hudWeight: pick('Timer and score weight', [400, 500, 600, 700, 800], 600),
  hudScale: range('Timer and score size', 100, 70, 120, 5, '%'),
};

const stats = {
  archiveSize: pick('History page size', [10, 25, 50, 100], 25),
  historyFilter: pick('Default history filter', ['all', 'sprint', 'practice', 'carry', 'factoring', 'amc'], 'all'),
  graphPoints: pick('Historical graph points', [10, 25, 50, 100], 25),
  graphRaw: flag('Raw PPM graph', true),
  graphNet: flag('Net PPM graph', true),
  graphAccuracy: flag('Accuracy graph', true),
  graphLatency: flag('Latency graph', true),
  graphConsistency: flag('Consistency graph', true),
  showTrends: flag('Historical trends', true),
  expandMastery: flag('Expand mastery details'),
  expandPBs: flag('Expand custom records'),
  weekStartsMonday: flag('Start weeks on Monday'),
  weaknessCount: pick('Weaknesses to show', [3, 5, 10], 5),
};

const data = {
  recordReplay: flag('Save keystroke replays', true, 'Only answer inputs are captured. Turn off to skip new recordings.'),
};

export const STUDIO_GROUPS = { Behavior: behavior, Input: input, Audio: audio, Appearance: appearance, HUD: hud, Stats: stats, Data: data };

export const SETTINGS_INDEX = Object.entries(STUDIO_GROUPS).flatMap(([section, controls]) =>
  Object.values(controls).map(({ label }) => ({ section: section as SettingsSection, label })),
);

const controls = { ...behavior, ...input, ...audio, ...appearance, ...hud, ...stats, ...data };
type Controls = typeof controls;
export type Control = Controls[keyof Controls];
type SettingsValues = {
  [Key in keyof Controls]: Controls[Key]['initial']
};
export type StudioSettings = SettingsValues & {
  customTheme: CustomTheme;
  favorites: ThemeId[];
};

export const DEFAULT_STUDIO: StudioSettings = {
  ...Object.fromEntries(Object.entries(controls).map(([id, control]) => [id, control.initial])) as SettingsValues,
  customTheme: PAPER_COLORS,
  favorites: [],
};

function validControl(control: Control, value: unknown): boolean {
  if (control.kind === 'flag') return typeof value === 'boolean';
  if (control.kind === 'pick') return control.choices.some(choice => choice === value);
  return typeof value === 'number' && value >= control.min && value <= control.max &&
    (value - control.min) % control.step === 0;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Accept missing preferences from earlier versions, reject untrusted values in backups. */
export function isValidStudio(value: unknown): value is Partial<StudioSettings> {
  return record(value) && Object.entries(value).every(([key, item]) => {
    if (key === 'customTheme') return isCustomTheme(item);
    if (key === 'favorites') {
      return Array.isArray(item) && item.every(isThemeId) && new Set(item).size === item.length;
    }
    return Object.hasOwn(controls, key) && validControl(controls[key as keyof Controls], item);
  });
}

/** Repair invalid local settings independently, retaining the rest of a valid profile. */
export function normalizeStudio(value: unknown): StudioSettings {
  const result = { ...DEFAULT_STUDIO };
  if (!record(value)) return result;
  for (const [id, control] of Object.entries(controls)) {
    if (validControl(control, value[id])) Object.assign(result, { [id]: value[id] });
  }
  if (isCustomTheme(value.customTheme)) result.customTheme = value.customTheme;
  if (Array.isArray(value.favorites)) result.favorites = [...new Set(value.favorites.filter(isThemeId))];
  return result;
}
