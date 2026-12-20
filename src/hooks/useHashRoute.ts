import { useCallback, useEffect, useState } from 'react';

export type ScreenId =
  | 'home'
  | 'sprint'
  | 'library'
  | 'practice'
  | 'carry'
  | 'factoring'
  | 'amc'
  | 'stats';

const SCREEN_HASHES: Record<ScreenId, string> = {
  home: '#/',
  sprint: '#/sprint',
  library: '#/library',
  practice: '#/practice',
  carry: '#/carry',
  factoring: '#/factoring',
  amc: '#/amc',
  stats: '#/stats',
};

export function parseHashScreen(hash: string): ScreenId {
  const clean = hash.replace(/^#\/?/, '').toLowerCase();
  if (clean === 'library') return 'library';
  if (clean === 'practice') return 'practice';
  if (clean === 'carry') return 'carry';
  if (clean === 'factoring') return 'factoring';
  if (clean === 'amc') return 'amc';
  if (clean === 'stats') return 'stats';
  if (clean === 'sprint') return 'sprint';
  return 'home';
}

export function useHashRoute(): [ScreenId, (next: ScreenId) => void] {
  const [screen, setScreen] = useState<ScreenId>(() =>
    typeof window !== 'undefined' ? parseHashScreen(window.location.hash) : 'home',
  );

  useEffect(() => {
    const onHashChange = () => {
      setScreen(parseHashScreen(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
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
