import type { User } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Score } from '../engine/community';
import { CloudSyncContext, DEFAULT_CLOUD_SYNC, type CloudSyncContextValue } from '../state/cloudSync';
import { ArithmaStoreProvider } from '../state/store';
import { createDefaultState, persistStateImmediate } from '../state/storage';
import { addFriend, clearCommunity, EMPTY_COMMUNITY, inviteCode, readCommunity, saveCommunity } from '../state/community';
import { CommunityScreen } from './CommunityScreen';

describe('offline friends', () => {
  beforeEach(() => localStorage.clear());

  it('rejects malformed, stale, duplicate and self invites', () => {
    const me = { handle: 'alice', friends: [] };
    expect(addFriend(me, 'AR1.notbase64')).toHaveProperty('error');
    expect(addFriend(me, 'AR1.' + btoa('{"handle":"bob","scores":[{}],"updatedAt":1}'))).toHaveProperty('error');
    expect(addFriend(me, '@ALICE')).toHaveProperty('error');
    const code = inviteCode({ handle: 'bob', scores: [] }, 500);
    const added = addFriend(me, code);
    if ('error' in added) throw new Error(added.error);
    expect(addFriend(added.data, code)).toHaveProperty('error');
    expect(addFriend(added.data, '@bob')).toHaveProperty('error');
  });

  it('adds a handle, imports a score snapshot, compares bests and resets local friends', async () => {
    const user = userEvent.setup();
    const state = createDefaultState();
    state.runs = [{
      id: 'self', mode: 'sprint', startedAt: new Date(Date.now() - 60_000).toISOString(),
      configLabel: '30s • + − × ÷ • Standard', durationMs: 30_000, solvedCount: 8, avgMs: 3100, isPB: true,
    }];
    persistStateImmediate(state);
    const view = render(<ArithmaStoreProvider><CommunityScreen /></ArithmaStoreProvider>);
    await user.type(screen.getByLabelText('Your local handle'), 'Alice');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const field = screen.getByLabelText(/friend’s handle/i);
    await user.type(field, '@bob');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Awaiting invite code')).toBeVisible();
    const code = inviteCode({ handle: 'bob', scores: [{
      mode: 'sprint', preset: 'Standard', durationMs: 30000, untimed: false,
      at: Date.now() - 120_000, solved: 9, avgMs: 2910,
    }] }, Date.now());
    await user.click(field);
    await user.paste(code);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(readCommunity()?.friends).toHaveLength(1);
    const comparison = screen.getByTestId('pb-comparison');
    expect(comparison).toHaveTextContent('16.0 PPM');
    expect(comparison).toHaveTextContent('18.0 PPM');
    expect(within(screen.getByTestId('activity-feed')).getByText('@bob')).toBeVisible();
    await user.selectOptions(screen.getByLabelText('Duration'), '60');
    expect(screen.getByText(/no scores yet/i)).toBeVisible();
    view.unmount();
    clearCommunity();
    expect(readCommunity()).toEqual(EMPTY_COMMUNITY);
  });
});

function score(solved: number): Score {
  return {
    mode: 'sprint', preset: 'Standard', durationMs: 30_000, untimed: false,
    at: Date.now() - 120_000, solved, avgMs: Math.round(30_000 / solved),
  };
}

function signedIn(overrides: Partial<CloudSyncContextValue> = {}): CloudSyncContextValue {
  return {
    ...DEFAULT_CLOUD_SYNC,
    isConfigured: true,
    online: true,
    syncStatus: 'synced',
    user: { id: 'viewer' } as User,
    profile: { id: 'viewer', handle: 'river', xp: 100 },
    friendships: ['alex', 'lin'].map(handle => ({
      id: 'friend-' + handle, peerId: 'peer-' + handle, peerHandle: handle,
      status: 'accepted', direction: 'incoming', createdAt: '2026-01-01T12:00:00Z',
    })),
    ...overrides,
  };
}

function communityView(cloud: CloudSyncContextValue) {
  return (
    <ArithmaStoreProvider>
      <CloudSyncContext.Provider value={cloud}><CommunityScreen /></CloudSyncContext.Provider>
    </ArithmaStoreProvider>
  );
}

describe('local and cloud comparisons', () => {
  beforeEach(() => {
    localStorage.clear();
    const state = createDefaultState();
    state.runs = [{
      id: 'viewer', mode: 'sprint', startedAt: new Date(Date.now() - 60_000).toISOString(),
      configLabel: '30s • + − × ÷ • Standard', durationMs: 30_000, solvedCount: 8, avgMs: 3100, isPB: true,
    }];
    persistStateImmediate(state);
    // The local and cloud players deliberately have each other's handles.
    saveCommunity({
      handle: 'alex',
      friends: [{ handle: 'river', updatedAt: Date.now() - 1000, scores: [score(12)] }],
    });
  });

  it('switches to the local board on compare and invite import, independent of cloud handles', async () => {
    const user = userEvent.setup();
    render(communityView(signedIn()));
    const local = within(screen.getByTestId('friends'));
    const board = within(screen.getByTestId('leaderboards'));
    expect(board.getByRole('button', { name: 'Global' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(local.getByRole('button', { name: '@river · Compare' }));
    expect(board.getByRole('button', { name: 'Local' })).toHaveAttribute('aria-pressed', 'true');
    expect(board.getByRole('table')).toHaveTextContent('@alex (you)');
    expect(board.getByTestId('pb-comparison')).toHaveTextContent(/16.0 PPM.*@river.*24.0 PPM/);
    await user.click(local.getByRole('button', { name: 'Copy invite code' }));
    const result = addFriend(EMPTY_COMMUNITY, await navigator.clipboard.readText());
    expect(result).toMatchObject({ friend: { handle: 'alex', scores: [{ solved: 8 }] } });

    await user.click(board.getByRole('button', { name: 'Global' }));
    await user.click(local.getByLabelText(/friend’s handle/i));
    await user.paste(inviteCode({ handle: 'river', scores: [score(13)] }, Date.now()));
    await user.click(local.getByRole('button', { name: 'Add' }));
    expect(board.getByRole('button', { name: 'Local' })).toHaveAttribute('aria-pressed', 'true');
    expect(board.getByTestId('pb-comparison')).toHaveTextContent(/@river.*26.0 PPM/);
  });

  it('keeps scores separate for matching handles and ignores late responses after a peer switch', async () => {
    const user = userEvent.setup();
    type PeerResponse = Awaited<ReturnType<CloudSyncContextValue['fetchPeerBestScores']>>;
    let finish!: (response: PeerResponse) => void;
    const delayed = new Promise<PeerResponse>(resolve => { finish = resolve; });
    const fetchPeerBestScores = vi.fn<CloudSyncContextValue['fetchPeerBestScores']>()
      .mockResolvedValueOnce({ scores: [score(10)], error: null })
      .mockReturnValueOnce(delayed)
      .mockResolvedValueOnce({ scores: [score(11)], error: null });
    const cloud = signedIn({ fetchPeerBestScores });
    const view = render(communityView(cloud));
    const friends = within(screen.getByTestId('cloud-friends'));
    await user.click(friends.getByRole('button', { name: '@alex · Compare' }));
    const comparison = screen.getByTestId('pb-comparison');
    expect(comparison).toHaveTextContent(/16.0 PPM.*@alex.*20.0 PPM/);
    await user.click(friends.getByRole('button', { name: '@lin · Compare' }));
    expect(comparison).toHaveTextContent(/@lin.*Loading personal bests/);
    expect(comparison).not.toHaveTextContent('20.0 PPM');
    await user.click(friends.getByRole('button', { name: '@alex · Compare' }));
    await act(async () => finish({ scores: [score(30)], error: null }));
    expect(comparison).toHaveTextContent(/@alex.*22.0 PPM/);
    expect(comparison).not.toHaveTextContent('60.0 PPM');
    await act(async () => view.rerender(communityView({ ...cloud, friendships: [] })));
    expect(screen.queryByTestId('pb-comparison')).toBeNull();
  });

  it('waits for a connection, offers a retry on failure and clears scores on account switch', async () => {
    const user = userEvent.setup();
    const fetchPeerBestScores = vi.fn<CloudSyncContextValue['fetchPeerBestScores']>()
      .mockResolvedValueOnce({ scores: [], error: 'Failed to fetch' })
      .mockResolvedValueOnce({ scores: [score(15)], error: null });
    const cloud = signedIn({ fetchPeerBestScores });
    const view = render(communityView({ ...cloud, online: false }));
    await user.click(screen.getByRole('button', { name: '@lin · Compare' }));
    const comparison = within(screen.getByTestId('pb-comparison'));
    expect(comparison.getByRole('status')).toHaveTextContent(/offline/i);
    expect(fetchPeerBestScores).not.toHaveBeenCalled();
    await act(async () => view.rerender(communityView(cloud)));
    expect(await comparison.findByRole('alert')).toHaveTextContent(/couldn’t load/i);
    await user.click(comparison.getByRole('button', { name: 'Try again' }));
    expect(await comparison.findByText(/30.0/)).toBeVisible();
    await act(async () => view.rerender(communityView({ ...cloud, user: { id: 'other' } as User })));
    expect(screen.queryByTestId('pb-comparison')).toBeNull();
  });
});
