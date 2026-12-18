import { useEffect, useState } from 'react';
import type { KeypadMode } from '../state/storage';

export function useKeypadVisible(mode: KeypadMode): boolean {
  const [autoTouch, setAutoTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const narrow = window.innerWidth < 768;
    const coarse =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    return narrow || coarse;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => {
      const narrow = window.innerWidth < 768;
      const coarse =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      setAutoTouch(narrow || coarse);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  if (mode === 'always') return true;
  if (mode === 'never') return false;
  return autoTouch;
}
