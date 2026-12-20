import { useCallback, useEffect, useState } from 'react';
import { FooterBar } from './components/FooterBar';
import { MotionModePill } from './components/MotionModePill';
import { PwaUpdateToast } from './components/PwaUpdateToast';
import { SettingsSheet } from './components/SettingsSheet';
import { ShortcutModal } from './components/ShortcutModal';
import { TopBar } from './components/TopBar';
import { useHashRoute, type ScreenId } from './hooks/useHashRoute';
import { resolveReducedMotion, useOsReducedMotion } from './hooks/useReducedMotion';
import { AmcScreen } from './screens/AmcScreen';
import { CarryScreen } from './screens/CarryScreen';
import { FactoringScreen } from './screens/FactoringScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { PracticeScreen } from './screens/PracticeScreen';
import { SprintScreen } from './screens/SprintScreen';
import { StatsScreen } from './screens/StatsScreen';
import type { SoundMode } from './state/storage';
import { ArithmaStoreProvider, useArithmaStore } from './state/store';
import { getNextThemeId } from './themes/themes';
import { soundEngine } from './utils/sound';

function StudioShell() {
  const {
    state,
    corruptedNotice,
    storageFailed,
    updatePrefs,
    launchPractice,
    resetAllData,
    dismissCorruptedNotice,
  } = useArithmaStore();

  const [screen, navigate] = useHashRoute();
  const [zen, setZen] = useState(false);
  const [activeRun, setActiveRun] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [soundUnavailable, setSoundUnavailable] = useState(false);

  const osReduced = useOsReducedMotion();
  const reducedMotionActive = resolveReducedMotion(state.prefs.reducedMotion, osReduced);

  // Sync theme and reduced motion attributes onto <html>
  useEffect(() => {
    document.documentElement.dataset.theme = state.prefs.themeId;
  }, [state.prefs.themeId]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotionActive ? 'true' : 'false';
  }, [reducedMotionActive]);

  const cycleTheme = useCallback(() => {
    updatePrefs({ themeId: getNextThemeId(state.prefs.themeId) });
  }, [state.prefs.themeId, updatePrefs]);

  const cycleSound = useCallback(() => {
    if (soundEngine.isUnavailable()) {
      setSoundUnavailable(true);
      return;
    }
    const order: readonly SoundMode[] = ['off', 'subtle', 'on'];
    const idx = order.indexOf(state.prefs.sound);
    const next = order[(idx + 1) % order.length] ?? 'off';
    updatePrefs({ sound: next });
    if (next !== 'off') {
      soundEngine.playKey(next);
      if (soundEngine.isUnavailable()) {
        setSoundUnavailable(true);
        updatePrefs({ sound: 'off' });
      }
    }
  }, [state.prefs.sound, updatePrefs]);

  const handleNavigate = useCallback(
    (next: ScreenId) => {
      setZen(false);
      navigate(next);
    },
    [navigate],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const inEditable =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      // Z and M work during active runs (answers are digits only), except when typing in text/search inputs
      const isTextSearchInput =
        target instanceof HTMLInputElement &&
        target.type !== 'number' &&
        target.dataset.testid !== 'answer-input';

      if (inEditable && isTextSearchInput) return;

      const lower = e.key.toLowerCase();
      if (lower === 'z' && !settingsOpen && !shortcutsOpen) {
        e.preventDefault();
        setZen((prev) => !prev);
        return;
      }
      if (lower === 'm' && !settingsOpen && !shortcutsOpen) {
        e.preventDefault();
        cycleSound();
        return;
      }

      if (activeRun || inEditable || settingsOpen || shortcutsOpen) {
        return;
      }

      if (e.key === '1') {
        e.preventDefault();
        handleNavigate('sprint');
      } else if (e.key === '2') {
        e.preventDefault();
        handleNavigate('library');
      } else if (e.key === '3') {
        e.preventDefault();
        handleNavigate('practice');
      } else if (e.key === '4') {
        e.preventDefault();
        handleNavigate('carry');
      } else if (e.key === '5') {
        e.preventDefault();
        handleNavigate('factoring');
      } else if (e.key === '6') {
        e.preventDefault();
        handleNavigate('amc');
      } else if (e.key === '7') {
        e.preventDefault();
        handleNavigate('stats');
      } else if (lower === 't') {
        e.preventDefault();
        cycleTheme();
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeRun,
    settingsOpen,
    shortcutsOpen,
    cycleTheme,
    cycleSound,
    handleNavigate,
  ]);

  return (
    <div
      className={
        'relative isolate flex h-dvh max-h-dvh w-full flex-col overflow-hidden bg-bg text-text'
      }
    >
      {!zen && screen !== 'home' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 hidden md:block"
        >
          <div className="mx-auto flex h-full max-w-5xl justify-between">
            <span className="block h-full w-px bg-border/60" />
            <span className="block h-full w-px bg-border/60" />
          </div>
        </div>
      )}

      {!zen && (
        <div className="relative z-40 shrink-0">
          <TopBar
            screen={screen}
            onNavigate={handleNavigate}
            themeId={state.prefs.themeId}
            onCycleTheme={cycleTheme}
            sound={state.prefs.sound}
            soundUnavailable={soundUnavailable}
            onCycleSound={cycleSound}
            zen={zen}
            onToggleZen={() => setZen((prev) => !prev)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        </div>
      )}

      {storageFailed && (
        <div
          role="alert"
          className="relative z-20 border-b border-danger bg-surface-2 px-4 py-2 text-center text-xs font-medium text-danger"
        >
          Progress is not being saved — browser storage quota exceeded or blocked.
        </div>
      )}

      {corruptedNotice && (
        <div
          role="status"
          className="relative z-20 flex items-center justify-center gap-3 border-b border-warn/50 bg-surface-2 px-4 py-2 text-xs text-text"
        >
          <span>Some saved data was unreadable and was reset.</span>
          <button
            type="button"
            onClick={dismissCorruptedNotice}
            className="rounded border border-border px-2 py-0.5 text-[11px] text-muted hover:text-text"
          >
            Dismiss
          </button>
        </div>
      )}

      <main
        className={
          activeRun
            ? 'relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain'
        }
      >
        {screen === 'home' && <HomeScreen onNavigate={handleNavigate} />}

        {screen === 'sprint' && (
          <SprintScreen
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
            onNavigatePractice={(setup, showMulSwitcher) => {
              launchPractice(setup, showMulSwitcher);
              handleNavigate('practice');
            }}
          />
        )}

        {screen === 'library' && (
          <LibraryScreen
            onPracticeTrick={(setup) => {
              launchPractice(setup, false);
              handleNavigate('practice');
            }}
          />
        )}

        {screen === 'practice' && (
          <PracticeScreen
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
            onOpenInLibrary={() => handleNavigate('library')}
          />
        )}

        {screen === 'carry' && (
          <CarryScreen
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
          />
        )}

        {screen === 'factoring' && (
          <FactoringScreen
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
          />
        )}

        {screen === 'amc' && (
          <AmcScreen
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
          />
        )}

        {screen === 'stats' && (
          <StatsScreen
            onGoSprint={() => handleNavigate('sprint')}
            onLaunchPractice={(setup, showMulSwitcher) => {
              launchPractice(setup, showMulSwitcher);
              handleNavigate('practice');
            }}
          />
        )}
      </main>

      {!zen && <FooterBar activeRun={activeRun} />}

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={state.prefs}
        soundUnavailable={soundUnavailable}
        onUpdatePrefs={updatePrefs}
        onResetAll={resetAllData}
        onOpenStatsPortability={() => handleNavigate('stats')}
      />

      <ShortcutModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <PwaUpdateToast suppress={activeRun} />

      <MotionModePill
        mode={state.prefs.reducedMotion}
        reducedMotionActive={reducedMotionActive}
        hidden={activeRun || zen}
        onToggle={() =>
          updatePrefs({ reducedMotion: reducedMotionActive ? 'off' : 'on' })
        }
      />
    </div>
  );
}

export function App() {
  return (
    <ArithmaStoreProvider>
      <StudioShell />
    </ArithmaStoreProvider>
  );
}
