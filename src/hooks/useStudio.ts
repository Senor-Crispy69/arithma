import { useLayoutEffect } from 'react';
import type { UserPrefs } from '../state/storage';
import { resolveTheme, type ThemeDefinition } from '../themes/themes';
import { soundEngine } from '../utils/sound';

export function applyTheme(theme: ThemeDefinition) {
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.style.colorScheme = theme.mode;
  const tokens = theme.tokens;
  for (const [token, value] of Object.entries(tokens)) {
    const name = token === 'surface2' ? 'surface-2' : token === 'accentFg' ? 'accent-fg' : token;
    root.style.setProperty(`--${name}`, value);
  }
}

const SANS_FONT_STACKS: Record<string, string> = {
  'LaTeX Math': '"KaTeX_Main", "Latin Modern Roman", "STIX Two Text", "Inter Variable", Georgia, serif',
  Inter: '"Inter Variable", ui-sans-serif, system-ui, -apple-system, sans-serif',
  Manrope: '"Manrope Variable", ui-sans-serif, system-ui, -apple-system, sans-serif',
  'JetBrains Mono': '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
  'Roboto Mono': '"Roboto Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
};

const MONO_FONT_STACKS: Record<string, string> = {
  'LaTeX Math': '"KaTeX_Main", "Latin Modern Roman", "STIX Two Text", "Inter Variable", Georgia, serif',
  'JetBrains Mono': '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
  'Roboto Mono': '"Roboto Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
};

const CODE_FONT_STACKS: Record<string, string> = {
  'LaTeX Math': '"KaTeX_Typewriter", "JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
  'JetBrains Mono': '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
  'Roboto Mono': '"Roboto Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
};

export function useStudio({ studio: s, themeId }: UserPrefs) {
  useLayoutEffect(() => {
    applyTheme(resolveTheme(themeId, s.customTheme));
  }, [themeId, s.customTheme]);

  useLayoutEffect(() => {
    soundEngine.configure(s);
    const root = document.documentElement;
    const styles = {
      '--studio-sans': SANS_FONT_STACKS[s.font] ?? SANS_FONT_STACKS['LaTeX Math'],
      '--studio-mono': MONO_FONT_STACKS[s.monoFont] ?? MONO_FONT_STACKS['LaTeX Math'],
      '--studio-code': CODE_FONT_STACKS[s.monoFont] ?? CODE_FONT_STACKS['LaTeX Math'],
      '--prompt-align': s.alignment,
      '--prompt-scale': s.promptScale / 100,
      '--prompt-weight': s.promptWeight,
      '--prompt-tracking': `${s.promptTracking}px`,
      '--answer-align': s.answerAlign,
      '--answer-scale': s.answerScale / 100,
      '--answer-weight': s.answerWeight,
      '--answer-tracking': `${s.answerTracking}px`,
      '--focus-width': `${s.focusWidth}px`,
      '--focus-opacity': 1 - s.focusDim / 100,
      '--panel-radius': `${s.panelRadius}px`,
      '--caret-pace': `${s.caretPace}ms`,
      '--caret-width': `${s.caretWidth}px`,
      '--caret-period': `${s.caretPeriod}ms`,
      '--caret-color': `var(--${s.caretInk})`,
      '--pad-width': `${s.padWidth}px`,
      '--pad-gap': `${s.padGap}px`,
      '--pad-font': `${s.padFont}px`,
      '--pad-weight': s.padWeight,
      '--pad-radius': `${s.padRound}px`,
      '--timer-height': `${s.timerHeight}px`,
      '--timer-color': `var(--${s.timerInk})`,
      '--timer-origin': s.timerOrigin,
      '--hud-scale': s.hudScale / 100,
      '--hud-weight': s.hudWeight,
    };
    root.style.fontSize = `${s.fontScale}%`;
    for (const [key, value] of Object.entries(styles)) {
      root.style.setProperty(key, String(value));
    }
    Object.assign(root.dataset, {
      density: s.density,
      borders: s.strongBorders ? 'strong' : 'normal',
      marquee: s.marquee,
      promptMotion: s.promptMotion,
      placeholder: s.showPlaceholder,
      answer: s.answerAlign,
      underline: s.underline,
      padAlign: s.padAlign,
      padSize: s.padSize,
      padStyle: s.padStyle,
      timer: s.timerStyle,
      solved: s.showSolved && !s.blind,
      flash: s.showFlash && !s.blind,
      help: s.helpVisible,
    });
  }, [s]);
}
