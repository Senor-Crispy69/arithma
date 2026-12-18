import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { evaluateDisplayExpression } from '../engine/tricks';
import { App } from '../App';

describe('PracticeScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/?seed=77#/practice');
  });

  it('hides trick name until solved, reveals hints on H, auto-submits answer, reveals on R, and records mastery delta', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /start practice/i }));

    expect(screen.getByTestId('trick-hidden-badge')).toHaveTextContent(/trick hidden until solved/i);

    // Reveal first hint step with H
    await user.keyboard('h');
    expect(screen.getByTestId('practice-hints-list')).toHaveTextContent(/1\./);
    expect(screen.getByTestId('trick-hidden-badge')).toBeInTheDocument();

    // Solve Problem 1 via exact digits without Enter
    const expr1 = screen.getByTestId('practice-problem-display').textContent ?? '';
    const ans1 = evaluateDisplayExpression(expr1);
    const input = screen.getByTestId('answer-input') as HTMLInputElement;
    await user.type(input, String(ans1));

    expect(document.activeElement).toBe(input);
    expect(screen.getByTestId('post-solve-flash')).toBeInTheDocument();

    // Reveal Problem 2 with R
    await user.keyboard('r');
    expect(screen.getByTestId('practice-reveal-card')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next problem/i }));

    // Solve Problem 3 cleanly (no hints)
    const expr3 = screen.getByTestId('practice-problem-display').textContent ?? '';
    const ans3 = evaluateDisplayExpression(expr3);
    await user.type(screen.getByTestId('answer-input'), String(ans3));

    // End untimed session
    await user.click(screen.getByRole('button', { name: /end session/i }));
    expect(screen.getByText(/practice summary/i)).toBeInTheDocument();
    expect(screen.getByTestId('mastery-deltas-list')).toBeInTheDocument();
  });
});
