import { act, render, screen } from '@testing-library/react';
import type { User } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { FooterBar } from '../components/FooterBar';
import type { SessionRecord } from '../engine/types';
import { CommunityScreen } from '../screens/CommunityScreen';
import { ArithmaStoreProvider } from './store';
import {
  clearCachedProfile,
  clearSyncQueue,
  CloudSyncContext,
  DEFAULT_CLOUD_SYNC,
  EMPTY_SYNC_QUEUE,
  enqueueRunInQueue,
  friendStatusUpdatePayload,
  fromCloudRunRow,
  isNetworkError,
  OFFLINE_LEADERBOARD_MESSAGE,
  readCachedProfile,
  readSyncQueue,
  resolveFailureSyncStatus,
  saveCachedProfile,
  saveSyncQueue,
  SYNC_QUEUE_KEY,
  toCloudRunRow,
  type CloudSyncContextValue,
} from './cloudSync';
import { OAUTH_RETURN_HASH_KEY, stripOAuthParams } from './supabase';

const mockUser = { id: 'u1', email: 'alice@example.com' } as User;

function makeCloudValue(overrides: Partial<CloudSyncContextValue> = {}): CloudSyncContextValue {
  return {
    ...DEFAULT_CLOUD_SYNC,
    isConfigured: true,
    online: true,
    user: mockUser,
    profile: { id: 'u1', handle: 'alice_math', xp: 42 },
    syncStatus: 'synced',
    ...overrides,
  };
}

describe('cloudSync helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/#/');
  });

  it('persists and dedupes runs in the offline sync queue', () => {
    const runA: SessionRecord = {
      id: 'sprint-1',
      mode: 'sprint',
      startedAt: '2026-12-30T16:00:00.000Z',
      durationMs: 30_000,
      configLabel: '30s • + − × ÷ • Standard',
      solvedCount: 12,
      avgMs: 2500,
      isPB: true,
    };
    let q = enqueueRunInQueue(EMPTY_SYNC_QUEUE, runA, '2026-12-30T16:00:05.000Z');
    q = enqueueRunInQueue(q, { ...runA, solvedCount: 13 }, '2026-12-30T16:00:06.000Z');
    expect(saveSyncQueue(q)).toBe(true);
    const loaded = readSyncQueue();
    expect(loaded.runs).toHaveLength(1);
    expect(loaded.runs[0]?.solvedCount).toBe(13);
    expect(loaded.stateDirty).toBe(true);
    expect(localStorage.getItem(SYNC_QUEUE_KEY)).toBeTruthy();
    clearSyncQueue();
    expect(readSyncQueue().runs).toHaveLength(0);
  });

  it('ignores invalid queue entries while keeping valid summaries', () => {
    const run = {
      id: 'queued', mode: 'sprint', startedAt: '2026-12-30T16:00:00.000Z',
      durationMs: 30_000, configLabel: '30s', solvedCount: 12, avgMs: 2500, isPB: false,
    };
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify({ runs: [null, run, { ...run, replay: ['bad'] }] }));
    expect(readSyncQueue().runs).toEqual([run]);
  });

  it('maps eligible runs and marks spoofed/ineligible runs incomplete for private sync', () => {
    const now = Date.parse('2026-12-30T17:00:00.000Z');
    const valid: SessionRecord = {
      id: 'sprint-ok',
      mode: 'sprint',
      startedAt: '2026-12-30T16:55:00.000Z',
      durationMs: 30_000,
      configLabel: '30s • + − × ÷ • Standard',
      solvedCount: 10,
      avgMs: 3000,
      isPB: true,
      xp: 45,
    };
    const row = toCloudRunRow('user-1', valid, now);
    expect(row.incomplete).toBe(false);
    expect(row.duration_seconds).toBe(30);
    expect(row.preset).toBe('Standard');
    expect(fromCloudRunRow(row)).toMatchObject({
      id: 'sprint-ok',
      mode: 'sprint',
      durationMs: 30_000,
      solvedCount: 10,
      isPB: true,
    });

    const ineligible = toCloudRunRow(
      'user-1',
      { ...valid, id: 'sprint-fast', solvedCount: 500, avgMs: 60 },
      now,
    );
    expect(ineligible.incomplete).toBe(true);
  });

  it('builds status-only payloads for friend request updates (0002 grants compliance)', () => {
    expect(friendStatusUpdatePayload('accepted')).toEqual({ status: 'accepted' });
    expect(Object.keys(friendStatusUpdatePayload('accepted'))).toEqual(['status']);
    expect(Object.keys(friendStatusUpdatePayload('blocked'))).toEqual(['status']);
  });

  it('detects network errors and maps them to offline-queued / offline-local statuses', () => {
    expect(isNetworkError('TypeError: Failed to fetch')).toBe(true);
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError({ message: 'Load failed' })).toBe(true);
    expect(isNetworkError('duplicate key value violates unique constraint')).toBe(false);

    expect(resolveFailureSyncStatus('TypeError: Failed to fetch', true, 2)).toBe('offline-queued');
    expect(resolveFailureSyncStatus('TypeError: Failed to fetch', true, 0)).toBe('offline-local');
    expect(resolveFailureSyncStatus('row-level security violation', true, 2)).toBe('error');
  });

  it('caches and validates cloud profile by user id', () => {
    saveCachedProfile({ id: 'u1', handle: 'alice_math', xp: 120 });
    expect(readCachedProfile('u1')).toEqual({ id: 'u1', handle: 'alice_math', xp: 120 });
    expect(readCachedProfile('other-user')).toBeNull();
    clearCachedProfile();
    expect(readCachedProfile('u1')).toBeNull();
  });

  it('Bug #1: notifies the router immediately when stripOAuthParams restores #/community', async () => {
    window.history.replaceState(null, '', '/?error=access_denied');
    sessionStorage.setItem(OAUTH_RETURN_HASH_KEY, '#/community');
    render(<App />);
    act(() => {
      stripOAuthParams(true);
    });
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#/community');
    expect(await screen.findByRole('heading', { name: 'Leaderboards' })).toBeVisible();
  });

  it('Bug #2 & #3 & #5: refreshes friendships on mount/focus, shows friendly offline error, and displays cached handle offline', async () => {
    const refreshFriendships = vi.fn(async () => {});
    const fetchLeaderboard = vi.fn(async () => ({
      rows: [],
      error: OFFLINE_LEADERBOARD_MESSAGE,
    }));
    const cloud = makeCloudValue({
      online: false,
      syncStatus: 'offline-queued',
      queuedCount: 2,
      refreshFriendships,
      fetchLeaderboard,
    });

    render(
      <ArithmaStoreProvider>
        <CloudSyncContext.Provider value={cloud}>
          <CommunityScreen />
        </CloudSyncContext.Provider>
      </ArithmaStoreProvider>,
    );

    expect(refreshFriendships).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(refreshFriendships).toHaveBeenCalledTimes(2);

    expect(screen.getByLabelText('Your cloud handle')).toHaveValue('alice_math');
    expect(screen.getByText('@alice_math · Offline · 2 queued')).toBeVisible();
    expect(await screen.findByText(OFFLINE_LEADERBOARD_MESSAGE)).toBeVisible();
    expect(screen.queryByText(/Failed to fetch/i)).not.toBeInTheDocument();
  });

  it('Bug #4: FooterBar shows Offline · N queued instead of Sync error when navigator.onLine is true', () => {
    const cloud = makeCloudValue({
      online: true,
      syncStatus: 'offline-queued',
      queuedCount: 3,
      syncError: null,
    });

    render(
      <ArithmaStoreProvider>
        <CloudSyncContext.Provider value={cloud}>
          <FooterBar
            onTheme={vi.fn()}
            onSound={vi.fn()}
            onCommands={vi.fn()}
            onHelp={vi.fn()}
          >
            <span>Motion</span>
          </FooterBar>
        </CloudSyncContext.Provider>
      </ArithmaStoreProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Offline · 3 queued');
    expect(screen.queryByText(/Sync error/i)).not.toBeInTheDocument();
  });
});
