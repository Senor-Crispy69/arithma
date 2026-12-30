let installed = false;
let pointerFocused: Element | null = null;

const NAVIGATION_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function ensureListeners(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const markPointer = (e: Event) => {
    pointerFocused = e.target instanceof Element ? e.target.closest('button, a') : null;
  };

  window.addEventListener('pointerdown', markPointer, true);
  window.addEventListener('mousedown', markPointer, true);

  window.addEventListener(
    'focusin',
    (e: FocusEvent) => {
      const control = e.target instanceof Element ? e.target.closest('button, a') : null;
      if (control !== pointerFocused) {
        pointerFocused = null;
      }
    },
    true,
  );

  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if (NAVIGATION_KEYS.has(e.key)) {
        pointerFocused = null;
      }
    },
    true,
  );
}

/**
 * Returns true when the given control received focus from keyboard navigation or
 * programmatic focus rather than a pointer click.
 * Lets pointer users click a setup pill and press Enter to start immediately while
 * preserving native keyboard activation on focused buttons and links.
 */
export function isKeyboardNavigating(target?: EventTarget | null): boolean {
  ensureListeners();
  const control = target instanceof Element ? target.closest('button, a') : null;
  if (control) {
    return control !== pointerFocused;
  }
  return pointerFocused === null;
}

ensureListeners();
