import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import {
  DEFAULT_FACTORING_SETUP,
  createInitialFactoringMasteryMap,
  generateFactoringProblem,
} from '../engine/factoring';
import { createRng } from '../engine/rng';

describe('FactoringScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/?seed=42#/factoring');
  });

  it('rejects unfactored echoes, reveals step hints on H, auto-submits symbolic factored answer without Enter, reveals on R, and records mastery delta', async () => {
    const user = userEvent.setup();
    render(<App />);

    const simRng = createRng(42);
    const expectedFirst = generateFactoringProblem(
      DEFAULT_FACTORING_SETUP,
      createInitialFactoringMasteryMap(),
      [],
      simRng,
      null,
    );

    await user.click(screen.getByRole('button', { name: /start factoring/i }));

    expect(screen.getByTestId('factoring-problem-display')).toHaveTextContent(
      expectedFirst.promptDisplay,
    );

    const input = screen.getByTestId('answer-input') as HTMLInputElement;

    // Unfactored echo must NOT auto-submit
    await user.type(input, expectedFirst.promptDisplay);
    expect(screen.getByTestId('factoring-solved-count')).toHaveTextContent('0');
    await user.clear(input);

    // Reveal first progressive hint via H shortcut
    await user.keyboard('h');
    expect(screen.getByTestId('factoring-hints-list')).toHaveTextContent(/1\./);

    // Type canonical factored expression — auto-submits immediately without Enter
    await user.type(input, expectedFirst.canonicalFactored);
    expect(screen.getByTestId('factoring-solved-count')).toHaveTextContent('1');
    expect(screen.getByTestId('factoring-post-solve-flash')).toBeInTheDocument();

    // Reveal problem 2 via R shortcut
    await user.keyboard('r');
    expect(screen.getByTestId('factoring-reveal-card')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next problem/i }));

    // End session and verify summary + mastery deltas
    await user.click(screen.getByRole('button', { name: /end session/i }));
    expect(
      screen.getByRole('heading', { name: /factoring summary/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('factoring-mastery-deltas')).toBeInTheDocument();
  });

  it('renders Factoring Protocol timings, contest tier pills, identity drawer, and dual marquees', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /symbolic pattern recognition/i }),
    ).toBeInTheDocument();
    for (const timing of ['Untimed', '60s', '120s', '180s', '300s']) {
      expect(screen.getByRole('button', { name: timing })).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: 'Late' }));
    expect(screen.getByRole('button', { name: 'Late' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: /^identity/i }));
    await user.click(screen.getByRole('button', { name: /sophie germain/i }));
    expect(screen.getByRole('button', { name: /^identity/i })).toHaveTextContent(
      /sophie germain/i,
    );
    expect(screen.getByTestId('factoring-protocol-marquee')).toBeInTheDocument();
  });
});
