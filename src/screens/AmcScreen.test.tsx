import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import {
  DEFAULT_AMC_SETUP,
  createInitialAmcMasteryMap,
  generateAmcProblem,
} from '../engine/amc';
import { createRng } from '../engine/rng';

describe('AmcScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/?seed=55#/amc');
  });

  it('hides archetype until solved, reveals strategy hints on H, auto-submits integer answer without Enter, reveals full derivation on R, and records mastery delta', async () => {
    const user = userEvent.setup();
    render(<App />);

    const simRng = createRng(55);
    const expectedFirst = generateAmcProblem(
      DEFAULT_AMC_SETUP,
      createInitialAmcMasteryMap(),
      [],
      simRng,
      null,
    );

    await user.click(screen.getByRole('button', { name: /start amc set/i }));

    expect(screen.getByTestId('amc-hidden-badge')).toHaveTextContent(
      /archetype hidden until solved/i,
    );
    expect(screen.getByTestId('amc-problem-statement')).toHaveTextContent(
      expectedFirst.statement.slice(0, 25),
    );

    // Reveal first strategy hint via H
    await user.keyboard('h');
    expect(screen.getByTestId('amc-hints-list')).toHaveTextContent(/1\./);

    // Auto-submit integer answer without pressing Enter
    const input = screen.getByTestId('answer-input') as HTMLInputElement;
    await user.type(input, String(expectedFirst.answer));
    expect(screen.getByTestId('amc-solved-count')).toHaveTextContent('1');
    expect(screen.getByTestId('amc-post-solve-flash')).toBeInTheDocument();

    // Reveal problem 2 full solution via R
    await user.keyboard('r');
    expect(screen.getByTestId('amc-reveal-card')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next problem/i }));

    // End set and verify AMC summary + mastery deltas
    await user.click(screen.getByRole('button', { name: /end set/i }));
    expect(
      screen.getByRole('heading', { name: /amc 10\/12 summary/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('amc-mastery-deltas')).toBeInTheDocument();
  });

  it('renders AMC 10/12 Protocol timings, contest question bands, archetype drawer, and dual marquees', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /contest-grade word problems/i }),
    ).toBeInTheDocument();
    for (const timing of ['Untimed', '2m', '5m', '10m']) {
      expect(screen.getByRole('button', { name: timing })).toBeInTheDocument();
    }
    for (const band of ['Mixed', 'Q1–10', 'Q11–18', 'Q19–25']) {
      expect(screen.getByRole('button', { name: band })).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: 'Q19–25' }));
    expect(screen.getByRole('button', { name: 'Q19–25' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: /^archetype/i }));
    await user.click(screen.getByRole('button', { name: /counting & probability/i }));
    expect(screen.getByRole('button', { name: /^archetype/i })).toHaveTextContent(
      /counting & probability/i,
    );
    expect(screen.getByTestId('amc-protocol-marquee')).toBeInTheDocument();
  });
});
