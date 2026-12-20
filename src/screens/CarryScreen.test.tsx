import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CARRY_SETUP,
  createInitialCarryMasteryMap,
  generateCarryProblem,
} from '../engine/carry';
import { createRng } from '../engine/rng';
import { ArithmaStoreProvider } from '../state/store';
import { CarryScreen } from './CarryScreen';

function renderCarryScreen() {
  return render(
    <ArithmaStoreProvider>
      <CarryScreen
        zen={false}
        onExitZen={() => {}}
        onRunActiveChange={() => {}}
      />
    </ArithmaStoreProvider>,
  );
}

describe('CarryScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/?seed=37#/carry');
  });

  it('auto-advances Split-Beat micro-inputs without Enter, supports H hints and R reveal, and records mastery deltas', async () => {
    const user = userEvent.setup();
    renderCarryScreen();

    const simRng = createRng(37);
    const expectedFirst = generateCarryProblem(
      DEFAULT_CARRY_SETUP.scope,
      createInitialCarryMasteryMap(),
      [],
      simRng,
      null,
    );

    await user.click(screen.getByRole('button', { name: /start carry drill/i }));

    expect(screen.getByTestId('carry-problem-display')).toHaveTextContent(
      expectedFirst.display,
    );
    expect(screen.getByTestId('carry-stage-badge')).toHaveTextContent(/split-beat/i);

    const input = screen.getByTestId('answer-input') as HTMLInputElement;

    // Reveal hint step 1 via H
    await user.keyboard('h');
    expect(screen.getByTestId('carry-hints-list')).toHaveTextContent(/1\./);

    // Type each Anchor+Bump beat sequentially without pressing Enter
    for (let i = 0; i < expectedFirst.anchorBeats.length; i++) {
      const beat = expectedFirst.anchorBeats[i]!;
      expect(screen.getByTestId('carry-active-beat')).toHaveTextContent(
        beat.promptEquation,
      );
      await user.type(input, String(beat.answer));
    }

    expect(screen.getByTestId('carry-solved-count')).toHaveTextContent('1');
    expect(screen.getByTestId('carry-post-solve-flash')).toBeInTheDocument();

    // Reveal problem 2 via R
    await user.keyboard('r');
    expect(screen.getByTestId('carry-reveal-card')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next problem/i }));

    // End session and verify Carry Summary
    await user.click(screen.getByRole('button', { name: /end session/i }));
    expect(
      screen.getByRole('heading', { name: /carry summary/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('carry-mastery-deltas')).toBeInTheDocument();
  });

  it('resets beat state safely when switching Strategy or Scaffolding Stage mid-problem and shows Ghost +1 badges', async () => {
    const user = userEvent.setup();
    renderCarryScreen();

    const simRng = createRng(37);
    const expectedFirst = generateCarryProblem(
      DEFAULT_CARRY_SETUP.scope,
      createInitialCarryMasteryMap(),
      [],
      simRng,
      null,
    );

    await user.click(screen.getByRole('button', { name: /start carry drill/i }));

    const input = screen.getByTestId('answer-input') as HTMLInputElement;
    // Complete Beat 1 so beatIndex = 1
    await user.type(input, String(expectedFirst.anchorBeats[0]!.answer));

    // Toggle to Look-Ahead mid-problem -> resets to Beat 1 of Look-Ahead cleanly
    await user.click(screen.getByRole('button', { name: /look-ahead/i }));
    expect(screen.getByTestId('carry-active-beat')).toHaveTextContent(
      expectedFirst.lookAheadBeats[0]!.promptEquation,
    );
    expect(input.value).toBe('');

    // Switch live stage to Ghost +1 -> shows +1 carry badge and accepts full answer directly
    await user.click(screen.getByRole('button', { name: /ghost \+1/i }));
    expect(screen.getByTestId('carry-ghost-badges')).toHaveTextContent('+1');
    await user.type(input, String(expectedFirst.answer));
    expect(screen.getByTestId('carry-solved-count')).toHaveTextContent('1');
  });

  it('does not hijack Enter or Space when interactive buttons are focused', async () => {
    const user = userEvent.setup();
    renderCarryScreen();

    // Focus Ladder drawer button on setup screen and press Enter -> opens drawer instead of starting drill
    const ladderBtn = screen.getByRole('button', { name: /^ladder/i });
    ladderBtn.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText(/select carry ladder rung/i)).toBeInTheDocument();
    expect(screen.queryByTestId('carry-problem-display')).not.toBeInTheDocument();

    // Start drill, focus Ghost +1 live pill, and press Space -> activates Ghost +1 instead of Reveal card
    await user.click(screen.getByRole('button', { name: /start carry drill/i }));
    const ghostBtn = screen.getByRole('button', { name: /ghost \+1/i });
    ghostBtn.focus();
    await user.keyboard(' ');
    expect(screen.queryByTestId('carry-reveal-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('carry-ghost-badges')).toBeInTheDocument();
  });
});
