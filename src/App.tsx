import { CommandPalette } from './components/CommandPalette';
import { CommunityScreen } from './screens/CommunityScreen';
import type { SettingsSection } from './engine/settings';
import type { DrillTarget } from './engine/weakness';
import type { QuickLaunch } from './hooks/useRunControls';
import { useStudio } from './hooks/useStudio';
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
import { PrivacyScreen } from './screens/PrivacyScreen';
import { SprintScreen } from './screens/SprintScreen';
import { StatsScreen } from './screens/StatsScreen';
import { CloudSyncProvider } from './state/cloudSync';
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
  const [settings, setSettings] = useState<{section?: SettingsSection; query?: string; setup: string} | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [launch, setLaunch] = useState<QuickLaunch>();
  const [setupVersion, setSetupVersion] = useState(0);
  const {lastSprintConfig, lastPracticeSetup, lastCarrySetup, lastAmcSetup, lastFactoringSetup} = state.prefs;
  const setup = JSON.stringify([lastSprintConfig,lastPracticeSetup,lastCarrySetup,lastAmcSetup,lastFactoringSetup]);
  const openSettings = (section?: SettingsSection, query?: string) => setSettings({section, query, setup});
  const closeSettings = () => {
    if (settings?.setup !== setup && !activeRun) {
      setLaunch(undefined);
      setSetupVersion(i => i + 1);
    }
    setSettings(null);
  };
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [soundUnavailable, setSoundUnavailable] = useState(false);

  const osReduced = useOsReducedMotion();
  const reducedMotionActive = resolveReducedMotion(state.prefs.reducedMotion, osReduced);

  useStudio(state.prefs);
  useEffect(() => {
    if (launch && launch.target.mode !== screen) setLaunch(undefined);
  }, [screen, launch]);
  useEffect(() => {
    if (
      screen === 'home' ||
      screen === 'library' ||
      screen === 'stats' ||
      screen === 'community' ||
      screen === 'privacy'
    ) {
      setActiveRun(false);
    }
    document.querySelector('main')?.scrollTo?.(0,0);
  }, [screen]);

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
      setLaunch(undefined);
      navigate(next);
    },
    [navigate],
  );

  const quickStart = (target: DrillTarget, drill = false) => {
    setLaunch({target, drill});
    navigate(target.mode);
  };
  const openStats = (id: string) => {
    handleNavigate('stats');
    requestAnimationFrame(() => {
      const section = document.getElementById(id);
      section?.focus({preventScroll:true});
      section?.scrollIntoView?.({block:'start'});
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || document.querySelector('dialog[open], [role="dialog"]')) return;
      const lower = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && lower === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (e.metaKey || e.ctrlKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.matches('input:not([data-testid="answer-input"]), textarea, select, [contenteditable]')) return;
      if (lower === 'z' || lower === 'm') {
        e.preventDefault();
        if (lower === 'z') setZen(prev => !prev);
        else cycleSound();
        return;
      }
      if (
        activeRun ||
        target?.matches('input, textarea, select, [contenteditable]') ||
        document.querySelector('[data-running]')
      ) return;
      const shortcut = (['home','sprint','library','practice','carry','factoring','amc','stats','community'] as const)[Number(e.key)];
      if (shortcut && /^[0-8]$/.test(e.key)) handleNavigate(shortcut);
      else if (lower === 't') cycleTheme();
      else if (e.key === '?') setShortcutsOpen(true);
      else if (e.key === 'Escape') setPaletteOpen(true);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRun, cycleTheme, cycleSound, handleNavigate]);

  return (
    <div
      className={
        'relative isolate flex h-dvh max-h-dvh w-full flex-col overflow-hidden bg-bg text-text'
      }
    >
      {!zen && (
        <TopBar screen={screen} active={activeRun} onNavigate={handleNavigate}
          onToggleZen={() => setZen(true)} onOpenSettings={() => openSettings()} onCommands={() => setPaletteOpen(true)} />
      )}
      {zen && !activeRun && (
        <button type="button" onClick={() => setZen(false)} className="self-end px-4 pt-3 text-xs text-muted">Exit Zen (Z)</button>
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

      <main key={setupVersion}
        className={
          activeRun
            ? 'relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain'
        }
      >
        {screen === 'home' && <HomeScreen reduced={reducedMotionActive} onStart={quickStart} onNavigate={handleNavigate} />}
        {screen === 'community' && <CommunityScreen />}
        {screen === 'privacy' && <PrivacyScreen onBack={() => handleNavigate('home')} />}

        {screen === 'sprint' && (
          <SprintScreen
            launch={launch}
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
            launch={launch}
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
            onOpenInLibrary={() => handleNavigate('library')}
          />
        )}

        {screen === 'carry' && (
          <CarryScreen
            launch={launch}
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
          />
        )}

        {screen === 'factoring' && (
          <FactoringScreen
            launch={launch}
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
          />
        )}

        {screen === 'amc' && (
          <AmcScreen
            launch={launch}
            zen={zen}
            onExitZen={() => setZen(false)}
            onRunActiveChange={setActiveRun}
          />
        )}

        {screen === 'stats' && (
          <StatsScreen
            onDrill={target => quickStart(target, true)}
            onGoSprint={() => handleNavigate('sprint')}
            onLaunchPractice={(setup, showMulSwitcher) => {
              launchPractice(setup, showMulSwitcher);
              handleNavigate('practice');
            }}
          />
        )}
      </main>

      {!zen && !activeRun && (
        <FooterBar onTheme={() => openSettings('Themes')} onSound={cycleSound}
          onCommands={() => setPaletteOpen(true)} onHelp={() => setShortcutsOpen(true)}>
          <MotionModePill
            mode={state.prefs.reducedMotion}
            reducedMotionActive={reducedMotionActive}
            onToggle={() => updatePrefs({ reducedMotion: reducedMotionActive ? 'off' : 'on' })}
          />
        </FooterBar>
      )}

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} onNavigate={handleNavigate}
        onStats={openStats} onSettings={openSettings} onSound={cycleSound} onZen={() => setZen(prev => !prev)}
        onHelp={() => setShortcutsOpen(true)}/>}
      {settings && <SettingsSheet open onClose={closeSettings}
        initialSection={settings.section} initialQuery={settings.query}
        prefs={state.prefs} soundUnavailable={soundUnavailable}
        onUpdatePrefs={updatePrefs} onResetAll={resetAllData}
        onOpenStatsPortability={() => openStats('archive')}
      />}
      <ShortcutModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <PwaUpdateToast suppress={activeRun} />
    </div>
  );
}

export function App() {
  return (
    <ArithmaStoreProvider>
      <CloudSyncProvider>
        <StudioShell />
      </CloudSyncProvider>
    </ArithmaStoreProvider>
  );
}
