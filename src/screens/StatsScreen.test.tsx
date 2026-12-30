import type { User } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toLocalDateKey } from '../engine/scoring';
import { CloudSyncContext, DEFAULT_CLOUD_SYNC } from '../state/cloudSync';
import { STORAGE_KEYS, createDefaultState, persistStateImmediate } from '../state/storage';
import { ArithmaStoreProvider } from '../state/store';
import { App } from '../App';
import { StatsScreen } from './StatsScreen';

describe('StatsScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/stats';
  });

  it('renders seeded KPIs, Standard PB spotlights, 52-week heatmap, and recent runs, and enforces two-step reset', async () => {
    const user = userEvent.setup();
    const seeded = createDefaultState();
    const todayKey = toLocalDateKey(new Date());
    seeded.runs = [
      {
        id: 'sprint-seed-1',
        mode: 'sprint',
        startedAt: new Date().toISOString(),
        durationMs: 30_000,
        configLabel: '30s • + − × ÷ • Standard',
        fingerprint: 'dur:30|ops:add,div,mul,sub|add:2-100x2-100|mul:2-12x2-100',
        solvedCount: 22,
        avgMs: 1363,
        slowestOp: 'mul',
        isPB: true,
      },
    ];
    seeded.pbs['dur:30|ops:add,div,mul,sub|add:2-100x2-100|mul:2-12x2-100'] = {
      fingerprint: 'dur:30|ops:add,div,mul,sub|add:2-100x2-100|mul:2-12x2-100',
      configLabel: '30s • + − × ÷ • Standard',
      durationSeconds: 30,
      solvedCount: 22,
      ppm: 44,
      avgTimeMs: 1363,
      achievedAt: new Date().toISOString(),
    };
    seeded.activity[todayKey] = { problems: 22, sessions: 1 };
    seeded.opStats.add = { solved: 10, totalMs: 10000 };
    seeded.opStats.mul = { solved: 12, totalMs: 20000 };
    persistStateImmediate(seeded);

    render(<App />);

    expect(screen.getByTestId('kpi-current-streak')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-total-solved')).toHaveTextContent('22');
    expect(screen.getByTestId('pb-spotlight-30')).toHaveTextContent('22');
    expect(screen.getByTestId('calendar-heatmap')).toBeInTheDocument();
    expect(screen.getByTestId('recent-runs-table')).toHaveTextContent('30s • + − × ÷ • Standard');

    // First click on Reset Data only arms confirmation (does not wipe data yet)
    await user.click(screen.getByRole('button', { name: /reset data/i }));
    expect(screen.getByTestId('kpi-total-solved')).toHaveTextContent('22');

    // Second click confirms and clears history
    await user.click(
      screen.getByRole('button', { name: /permanently clear local history/i }),
    );
    expect(screen.getByTestId('kpi-total-solved')).toHaveTextContent('0');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.runs) ?? '[]')).toEqual([]);
  });

  it('uses xl symmetric TopBar grid for 7 tabs and wraps Session Archive filter pills cleanly', () => {
    render(<App />);
    const headerGrid = screen.getByRole('banner').firstElementChild;
    expect(headerGrid?.className).toContain('xl:grid-cols-[1fr_auto_1fr]');
    expect(headerGrid?.className).not.toContain('md:grid-cols-[1fr_auto_1fr]');

    const filterGroup = screen.getByRole('group', { name: /filter runs/i });
    expect(filterGroup.className).toContain('flex-wrap');
  });

  it('shows the signed-in @handle instead of Local profile', () => {
    const cloud = {
      ...DEFAULT_CLOUD_SYNC,
      isConfigured: true,
      user: { id: 'u1', email: 'alice@example.com' } as User,
      profile: { id: 'u1', handle: 'alice_math', xp: 42 },
      syncStatus: 'synced' as const,
    };

    render(
      <ArithmaStoreProvider>
        <CloudSyncContext.Provider value={cloud}>
          <StatsScreen
            onDrill={vi.fn()}
            onGoSprint={vi.fn()}
            onLaunchPractice={vi.fn()}
          />
        </CloudSyncContext.Provider>
      </ArithmaStoreProvider>,
    );

    expect(screen.getByText(/@alice_math/)).toBeVisible();
    expect(screen.queryByText(/Local profile/i)).not.toBeInTheDocument();
  });
});
