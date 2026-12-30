import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_DURATIONS, collectScores, durationOf, leaderboard, ppm, PROTOCOLS,
  type BoardFilter, type Period, type Player, type Score,
} from '../engine/community';
import type { SessionMode } from '../engine/types';
import {
  OFFLINE_LEADERBOARD_MESSAGE,
  useCloudSync,
  type CloudFriendship,
  type FriendActivityRow,
  type LeaderboardRow,
  type LeaderboardScope,
} from '../state/cloudSync';
import {
  addFriend, CODE_LIMIT, EMPTY_COMMUNITY, inviteCode, normalizeHandle,
  readCommunity, RESET_COMMUNITY, saveCommunity, validHandle, type Community,
} from '../state/community';
import { useArithmaStore } from '../state/store';

const field = 'min-w-0 w-full rounded-lg border border-border bg-bg px-2.5 py-2.5 text-sm text-text';
const button = 'shrink-0 rounded-lg border border-border px-3 py-2 text-sm font-medium text-text hover:border-accent disabled:opacity-50';
const primaryButton = 'shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-95 disabled:opacity-50';
const label = 'grid min-w-0 gap-1 text-xs text-muted';
const panel = 'min-w-0 space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5';

function who(player: Player, self: Player) {
  return player === self ? 'You' : '@' + player.handle;
}

function durationLabel(seconds: number) {
  return seconds ? `${seconds}s` : 'Untimed';
}

function scoreLabel(score: Score) {
  return `${score.preset} · ${durationLabel(durationOf(score))}`;
}

function rowToScore(row: {
  mode: SessionMode;
  startedAt: string;
  durationMs: number;
  untimed: boolean;
  preset: string;
  solvedCount: number;
  avgMs: number;
}): Score {
  return {
    mode: row.mode,
    at: Date.parse(row.startedAt),
    durationMs: row.durationMs,
    untimed: row.untimed,
    preset: row.preset,
    solved: row.solvedCount,
    avgMs: row.avgMs,
  };
}

function Scoreboard({
  players,
  now,
  opponent,
  scope,
  onScopeChange,
  showGlobalToggle,
  signedIn,
  cloudRows,
  cloudLoading,
  cloudError,
  onRefreshCloud,
  filter,
  onFilterChange,
  period,
  onPeriodChange,
  selfUserId,
  peerBestScores,
  peerHandle,
}: {
  players: Player[];
  now: number;
  opponent?: Player;
  scope: LeaderboardScope;
  onScopeChange: (next: LeaderboardScope) => void;
  showGlobalToggle: boolean;
  signedIn: boolean;
  cloudRows: LeaderboardRow[];
  cloudLoading: boolean;
  cloudError: string | null;
  onRefreshCloud: () => void;
  filter: BoardFilter;
  onFilterChange: (next: BoardFilter) => void;
  period: Period;
  onPeriodChange: (next: Period) => void;
  selfUserId: string | null;
  peerBestScores: Score[] | null;
  peerHandle: string | null;
}) {
  const self = players[0]!;
  const monday = useArithmaStore().state.prefs.studio.weekStartsMonday;

  const presets = useMemo(() => {
    const set = new Set(filter.mode === 'sprint' ? ['Gentle', 'Standard', 'Heavy'] : []);
    for (const player of players) {
      for (const score of player.scores) {
        if (score.mode === filter.mode) set.add(score.preset);
      }
    }
    for (const row of cloudRows) {
      if (row.mode === filter.mode) set.add(row.preset);
    }
    return set;
  }, [players, cloudRows, filter.mode]);
  // A removed friend might have held the only score for a particular preset.
  const activeFilter = useMemo(
    () => (scope === 'local' ? (presets.has(filter.preset) ? filter : { ...filter, preset: '' }) : filter),
    [scope, presets, filter],
  );
  const standings = leaderboard(players, activeFilter, period, now, monday);
  const comparison = period === 'All-time' ? standings : leaderboard(players, activeFilter, 'All-time', now);
  const localLabel = self.handle ? `@${self.handle} (you)` : 'You';

  const cloudComparison = useMemo(() => {
    if (!peerHandle || !peerBestScores) return null;
    const peerPlayer: Player = { handle: peerHandle, scores: peerBestScores };
    const board = leaderboard([self, peerPlayer], activeFilter, 'All-time', now);
    return {
      peerHandle,
      selfBest: board.find((r) => r.handle === self.handle)?.best,
      peerBest: board.find((r) => r.handle === peerHandle)?.best,
    };
  }, [peerHandle, peerBestScores, self, activeFilter, now]);

  const showScopes = showGlobalToggle || signedIn;

  return (
    <section className={panel} data-testid="leaderboards" aria-label="Leaderboard standings">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Ranking period" className="flex flex-wrap gap-1">
          {(['Daily', 'Weekly', 'All-time'] as const).map(name => (
            <button key={name} type="button" aria-pressed={period === name} onClick={() => onPeriodChange(name)}
              className={`rounded-md px-3 py-2 text-sm ${period === name ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-surface-2 hover:text-text'}`}>
              {name}
            </button>
          ))}
        </div>
        {showScopes && (
          <div role="group" aria-label="Leaderboard scope" className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-bg p-0.5">
            {signedIn && (
              <>
                <button
                  type="button"
                  aria-pressed={scope === 'global'}
                  onClick={() => onScopeChange('global')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${scope === 'global' ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'}`}
                >
                  Global
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'friends'}
                  onClick={() => onScopeChange('friends')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${scope === 'friends' ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'}`}
                >
                  Friends
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'local'}
                  onClick={() => onScopeChange('local')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${scope === 'local' ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'}`}
                >
                  Local
                </button>
              </>
            )}
            {!signedIn && (
              <>
                <button
                  type="button"
                  aria-pressed={scope === 'local'}
                  onClick={() => onScopeChange('local')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${scope === 'local' ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'}`}
                >
                  Local
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'global'}
                  onClick={() => onScopeChange('global')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${scope === 'global' ? 'bg-surface-2 text-text' : 'text-muted hover:text-text'}`}
                >
                  Global
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1.5fr]">
        <label className={label}>Protocol
          <select className={field} value={filter.mode}
            onChange={e => onFilterChange({ mode: e.target.value as SessionMode, duration: 'all', preset: '' })}>
            {Object.entries(PROTOCOLS).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <label className={label}>Duration
          <select className={field} value={filter.duration}
            onChange={e => onFilterChange({ ...filter, duration: e.target.value === 'all' ? 'all' : Number(e.target.value) })}>
            <option value="all">All durations</option>
            {BOARD_DURATIONS[filter.mode].map(seconds => (
              <option key={seconds} value={seconds}>{durationLabel(seconds)}</option>
            ))}
          </select>
        </label>
        <label className={`${label} col-span-2 sm:col-span-1`}>Preset or focus
          <select className={field} value={activeFilter.preset} onChange={e => onFilterChange({ ...filter, preset: e.target.value })}>
            <option value="">All presets</option>
            {[...presets].map(preset => <option key={preset}>{preset}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs leading-relaxed text-muted">
          Best completed run per player, ranked by problems solved per minute.
          {scope === 'local' ? ' Shared scores are self-reported.' : ' Only players with a claimed @handle appear on cloud boards.'}
          {period === 'Weekly' && ` The week starts ${monday ? 'Monday' : 'Sunday'} at local midnight.`}
        </p>
        {scope !== 'local' && (
          <button type="button" onClick={onRefreshCloud} disabled={cloudLoading} className="text-xs font-medium text-accent hover:underline disabled:opacity-50">
            {cloudLoading ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </div>

      {scope === 'local' && (
        standings.length === 0 ? (
          <p role="status" className="rounded-lg bg-bg p-5 text-center text-sm text-muted">
            No scores yet. Finish a run or choose a different filter.
          </p>
        ) : (
          <table className="w-full table-fixed text-left text-sm tabular-nums">
            <caption className="sr-only">{period} {PROTOCOLS[filter.mode]} standings</caption>
            <thead className="text-xs text-muted">
              <tr>
                <th className="w-7 pb-2 font-medium">#</th><th className="pb-2 font-medium">Player</th>
                <th className="w-14 pb-2 text-right font-medium">Solved</th>
                <th className="w-16 pb-2 text-right font-medium">PPM</th>
              </tr>
            </thead>
            <tbody>{standings.map(({ handle, best, rank }) => (
              <tr key={handle} className="border-t border-border">
                <td className="font-mono text-muted">{rank}</td>
                <th scope="row" className="break-words py-3 font-medium">
                  {handle === self.handle ? localLabel : '@' + handle}
                  <span className="mt-0.5 block text-xs font-normal text-muted">{scoreLabel(best)}</span>
                </th>
                <td className="text-right font-mono">{best.solved}</td>
                <td className="text-right font-mono font-semibold text-accent">{ppm(best).toFixed(1)}</td>
              </tr>
            ))}</tbody>
          </table>
        )
      )}

      {scope !== 'local' && (
        cloudError ? (
          <p
            role={cloudError === OFFLINE_LEADERBOARD_MESSAGE ? 'status' : 'alert'}
            className={`rounded-lg bg-bg p-4 text-center text-sm ${cloudError === OFFLINE_LEADERBOARD_MESSAGE ? 'text-muted' : 'text-danger'}`}
          >
            {cloudError}
          </p>
        ) : cloudLoading && cloudRows.length === 0 ? (
          <p role="status" className="rounded-lg bg-bg p-5 text-center text-sm text-muted">
            Loading {scope} leaderboard…
          </p>
        ) : cloudRows.length === 0 ? (
          <p role="status" className="rounded-lg bg-bg p-5 text-center text-sm text-muted">
            {scope === 'friends'
              ? 'No friend scores match this filter yet. Add friends by @handle or finish a run.'
              : 'No cloud scores yet for this filter. Claim a @handle and finish a timed or untimed run.'}
          </p>
        ) : (
          <table className="w-full table-fixed text-left text-sm tabular-nums">
            <caption className="sr-only">{period} {scope} {PROTOCOLS[filter.mode]} standings</caption>
            <thead className="text-xs text-muted">
              <tr>
                <th className="w-7 pb-2 font-medium">#</th><th className="pb-2 font-medium">Player</th>
                <th className="w-14 pb-2 text-right font-medium">Solved</th>
                <th className="w-16 pb-2 text-right font-medium">PPM</th>
              </tr>
            </thead>
            <tbody>{cloudRows.map((row) => {
              const s = rowToScore(row);
              const isSelf = Boolean(selfUserId && row.userId === selfUserId);
              return (
                <tr key={row.userId} className="border-t border-border">
                  <td className="font-mono text-muted">{row.rank}</td>
                  <th scope="row" className="break-words py-3 font-medium">
                    @{row.handle}{isSelf ? ' (you)' : ''}
                    <span className="mt-0.5 block text-xs font-normal text-muted">{scoreLabel(s)}</span>
                  </th>
                  <td className="text-right font-mono">{row.solvedCount}</td>
                  <td className="text-right font-mono font-semibold text-accent">{row.ppm.toFixed(1)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        )
      )}

      {scope !== 'local' && cloudComparison && (
        <section id="pb-comparison" tabIndex={-1} aria-labelledby="comparison-heading" data-testid="pb-comparison"
          className="space-y-2 border-t border-border pt-4">
          <h2 id="comparison-heading" className="text-sm font-semibold">Head-to-head · All-time personal bests</h2>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'self', name: 'You', best: cloudComparison.selfBest },
              { key: 'peer', name: '@' + cloudComparison.peerHandle, best: cloudComparison.peerBest },
            ].map(({ key, name, best }) => (
              <div key={key} className="min-w-0 space-y-1 break-words rounded-lg bg-bg p-3">
                <p className="text-sm font-medium">{name}</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-accent">
                  {best ? ppm(best).toFixed(1) : '—'} <span className="text-xs">PPM</span>
                </p>
                <p className="text-xs text-muted">{best ? scoreLabel(best) : 'No matching scores'}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {scope === 'local' && opponent && (
        <section id="pb-comparison" tabIndex={-1} aria-labelledby="comparison-heading" data-testid="pb-comparison"
          className="space-y-2 border-t border-border pt-4">
          <h2 id="comparison-heading" className="text-sm font-semibold">Head-to-head · All-time personal bests</h2>
          <div className="grid grid-cols-2 gap-2">
            {[self, opponent].map(player => {
              const best = comparison.find(row => row.handle === player.handle)?.best;
              return (
                <div key={player.handle} className="min-w-0 space-y-1 break-words rounded-lg bg-bg p-3">
                  <p className="text-sm font-medium">{who(player, self)}</p>
                  <p className="font-mono text-lg font-semibold tabular-nums text-accent">
                    {best ? ppm(best).toFixed(1) : '—'} <span className="text-xs">PPM</span>
                  </p>
                  <p className="text-xs text-muted">{best ? scoreLabel(best) : 'No matching scores'}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}

function ShareInvite({ self }: { self: Player }) {
  const [code, setCode] = useState('');
  const [copy, setCopy] = useState<'idle' | 'pending' | 'copied' | 'error'>('idle');
  async function share() {
    const snapshot = inviteCode(self, Date.now());
    setCode(snapshot);
    setCopy('pending');
    try {
      await navigator.clipboard.writeText(snapshot);
      setCopy('copied');
    } catch {
      setCopy('error');
    }
  }
  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-muted">
        Your invite includes your handle and up to 64 recent or best scores with dates, times and presets.
        Keystrokes stay private.
      </p>
      <button type="button" onClick={share} disabled={copy === 'pending'} className={button}>
        {copy === 'pending' ? 'Copying…' : 'Copy invite code'}
      </button>
      {copy === 'copied' && <p role="status" className="text-xs text-success">Invite code copied.</p>}
      {copy === 'error' && (
        <label className={label}>
          Copy the code manually. Clipboard access is unavailable.
          <textarea className={field} readOnly value={code} onFocus={e => e.target.select()} />
        </label>
      )}
    </div>
  );
}

function CloudSignInCard() {
  const cloud = useCloudSync();
  if (!cloud.isConfigured || cloud.user) return null;
  return (
    <section className={panel} aria-label="Cloud account">
      <h2 className="font-semibold">Cloud leaderboards &amp; sync</h2>
      <p className="text-xs leading-relaxed text-muted">
        Sign in to claim a unique <span className="font-mono text-text">@handle</span>, sync runs across devices,
        and compare with friends. Your keystroke replays always stay private.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={primaryButton}
          disabled={!cloud.online || cloud.authLoading}
          onClick={() => void cloud.signIn('google')}
        >
          Continue with Google
        </button>
        <button
          type="button"
          className={button}
          disabled={!cloud.online || cloud.authLoading}
          onClick={() => void cloud.signIn('github')}
        >
          Continue with GitHub
        </button>
      </div>
      {cloud.authError && <p role="alert" className="text-xs text-danger">{cloud.authError}</p>}
      <p className="text-xs text-muted">
        By signing in, you agree to our{' '}
        <a href="#/privacy" className="font-medium text-accent underline underline-offset-2">
          Privacy policy
        </a>.
      </p>
    </section>
  );
}
function CloudFriendsList({
  friends,
  selectedPeerId,
  onSelect,
  onRemove,
  onBlock,
}: {
  friends: CloudFriendship[];
  selectedPeerId?: string | null;
  onSelect?: (f: CloudFriendship) => void;
  onRemove?: (id: string) => void;
  onBlock?: (id: string) => void;
}) {
  return (
    <ul className="divide-y divide-border">
      {friends.map((f) => (
        <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <button
            type="button"
            aria-pressed={selectedPeerId === f.peerId}
            className="break-all py-1 text-left font-medium hover:underline aria-pressed:text-accent"
            onClick={() => onSelect?.(f)}
          >
            @{f.peerHandle ?? 'player'} · {selectedPeerId === f.peerId ? 'Comparing' : 'Compare'}
          </button>
          <div className="flex items-center gap-3">
            {onBlock && (
              <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => onBlock(f.id)}>
                Block
              </button>
            )}
            {onRemove && (
              <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => onRemove(f.id)}>
                Remove
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Friends({ community, self, opponent, onChange, onCompare }: {
  community: Community;
  self: Player;
  opponent?: Player;
  onChange: (value: Community) => void;
  onCompare: (handle: string) => void;
}) {
  const [handle, setHandle] = useState(community.handle);
  const [invite, setInvite] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [removing, setRemoving] = useState('');
  function commit(next: Community, message: string) {
    if (!saveCommunity(next)) {
      setError('Couldn’t save your changes. Free up browser storage and try again.');
      return false;
    }
    onChange(next);
    setError('');
    setStatus(message);
    setRemoving('');
    return true;
  }
  function saveHandle() {
    const next = normalizeHandle(handle);
    if (!validHandle(next)) return setError('Use 2–20 letters, digits or underscores.');
    if (community.friends.some(f => f.handle === next)) return setError('A friend already uses that handle.');
    if (commit({ ...community, handle: next }, 'Local handle saved.')) setHandle(next);
  }
  function add() {
    const result = addFriend(community, invite);
    if ('error' in result) return setError(result.error);
    if (commit(result.data, result.friend.updatedAt ? 'Snapshot imported.' : 'Friend added.')) {
      setInvite('');
      onCompare(result.friend.handle);
    }
  }
  return (
    <section data-testid="friends" className={panel} aria-label="Friends">
      <h2 className="font-semibold">Friends</h2>
      <p className="text-xs leading-relaxed text-muted">
        Add a handle to your local list. Exchange invite codes to compare scores. Paste a new code to refresh a friend’s results.
      </p>
      <form className={label} onSubmit={e => { e.preventDefault(); add(); }}>
        <label htmlFor="friend-invite">Friend’s handle or invite code</label>
        <div className="flex gap-2">
          <input id="friend-invite" className={field} autoComplete="off" spellCheck={false} maxLength={CODE_LIMIT}
            value={invite} placeholder="@handle or AR1.…" onChange={e => setInvite(e.target.value)} />
          <button className={primaryButton} type="submit">Add</button>
        </div>
      </form>
      {error ? <p role="alert" className="text-xs text-danger">{error}</p>
        : status && <p role="status" className="text-xs text-success">{status}</p>}
      {community.friends.length > 0 && (
        <ul className="divide-y divide-border">
          {community.friends.map(friend => (
            <li key={friend.handle} className="space-y-1 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <button type="button" className="break-all py-1.5 text-left text-sm font-medium hover:underline aria-pressed:text-accent"
                  aria-pressed={friend === opponent} aria-controls="pb-comparison" onClick={() => {
                    onCompare(friend.handle);
                    requestAnimationFrame(() => document.getElementById('pb-comparison')?.focus());
                  }}>
                  @{friend.handle} · {friend === opponent ? 'Comparing' : 'Compare'}
                </button>
                <button type="button" aria-label={`Remove @${friend.handle}`} className="py-1.5 text-xs text-muted hover:text-danger"
                  onClick={() => setRemoving(friend.handle)}>Remove</button>
              </div>
              <p className="text-xs text-muted">{friend.updatedAt
                ? `Shared ${new Date(friend.updatedAt).toLocaleDateString()}` : 'Awaiting invite code'}</p>
              {removing === friend.handle && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} onClick={() => commit({
                    ...community, friends: community.friends.filter(f => f !== friend),
                  }, 'Friend removed.')}>Confirm removal</button>
                  <button type="button" className={button} onClick={() => setRemoving('')}>Cancel</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className={`${label} border-t border-border pt-4`} onSubmit={e => { e.preventDefault(); saveHandle(); }}>
        <label htmlFor="local-handle">Your local handle</label>
        <div className="flex gap-2">
          <input id="local-handle" className={field} spellCheck={false} autoComplete="off" value={handle}
            maxLength={21} placeholder="Choose a handle" onChange={e => setHandle(e.target.value)} />
          <button type="submit" className={button}>Save</button>
        </div>
      </form>
      {community.handle && <ShareInvite key={self.handle} self={self} />}
    </section>
  );
}

function CloudAccountWithCompare({
  selectedPeerId,
  onSelectPeer,
}: {
  selectedPeerId: string | null;
  onSelectPeer: (peer: CloudFriendship) => void;
}) {
  const cloud = useCloudSync();
  const [handleInput, setHandleInput] = useState(cloud.profile?.handle ?? '');
  const [handleMsg, setHandleMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [friendHandle, setFriendHandle] = useState('');
  const [friendMsg, setFriendMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cloud.profile?.handle) setHandleInput(cloud.profile.handle);
  }, [cloud.profile?.handle]);

  if (!cloud.isConfigured) return null;

  if (!cloud.user) {
    return <CloudSignInCard />;
  }

  const incoming = cloud.friendships.filter((f) => f.status === 'pending' && f.direction === 'incoming');
  const outgoing = cloud.friendships.filter((f) => f.status === 'pending' && f.direction === 'outgoing');
  const accepted = cloud.friendships.filter((f) => f.status === 'accepted');

  async function saveCloudHandle() {
    setBusy(true);
    setHandleMsg(null);
    const res = await cloud.claimHandle(handleInput);
    setBusy(false);
    if (res.error) setHandleMsg({ kind: 'err', text: res.error });
    else setHandleMsg({ kind: 'ok', text: `Cloud handle saved as @${res.handle}.` });
  }

  async function submitFriendRequest() {
    setBusy(true);
    setFriendMsg(null);
    const res = await cloud.sendFriendRequest(friendHandle);
    setBusy(false);
    if (res.error) {
      setFriendMsg({ kind: 'err', text: res.error });
    } else {
      setFriendHandle('');
      setFriendMsg({ kind: 'ok', text: 'Friend request sent.' });
    }
  }

  return (
    <section className={panel} aria-label="Cloud profile and friends" data-testid="cloud-friends">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Cloud profile</h2>
        <div className="flex items-center gap-3">
          <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => void cloud.syncNow()} disabled={!cloud.online || cloud.syncStatus === 'syncing'}>
            {cloud.syncStatus === 'syncing' ? 'Syncing…' : 'Sync now'}
          </button>
          <button type="button" className="text-xs text-muted hover:text-text" onClick={() => void cloud.signOut()}>
            Sign out
          </button>
        </div>
      </div>

      <form className={label} onSubmit={e => { e.preventDefault(); void saveCloudHandle(); }}>
        <label htmlFor="cloud-handle">Your cloud handle</label>
        <div className="flex gap-2">
          <input id="cloud-handle" className={field} spellCheck={false} autoComplete="off" maxLength={21}
            placeholder="choose_a_handle" value={handleInput} onChange={e => setHandleInput(e.target.value)} />
          <button type="submit" className={button} disabled={busy || !cloud.online}>Save</button>
        </div>
      </form>
      {handleMsg && (
        <p role={handleMsg.kind === 'err' ? 'alert' : 'status'} className={`text-xs ${handleMsg.kind === 'err' ? 'text-danger' : 'text-success'}`}>
          {handleMsg.text}
        </p>
      )}

      <form className={`${label} border-t border-border pt-4`} onSubmit={e => { e.preventDefault(); void submitFriendRequest(); }}>
        <label htmlFor="cloud-friend-handle">Add cloud friend by @handle</label>
        <div className="flex gap-2">
          <input id="cloud-friend-handle" className={field} spellCheck={false} autoComplete="off" maxLength={21}
            placeholder="@handle" value={friendHandle} onChange={e => setFriendHandle(e.target.value)} />
          <button type="submit" className={primaryButton} disabled={busy || !cloud.online}>Send</button>
        </div>
      </form>
      {friendMsg && (
        <p role={friendMsg.kind === 'err' ? 'alert' : 'status'} className={`text-xs ${friendMsg.kind === 'err' ? 'text-danger' : 'text-success'}`}>
          {friendMsg.text}
        </p>
      )}

      {incoming.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Incoming requests</h3>
          <ul className="divide-y divide-border">
            {incoming.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="font-medium">@{f.peerHandle ?? 'player'}</span>
                <div className="flex gap-2">
                  <button type="button" className={primaryButton} onClick={() => void cloud.acceptFriendRequest(f.id)}>
                    Accept
                  </button>
                  <button type="button" className={button} onClick={() => void cloud.removeFriendship(f.id)}>
                    Decline
                  </button>
                  <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => void cloud.blockFriendship(f.id)}>
                    Block
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {outgoing.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Pending sent</h3>
          <ul className="divide-y divide-border">
            {outgoing.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>@{f.peerHandle ?? 'player'}</span>
                <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => void cloud.removeFriendship(f.id)}>
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {accepted.length > 0 && (
        <div className="space-y-1 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Cloud friends</h3>
          <p className="text-xs text-muted">Select a friend to compare all-time personal bests.</p>
          <CloudFriendsList
            friends={accepted}
            selectedPeerId={selectedPeerId}
            onSelect={onSelectPeer}
            onRemove={(id) => void cloud.removeFriendship(id)}
            onBlock={(id) => void cloud.blockFriendship(id)}
          />
        </div>
      )}
    </section>
  );
}

export function CommunityScreen() {
  const { state } = useArithmaStore();
  const cloud = useCloudSync();
  const monday = state.prefs.studio.weekStartsMonday;
  const [community, setCommunity] = useState(readCommunity);
  const [selected, setSelected] = useState('');
  const [now, setNow] = useState(Date.now);
  const [online, setOnline] = useState(navigator.onLine);

  const scores = useMemo(() => collectScores(state.runs, Object.values(state.pbs)), [state.runs, state.pbs]);
  const [period, setPeriod] = useState<Period>('All-time');
  const [filter, setFilter] = useState<BoardFilter>({
    mode: scores[0]?.mode ?? 'sprint', duration: 'all', preset: '',
  });
  const [scope, setScope] = useState<LeaderboardScope>(() => (cloud.user ? 'global' : 'local'));
  const prevSignedInRef = useRef(Boolean(cloud.user));

  const [cloudRows, setCloudRows] = useState<LeaderboardRow[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudRefreshNonce, setCloudRefreshNonce] = useState(0);

  const [cloudActivity, setCloudActivity] = useState<FriendActivityRow[]>([]);
  const [selectedPeer, setSelectedPeer] = useState<CloudFriendship | null>(null);
  const [peerScores, setPeerScores] = useState<Score[] | null>(null);

  useEffect(() => {
    const isSignedIn = Boolean(cloud.user);
    if (isSignedIn && !prevSignedInRef.current) {
      setScope('global');
    } else if (!isSignedIn && prevSignedInRef.current) {
      setScope('local');
      setSelectedPeer(null);
      setPeerScores(null);
      setCloudActivity([]);
    }
    prevSignedInRef.current = isSignedIn;
  }, [cloud.user]);

  useEffect(() => {
    function reset() {
      setCommunity(EMPTY_COMMUNITY);
      setSelected('');
    }
    function connection() { setOnline(navigator.onLine); }
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    window.addEventListener(RESET_COMMUNITY, reset);
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener(RESET_COMMUNITY, reset);
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
    };
  }, []);

  const {
    refreshFriendships,
    fetchLeaderboard,
    fetchFriendActivity,
    fetchPeerBestScores,
  } = cloud;
  const cloudUserId = cloud.user?.id ?? null;

  useEffect(() => {
    if (!cloudUserId) return;
    void refreshFriendships();
    const handleFocus = () => {
      void refreshFriendships();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshFriendships();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [cloudUserId, refreshFriendships]);

  useEffect(() => {
    if (scope === 'local' || !cloud.isConfigured) return;
    if (scope === 'friends' && !cloudUserId) {
      setCloudRows([]);
      return;
    }
    let active = true;
    setCloudLoading(true);
    setCloudError(null);
    void fetchLeaderboard({
      mode: filter.mode,
      duration: filter.duration,
      preset: filter.preset,
      period,
      weekStartsMonday: monday,
      scope: scope === 'friends' ? 'friends' : 'global',
    }).then((res) => {
      if (!active) return;
      setCloudRows(res.rows);
      setCloudError(res.error);
      setCloudLoading(false);
    });
    return () => { active = false; };
  }, [scope, filter, period, monday, cloud.isConfigured, cloudUserId, online, fetchLeaderboard, cloudRefreshNonce]);

  useEffect(() => {
    if (!cloudUserId || !online) {
      setCloudActivity([]);
      return;
    }
    let active = true;
    void fetchFriendActivity(20).then((res) => {
      if (active && !res.error) setCloudActivity(res.rows);
    });
    return () => { active = false; };
  }, [cloudUserId, online, fetchFriendActivity, cloud.friendships, cloud.lastSyncedAt]);

  useEffect(() => {
    if (!selectedPeer || !cloudUserId || !online) {
      setPeerScores(null);
      return;
    }
    let active = true;
    void fetchPeerBestScores(selectedPeer.peerId).then((res) => {
      if (active) setPeerScores(res.error ? [] : res.scores);
    });
    return () => { active = false; };
  }, [selectedPeer, cloudUserId, online, fetchPeerBestScores]);

  const { handle, friends } = community ?? EMPTY_COMMUNITY;
  const self = { handle: cloud.profile?.handle ?? handle, scores };
  const players = [self, ...friends];
  const opponent = friends.find(f => f.handle === selected) ?? friends[0];
  const localActivity = players
    .flatMap(player => player.scores.filter(score => score.at <= now).map(score => ({ player, score })))
    .sort((a, b) => b.score.at - a.score.at)
    .slice(0, 10);

  let statusBadge = `Local profile · Signed out${!online ? ' · Offline' : ''}`;
  if (cloud.user) {
    const handlePrefix = cloud.profile?.handle ? '@' + cloud.profile.handle + ' · ' : '';
    if (!online || cloud.syncStatus === 'offline-queued' || cloud.syncStatus === 'offline-local') {
      statusBadge = cloud.queuedCount > 0
        ? `${handlePrefix}Offline · ${cloud.queuedCount} queued`
        : `${handlePrefix}Offline`;
    } else if (cloud.syncStatus === 'syncing') {
      statusBadge = `${handlePrefix}Syncing…`;
    } else if (cloud.syncStatus === 'error') {
      statusBadge = cloud.queuedCount > 0
        ? `${handlePrefix}Sync error · ${cloud.queuedCount} queued`
        : `${handlePrefix}Sync error`;
    } else if (cloud.profile?.handle) {
      statusBadge = `@${cloud.profile.handle} · Synced`;
    } else {
      statusBadge = 'Signed in · Set a handle';
    }
  }

  return (
    <div className="stage-px w-full space-y-6 pb-16 pt-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Leaderboards</h1>
        <span role="status" className="font-mono text-xs text-muted">
          {statusBadge}
        </span>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr] 2xl:grid-cols-[1.5fr_1fr_1fr]">
        <Scoreboard
          players={players}
          opponent={opponent}
          now={now}
          scope={scope}
          onScopeChange={setScope}
          showGlobalToggle={cloud.isConfigured}
          signedIn={Boolean(cloud.user)}
          cloudRows={cloudRows}
          cloudLoading={cloudLoading}
          cloudError={cloudError}
          onRefreshCloud={() => setCloudRefreshNonce(n => n + 1)}
          filter={filter}
          onFilterChange={setFilter}
          period={period}
          onPeriodChange={setPeriod}
          selfUserId={cloud.user?.id ?? null}
          peerBestScores={peerScores}
          peerHandle={selectedPeer?.peerHandle ?? null}
        />
        <div className="min-w-0 space-y-4">
          <CloudAccountWithCompare
            selectedPeerId={selectedPeer?.peerId ?? null}
            onSelectPeer={(peer) => {
              setSelectedPeer(peer);
              if (scope === 'local') setScope('friends');
              requestAnimationFrame(() => document.getElementById('pb-comparison')?.focus());
            }}
          />
          {!community && (
            <p role="alert" className="text-sm text-danger">
              Couldn’t read your friends list. Saving a new profile will replace it.
            </p>
          )}
          <Friends key={state.meta.createdAt} self={self} community={community ?? EMPTY_COMMUNITY} opponent={opponent}
            onChange={value => { setNow(Date.now()); setCommunity(value); }} onCompare={setSelected} />
        </div>
        <section className={`${panel} lg:col-span-2 2xl:col-span-1`} aria-label="Activity feed" data-testid="activity-feed">
          <h2 className="font-semibold">Activity feed</h2>
          {cloud.user && cloudActivity.length > 0 ? (
            <ul className="divide-y divide-border">
              {cloudActivity.map((item, i) => {
                const s = rowToScore(item);
                const isSelf = item.userId === cloud.user?.id;
                return (
                  <li key={`${item.userId}-${item.startedAt}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm">
                    <div className="min-w-0 break-words">
                      <span className="font-semibold">{isSelf ? 'You' : '@' + item.handle}</span> · {PROTOCOLS[item.mode]} · {item.solvedCount} solved
                      <div className="mt-1 text-xs text-muted">{scoreLabel(s)}</div>
                    </div>
                    <time dateTime={item.startedAt} className="font-mono text-xs text-muted">
                      {new Date(item.startedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    </time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              {!localActivity.length && <p className="text-sm text-muted">Completed runs and shared scores will appear here.</p>}
              <ul className="divide-y divide-border">
                {localActivity.map(({ player, score }, i) => (
                  <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm">
                    <div className="min-w-0 break-words">
                      <span className="font-semibold">{who(player, self)}</span> · {PROTOCOLS[score.mode]} · {score.solved} solved
                      <div className="mt-1 text-xs text-muted">{scoreLabel(score)}</div>
                    </div>
                    <time dateTime={new Date(score.at).toISOString()} className="font-mono text-xs text-muted">
                      {new Date(score.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    </time>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
