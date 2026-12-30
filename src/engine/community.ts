import type { PersonalBestRecord, SessionMode, SessionRecord } from './types';

export const PROTOCOLS = {
  sprint: 'Sprint', practice: 'Practice', carry: 'Carry', factoring: 'Factoring', amc: 'AMC',
} satisfies Record<SessionMode, string>;

/** Zero represents untimed practice. */
export const BOARD_DURATIONS: Record<SessionMode, number[]> = {
  sprint: [30, 60, 120, 180, 300],
  practice: [0, 30, 60, 120, 180, 300],
  carry: [0, 60, 120, 180, 300],
  factoring: [0, 60, 120, 180, 300],
  amc: [0, 120, 300, 600],
};

export type Period = 'Daily' | 'Weekly' | 'All-time';
export interface BoardFilter {
  mode: SessionMode;
  duration: number | 'all';
  preset: string;
}

/** Deliberately excludes problem text, inputs, device details and preferences. */
export interface Score {
  mode: SessionMode;
  at: number;
  durationMs: number;
  untimed: boolean;
  preset: string;
  solved: number;
  avgMs: number;
}

export interface Player {
  handle: string;
  scores: Score[];
}

export function isScore(value: unknown): value is Score {
  if (!value || typeof value !== 'object') return false;
  const s = value as Score;
  return typeof s.mode === 'string' && Object.hasOwn(PROTOCOLS, s.mode)
    && typeof s.preset === 'string' && s.preset.length > 0 && s.preset.length <= 160
    && typeof s.untimed === 'boolean'
    && Number.isSafeInteger(s.at) && s.at > 0 && s.at <= 8.64e15
    && Number.isSafeInteger(s.durationMs) && s.durationMs >= 1000
    && BOARD_DURATIONS[s.mode].includes(durationOf(s))
    && Number.isSafeInteger(s.solved) && s.solved > 0 && s.solved <= s.durationMs
    && Number.isSafeInteger(s.avgMs) && s.avgMs >= 0;
}

export function presetLabel(mode: SessionMode, label: string, fingerprint?: string): string {
  const parts = label.split(' • ');
  if (mode !== 'sprint') return parts.slice(1, -1).join(' · ') || label;
  const [, ops, preset] = parts;
  if (!preset) return label;
  const ranges = preset === 'Custom' && typeof fingerprint === 'string'
    ? fingerprint.split('|').slice(2) : [];
  return [preset, ops === '+ − × ÷' ? '' : ops, ...ranges].filter(Boolean).join(' · ');
}

/** Restore retained sprint PBs that have rolled off the bounded session history. */
export function collectScores(runs: readonly SessionRecord[], pbs: readonly PersonalBestRecord[]): Score[] {
  const scores: Score[] = [];
  const recorded = new Set<string>();
  for (const run of runs) {
    if (run.incomplete || !run.solvedCount) continue;
    scores.push({
      mode: run.mode,
      preset: presetLabel(run.mode, run.configLabel, run.fingerprint),
      at: Date.parse(run.startedAt),
      durationMs: Math.round(run.durationMs),
      untimed: run.configLabel.endsWith('Untimed'),
      solved: run.solvedCount,
      avgMs: Math.round(run.avgMs),
    });
    if (run.mode === 'sprint') recorded.add(`${run.startedAt}/${run.fingerprint}`);
  }
  for (const pb of pbs) {
    if (recorded.has(`${pb.achievedAt}/${pb.fingerprint}`)) continue;
    scores.push({
      mode: 'sprint',
      preset: presetLabel('sprint', pb.configLabel, pb.fingerprint),
      at: Date.parse(pb.achievedAt),
      durationMs: pb.durationSeconds * 1000,
      untimed: false,
      solved: pb.solvedCount,
      avgMs: Math.round(pb.avgTimeMs),
    });
  }
  return scores.filter(isScore).sort((a, b) => b.at - a.at);
}

export function ppm(score: Score): number {
  return score.solved * 60_000 / score.durationMs;
}

function byBest(a: Score, b: Score): number {
  return ppm(b) - ppm(a) || b.solved - a.solved || a.avgMs - b.avgMs;
}

// Calendar boundaries use local midnight, including daylight saving transitions.
export function since(period: Period, now: number, monday: boolean): number {
  if (period === 'All-time') return 0;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === 'Weekly') start.setDate(start.getDate() - (start.getDay() + (monday ? 6 : 0)) % 7);
  return start.getTime();
}

export function durationOf(score: Score): number {
  return score.untimed ? 0 : score.durationMs / 1000;
}

export function leaderboard(players: Player[], filter: BoardFilter, period: Period, now: number, monday = false) {
  const start = since(period, now, monday);
  const rows = players.flatMap(({ handle, scores }) => {
    const best = scores.filter(s => s.at >= start && s.at <= now && filter.mode === s.mode
      && (filter.duration === 'all' || filter.duration === durationOf(s))
      && (!filter.preset || filter.preset === s.preset)).sort(byBest)[0];
    return best ? [{ handle, best }] : [];
  }).sort((a, b) => byBest(a.best, b.best));
  let rank = 1;
  return rows.map(({ handle, best }, i) => {
    const previous = rows[i - 1];
    if (previous && byBest(previous.best, best)) rank = i + 1;
    return { handle, best, rank };
  });
}

export const SNAPSHOT_LIMIT = 64;

/** Prioritize recent activity, then the best score per configuration in each time window. */
export function snapshotScores(scores: Score[], now: number): Score[] {
  const available = scores.filter(s => s.at <= now).sort((a, b) => b.at - a.at);
  const selected = new Set(available.slice(0, 8));
  const ordered = available.sort(byBest);
  // Include weekly bests for either local start-of-week preference.
  for (const start of [0, since('Weekly', now, false), since('Weekly', now, true), since('Daily', now, false)]) {
    const seen = new Set<string>();
    for (const score of ordered) {
      if (score.at < start) continue;
      const key = `${score.mode}/${durationOf(score)}/${score.preset}`;
      if (seen.has(key)) continue;
      selected.add(score);
      seen.add(key);
      if (selected.size >= SNAPSHOT_LIMIT) break;
    }
    if (selected.size >= SNAPSHOT_LIMIT) break;
  }
  return [...selected];
}
