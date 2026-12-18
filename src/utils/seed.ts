export function readSeedFromUrl(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  const search = new URLSearchParams(window.location.search);
  const raw = search.get('seed');
  if (raw === null) return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}
