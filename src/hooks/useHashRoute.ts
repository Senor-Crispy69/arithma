import { useCallback, useEffect, useState } from 'react';

export type ScreenId = 'sprint' | 'library' | 'practice' | 'stats';

const SCREEN_HASHES: Record<ScreenId, string> = {
  sprint: '#/sprint',
  library: '#/library',
  practice: '#/practice',
  stats: '#/stats',
};

export function parseHashScreen(hash: string): ScreenId {
  const clean = hash.replace(/^#\/?/, '').toLowerCase();
  if (clean === 'library') return 'library';
  if (clean === 'practice') return 'practice';
  if (clean === 'stats') return 'stats';
  return 'sprint';
}

export function useHashRoute(): [ScreenId, (next: ScreenId) => void] {
  const [screen, setScreen] = useState<ScreenId>(() =>
    typeof window !== 'undefined' ? parseHashScreen(window.location.hash) : 'sprint',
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
