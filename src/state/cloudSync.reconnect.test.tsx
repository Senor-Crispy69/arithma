import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FooterBar } from '../components/FooterBar';
import { DEFAULT_SPRINT_CONFIG } from '../engine/sprint';
import type { SprintSummary } from '../engine/types';
import { CloudSyncProvider, LAST_SYNCED_USER_KEY, readSyncQueue } from './cloudSync';
import { createDefaultState, persistStateImmediate, STORAGE_KEYS } from './storage';
import { ArithmaStoreProvider, useArithmaStore } from './store';

const runsUpsertSpy = vi.fn<
  (rows: { id: string }[], opts?: unknown) => Promise<{ error: null }>
>(async () => ({ error: null }));

const mockSession = {
  user: { id: 'u1', email: 'alice@example.com' },
};

vi.mock('./supabase', () => {
  const from = (table: string) => {
    if (table === 'profiles') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: 'u1', handle: 'alice_math', xp: 0 },
              error: null,
            }),
          }),
          in: async () => ({ data: [], error: null }),
        }),
        update: () => ({
          eq: async () => ({ error: null }),
        }),
      };
    }
    if (table === 'user_sync_state') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
        upsert: async () => ({ error: null }),
      };
    }
    if (table === 'runs') {
      return {
        select: () => ({
          eq: () => ({
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        }),
        upsert: runsUpsertSpy,
      };
    }
    if (table === 'run_replays') {
      return {
        select: () => ({
          eq: async () => ({ data: [], error: null }),
        }),
        upsert: async () => ({ error: null }),
      };
    }
    if (table === 'friendships') {
      return {
        select: () => ({
          or: () => ({
            order: async () => ({ data: [], error: null }),
          }),
        }),
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  };

  return {
    isCloudConfigured: true,
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: mockSession }, error: null }),
        onAuthStateChange: () => ({
          data: { subscription: { unsubscribe: vi.fn() } },
        }),
      },
      from,
    },
    completeOAuthRedirect: async () => ({ error: null }),
    signInWithOAuthProvider: async () => ({ error: null }),
    signOutCloud: async () => ({ error: null }),
  };
});

function setNavigatorOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value,
  });
}

function FinishSprintButton() {
  const { recordSprintRun } = useArithmaStore();
  return (
    <button
      type="button"
      onClick={() => {
        const summary: SprintSummary = {
          solvedCount: 12,
          durationMs: 30_000,
          ppm: 24,
          avgTimeMs: 2500,
          fastestMs: 1200,
          perOpStats: {
            add: { solved: 6, totalMs: 15_000, avgMs: 2500 },
            sub: { solved: 6, totalMs: 15_000, avgMs: 2500 },
            mul: { solved: 0, totalMs: 0, avgMs: null },
            div: { solved: 0, totalMs: 0, avgMs: null },
          },
          slowestOp: 'add',
        };
        recordSprintRun(
          { ...DEFAULT_SPRINT_CONFIG, durationSeconds: 30 },
          summary,
          new Date(Date.now() - 30_000).toISOString(),
          {},
        );
      }}
    >
      Finish run
    </button>
  );
}

describe('cloudSync reconnect flush', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    runsUpsertSpy.mockClear();
    setNavigatorOnline(true);
  });

  it('queues a run finished offline and uploads it exactly once on reconnect without reload', async () => {
    const user = userEvent.setup();
    render(
      <ArithmaStoreProvider>
        <CloudSyncProvider>
          <FinishSprintButton />
          <FooterBar
            onTheme={vi.fn()}
            onSound={vi.fn()}
            onCommands={vi.fn()}
            onHelp={vi.fn()}
          >
            <span>Motion</span>
          </FooterBar>
        </CloudSyncProvider>
      </ArithmaStoreProvider>,
    );

    expect(await screen.findByText('Synced · @alice_math')).toBeVisible();
    expect(runsUpsertSpy).toHaveBeenCalledTimes(0);

    // Go offline and finish a sprint run
    act(() => {
      setNavigatorOnline(false);
      window.dispatchEvent(new Event('offline'));
    });

    await user.click(screen.getByRole('button', { name: 'Finish run' }));

    expect(await screen.findByText('Offline · 1 queued')).toBeVisible();
    expect(readSyncQueue().runs).toHaveLength(1);
    const queuedRunId = readSyncQueue().runs[0]!.id;
    expect(runsUpsertSpy).toHaveBeenCalledTimes(0);

    // Reconnect without reloading or remounting
    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(runsUpsertSpy).toHaveBeenCalledTimes(1);
    });
    const uploadedRows = runsUpsertSpy.mock.calls[0]?.[0];
    expect(uploadedRows?.map((r) => r.id)).toEqual([queuedRunId]);
    expect(await screen.findByText('Synced · @alice_math')).toBeVisible();
    expect(readSyncQueue().runs).toHaveLength(0);

    // Subsequent focus / online events must not re-upload the flushed run
    act(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(runsUpsertSpy).toHaveBeenCalledTimes(1);
  });

  it('does not copy or upload a previous account’s local runs when switching accounts', async () => {
    const prevState = createDefaultState();
    prevState.runs = [
      {
        id: 'other-user-run-1',
        mode: 'sprint',
        startedAt: '2026-12-30T16:00:00.000Z',
        durationMs: 30_000,
        configLabel: '30s • + − × ÷ • Standard',
        solvedCount: 15,
        avgMs: 2000,
        isPB: true,
        xp: 50,
      },
    ];
    persistStateImmediate(prevState);
    localStorage.setItem(LAST_SYNCED_USER_KEY, 'other-user');

    render(
      <ArithmaStoreProvider>
        <CloudSyncProvider>
          <FooterBar
            onTheme={vi.fn()}
            onSound={vi.fn()}
            onCommands={vi.fn()}
            onHelp={vi.fn()}
          >
            <span>Motion</span>
          </FooterBar>
        </CloudSyncProvider>
      </ArithmaStoreProvider>,
    );

    expect(await screen.findByText('Synced · @alice_math')).toBeVisible();
    expect(runsUpsertSpy).toHaveBeenCalledTimes(0);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.runs) ?? '[]')).toEqual([]);
    expect(localStorage.getItem(LAST_SYNCED_USER_KEY)).toBe('u1');
  });
});
