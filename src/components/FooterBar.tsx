export function FooterBar({ activeRun }: { activeRun: boolean }) {
  return (
    <footer className="hidden border-t border-border bg-surface/70 py-2 text-xs text-muted sm:block">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6">
        <div className="flex items-center gap-4">
          {activeRun ? (
            <>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">0–9</kbd> answer
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">Z</kbd> zen
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">M</kbd> sound
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">Esc</kbd> end/abort
              </span>
            </>
          ) : (
            <>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">1–4</kbd> screens
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">T</kbd> theme
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">Z</kbd> zen
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px]">?</kbd> shortcuts
              </span>
            </>
          )}
        </div>
        <span className="font-mono text-[11px]">Local-only • Offline ready</span>
      </div>
    </footer>
  );
}
