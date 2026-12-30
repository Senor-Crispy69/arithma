const paths = {
  home: 'M3 7h18v12H3zM7 11h.01M12 11h.01M17 11h.01M8 15h8M8 4h8',
  library: 'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
  stats: 'M4 19v-5m5 5V4m5 15V9m5 10V6',
  community: 'M15 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M16 4a3.5 3.5 0 0 1 0 7m2 3a5 5 0 0 1 4 5v1',
  settings: 'M3 6h10m4 0h4M3 18h4m4 0h10M17 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  command: 'M9 9V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V9',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  sprint: 'M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0M10 2h4m-2 12 3-4m3-2 2-2',
  practice: 'M3 11a9 9 0 0 1 15-6l3 3m0-5v5h-5M21 13A9 9 0 0 1 6 19l-3-3m0 5v-5h5',
  carry: 'M2 18h6v-6h6V6h7M4 8l5-5H5m4 0v4',
  factoring: 'M6 3C2 7 2 17 6 21m12 0c4-4 4-14 0-18M9 9l6 6m-6 0 6-6',
  amc: 'M3 8l9-5 9 5-9 5-9-5m4 3v5l5 3 5-3v-5m4-3v8',
  streak: 'M12 22a8 8 0 0 0 8-8c0-4-2-7-4-8 0 2-1 3-2 4 0-4-2-7-5-8 1 6-5 7-5 12a8 8 0 0 0 8 8Zm-3-3c0-2 2-3 3-6 1 3 3 4 3 6a3 3 0 0 1-6 0Z',
  solved: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-13 0 3 3 5-6',
  level: 'M3 8l9-5 9 5-9 5-9-5m0 5 9 5 9-5M3 17l9 5 9-5',
  muted: 'M11 4 5 9H2v6h3l6 5zM16 10l5 5m-5 0 5-5',
  volume: 'M11 4 5 9H2v6h3l6 5zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12',
  zen: 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',
  enter: 'M20 6v8H4m6-6-6 6 6 6',
  right: 'M5 12h14m-6-6 6 6-6 6',
  left: 'M19 12H5m6-6-6 6 6 6',
  adjust: 'M4 6h4m4 0h8M4 12h10m4 0h2M4 18h2m4 0h10M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z',
};
export function Icon({name, size = 18}: {name:keyof typeof paths; size?:number}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'stats' ? 2.5 : 1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
