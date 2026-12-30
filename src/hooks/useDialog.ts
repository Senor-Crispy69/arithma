import { useLayoutEffect, useRef } from 'react';

/** Native modal focus containment and return focus for keyboard users. */
export function useDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.open = true;
    return () => dialog.close?.();
  }, []);
  return ref;
}
