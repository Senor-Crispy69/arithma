import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_STUDIO } from '../engine/settings';
import type { SessionRecord } from '../engine/types';
import { RunChart } from './RunChart';

const sprint: SessionRecord = {
  id: 'sprint', mode: 'sprint', startedAt: '2026-04-13T12:00:00Z', durationMs: 30_000,
  avgMs: 2000, solvedCount: 2, isPB: false, configLabel: '30s',
  replay: [
    { type: 'problem', problemId: 1, dtMs: 0, display: '1 + 2' },
    { type: 'key', problemId: 1, dtMs: 1000, key: '3' },
    { type: 'solve', problemId: 1, dtMs: 1000, latencyMs: 1000 },
    { type: 'problem', problemId: 2, dtMs: 1000, display: '3 + 4' },
    { type: 'key', problemId: 2, dtMs: 1100, key: '6', mistake: true },
    { type: 'key', problemId: 2, dtMs: 2000, key: 'Backspace' },
    { type: 'key', problemId: 2, dtMs: 4000, key: '7' },
    { type: 'solve', problemId: 2, dtMs: 4000, latencyMs: 3000 },
  ],
};

describe('Run analysis', () => {
  it('toggles graph layers, selects individual problems and distinguishes totals from live point values', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<RunChart runs={[sprint, { ...sprint, id: 'old', replay: undefined }]} runId=""
      studio={{ ...DEFAULT_STUDIO, graphRaw: false }} onSelect={onSelect} />);
    const overlays = within(screen.getByRole('group', { name: 'Graph overlays' }));
    expect(overlays.getByRole('button', { name: /Accuracy/ })).toHaveTextContent('67%');
    expect(overlays.getByRole('button', { name: /Consistency/ })).toHaveTextContent('50%');
    expect(overlays.getByRole('button', { name: /Net PPM/ })).toHaveTextContent('2.7');
    const graph = screen.getByTestId('run-graph');
    expect(graph).not.toHaveAccessibleName(/Raw PPM/);
    await user.click(overlays.getByRole('button', { name: /Raw PPM/ }));
    expect(graph).toHaveAccessibleName(/Raw PPM/);
    expect(screen.getByText('Mistake')).toBeVisible();
    fireEvent.change(screen.getByRole('slider', { name: 'Inspect problem' }), { target: { value: '1' } });
    expect(screen.getByText('1 + 2')).toBeVisible();
    expect(screen.queryByText('Mistake')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox'), 'old');
    expect(onSelect).toHaveBeenCalledWith('old');
  });

  it('keeps legacy runs available without inventing per-problem values', () => {
    render(<RunChart runs={[{ ...sprint, replay: undefined }]} runId="" studio={DEFAULT_STUDIO} onSelect={vi.fn()} />);
    expect(screen.queryByTestId('run-graph')).not.toBeInTheDocument();
    expect(screen.getByText(/No recorded attempts/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Accuracy/ })).toHaveTextContent('—');
  });
});
