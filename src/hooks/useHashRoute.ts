import { useCallback, useEffect, useState } from 'react';

export type ScreenId =
  | 'home'
  | 'sprint'
  | 'library'
  | 'practice'
  | 'carry'
  | 'factoring'
  | 'amc'
  | 'community'
  | 'stats'
  | 'privacy';

const SCREEN_HASHES: Record<ScreenId, string> = {
  home: '#/',
  sprint: '#/sprint',
  library: '#/library',
  practice: '#/practice',
  carry: '#/carry',
  factoring: '#/factoring',
  amc: '#/amc',
  stats: '#/stats',
  community: '#/community',
  privacy: '#/privacy',
};

export function parseHashScreen(hash: string): ScreenId {
  const clean = hash.replace(/^#\/?/, '').toLowerCase();
  if (clean === 'privacy') return 'privacy';
  if (clean === 'community') return 'community';
  if (clean === 'library') return 'library';
  if (clean === 'practice') return 'practice';
  if (clean === 'carry') return 'carry';
  if (clean === 'factoring') return 'factoring';
  if (clean === 'amc') return 'amc';
  if (clean === 'stats') return 'stats';
  if (clean === 'sprint') return 'sprint';
  return 'home';
}

function resolveCurrentScreen(): ScreenId {
  if (typeof window === 'undefined') return 'home';
  if (!window.location.hash && window.location.pathname.replace(/\/+$/, '') === '/privacy') {
    return 'privacy';
  }
  return parseHashScreen(window.location.hash);
}

export function useHashRoute(): [ScreenId, (next: ScreenId) => void] {
  const [screen, setScreen] = useState<ScreenId>(resolveCurrentScreen);

  useEffect(() => {
    const onHashChange = () => {
      setScreen(resolveCurrentScreen());
    };
    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);

  const navigate = useCallback((next: ScreenId) => {
    setScreen(next);
    const targetHash = SCREEN_HASHES[next];
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }, []);

  return [screen, navigate];
}
