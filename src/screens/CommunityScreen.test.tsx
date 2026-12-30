import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ArithmaStoreProvider } from '../state/store';
import { createDefaultState, persistStateImmediate } from '../state/storage';
import { addFriend, clearCommunity, EMPTY_COMMUNITY, inviteCode, readCommunity } from '../state/community';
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
