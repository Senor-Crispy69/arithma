import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useArithmaStore } from '../state/store';

/** Draw the caret separately, leaving input editing, selection and IME entirely native. */
export function AnswerSlot({ value, children }: { value: string; children: ReactNode }) {
  const { state: { prefs: { studio } } } = useArithmaStore();
  const slot = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = slot.current;
    const input = container?.querySelector('input');
    if (!container || !input || studio.caretStyle === 'off') return;
    const align = { left: 0, center: 0.5, right: 1 }[studio.answerAlign];
    function position() {
      if (!container || !input) return;
      const overflow = input.scrollWidth > input.clientWidth;
      const anchor = overflow ? 0 : align;
      const index = input.readOnly ? value.length : (input.selectionStart ?? value.length);
      // Anchor an empty caret before the example instead of through its center.
      const width = !value && studio.showPlaceholder ? input.placeholder.length : value.length;
      const offset = index - width * anchor;
      container.style.setProperty('--caret-origin', `${anchor * 100}%`);
      container.style.setProperty('--caret-position', `calc(${offset} * (1ch + var(--answer-tracking)) - ${input.scrollLeft}px)`);
      container.dataset.selected = String(input.selectionStart !== input.selectionEnd);
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(position) : null;
    observer?.observe(input);
    position();
    input.addEventListener('selectionchange', position);
    input.addEventListener('scroll', position);
    input.addEventListener('select', position);
    return () => {
      input.removeEventListener('selectionchange', position);
      input.removeEventListener('scroll', position);
      input.removeEventListener('select', position);
      observer?.disconnect();
    };
  }, [studio, value]);

  return (
    <div className="answer-slot" ref={slot} data-caret={studio.caretStyle} data-blink={studio.caretBlink}>
      {children}
      <span className="answer-caret" aria-hidden="true" />
    </div>
  );
}
