import { useEffect, useState } from 'react';
import type { ReducedMotionMode } from '../state/storage';

const QUERY = '(prefers-reduced-motion: reduce)';

export function useOsReducedMotion(): boolean {
  const [osReduced, setOsReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(QUERY);
    const update = () => setOsReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return osReduced;
}

export function resolveReducedMotion(mode: ReducedMotionMode, osReduced: boolean): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return osReduced;
}
