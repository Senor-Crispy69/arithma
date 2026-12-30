import { isScore, SNAPSHOT_LIMIT, snapshotScores, type Player } from '../engine/community';

export const COMMUNITY_KEY = 'arithma.v1.community';
export const RESET_COMMUNITY = 'arithma:reset-community';
export const CODE_LIMIT = 72_000;
const MAX_FRIENDS = 24;
const PREFIX = 'AR1.';

export interface Friend extends Player {
  updatedAt: number;
}

export interface Community {
  handle: string;
  friends: Friend[];
}

export const EMPTY_COMMUNITY: Community = { handle: '', friends: [] };

export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@/, '').toLowerCase();
}

export function validHandle(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9_]{2,20}$/.test(value);
}

function isFriend(value: unknown): value is Friend {
  if (!value || typeof value !== 'object') return false;
  const friend = value as Friend;
  return Object.keys(friend).length === 3 && validHandle(friend.handle)
    && Number.isSafeInteger(friend.updatedAt) && friend.updatedAt >= 0 && friend.updatedAt <= 8.64e15
    && Array.isArray(friend.scores) && friend.scores.length <= SNAPSHOT_LIMIT
    && friend.scores.every(score => isScore(score) && Object.keys(score).length === 7 && score.at <= friend.updatedAt);
}

export function readCommunity(): Community | null {
  try {
    const stored = localStorage.getItem(COMMUNITY_KEY);
    if (!stored) return EMPTY_COMMUNITY;
    const data: Community = JSON.parse(stored);
    if ((data.handle === '' || validHandle(data.handle))
      && Array.isArray(data.friends) && data.friends.length <= MAX_FRIENDS && data.friends.every(isFriend)
      && new Set([data.handle, ...data.friends.map(f => f.handle)]).size === data.friends.length + 1) {
      return data;
    }
  } catch {
    // Report the problem without wiping stored profiles.
  }
  return null;
}

export function saveCommunity(data: Community): boolean {
  try {
    localStorage.setItem(COMMUNITY_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearCommunity(): void {
  try {
    localStorage.removeItem(COMMUNITY_KEY);
    window.dispatchEvent(new Event(RESET_COMMUNITY));
  } catch {
    // Browser storage failures are reported by the main store.
  }
}

export function inviteCode(player: Player, now: number): string {
  const snapshot: Friend = {
    handle: player.handle,
    updatedAt: now,
    scores: snapshotScores(player.scores, now),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  return PREFIX + btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
}

function parseFriend(input: string): Friend | null {
  if (!input.startsWith(PREFIX)) {
    const handle = normalizeHandle(input);
    return validHandle(handle) ? { handle, updatedAt: 0, scores: [] } : null;
  }
  if (input.length > CODE_LIMIT) return null;
  try {
    const bytes = Uint8Array.from(atob(input.slice(PREFIX.length)), c => c.charCodeAt(0));
    const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (isFriend(data) && data.updatedAt > 0) return data;
  } catch {
    return null;
  }
  return null;
}

export function addFriend(community: Community, input: string): { error: string } | { friend: Friend; data: Community } {
  const friend = parseFriend(input.trim());
  if (!friend) return { error: 'Use a handle with 2–20 letters, digits or underscores, or paste a complete invite code.' };
  if (friend.handle === community.handle) return { error: 'That’s your own handle. Enter a friend’s instead.' };
  const existing = community.friends.find(f => f.handle === friend.handle);
  if (existing && !friend.updatedAt) return { error: 'Already added. Paste their invite code to update scores.' };
  if (existing && existing.updatedAt >= friend.updatedAt) return { error: 'You already have this snapshot or a newer one.' };
  if (!existing && community.friends.length >= MAX_FRIENDS) return { error: 'Your local list is full. Remove a friend before adding another.' };
  return {
    friend,
    data: {
      ...community,
      friends: [friend, ...community.friends.filter(f => f.handle !== friend.handle)],
    },
  };
}
