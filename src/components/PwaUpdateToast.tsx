import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdateToast({ suppress }: { suppress: boolean }) {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh || suppress) {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-40 flex items-center gap-3 rounded-lg border border-accent bg-surface px-4 py-2.5 text-xs shadow-lg"
    >
      <span className="text-text">Update available</span>
      <button
        type="button"
        onClick={() => {
          void updateServiceWorker(true);
        }}
        className="rounded bg-accent px-2.5 py-1 font-semibold text-accent-fg"
      >
        Reload
      </button>
    </div>
  );
}
