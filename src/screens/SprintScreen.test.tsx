import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';

describe('SprintScreen flow', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/sprint';
  });

  it('disables Start when all operations are deselected and shows inline error', async () => {
    const user = userEvent.setup();
    render(<App />);

    for (const label of ['Addition', 'Subtraction', 'Multiplication', 'Division']) {
      await user.click(screen.getByRole('button', { name: new RegExp(label, 'i') }));
    }

    expect(screen.getByRole('alert')).toHaveTextContent(/enable at least one/i);
    expect(screen.getByRole('button', { name: /start sprint/i })).toBeDisabled();
  });

  it('auto-submits exact answers without Enter and preserves input focus across solves', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?seed=42#/sprint');
    render(<App />);

    await user.click(screen.getByRole('button', { name: /start sprint/i }));
    const input = screen.getByTestId('answer-input') as HTMLInputElement;
    expect(document.activeElement).toBe(input);

    for (let step = 0; step < 3; step++) {
      const expr = screen.getByTestId('problem-display').textContent ?? '';
      const match = expr.match(/^(\d+)\s*([+−×÷])\s*(\d+)$/);
      expect(match).not.toBeNull();
      const left = Number(match![1]);
      const op = match![2];
      const right = Number(match![3]);
      const answer =
        op === '+' ? left + right : op === '−' ? left - right : op === '×' ? left * right : left / right;

      await user.type(input, String(answer));
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe('');
    }

    expect(screen.getByTestId('sprint-solved-count')).toHaveTextContent('3');
  });

  it('renders Sprint Protocol toolbar durations (30s-300s), ranges drawer, dual marquee, and motion mode pill', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole('heading', { name: /zero-latency arithmetic/i })).toBeInTheDocument();
    for (const dur of ['30s', '60s', '120s', '180s', '300s']) {
      expect(screen.getByRole('button', { name: dur })).toBeInTheDocument();
    }

    await user.click(screen.getByRole('button', { name: '180s' }));
    expect(screen.getByRole('button', { name: '180s' })).toHaveAttribute('aria-pressed', 'true');

    const rangesBtn = screen.getByRole('button', { name: /ranges/i });
    expect(rangesBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(rangesBtn);
    expect(rangesBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'gentle' })).toBeInTheDocument();

    expect(screen.getByTestId('sprint-protocol-marquee')).toBeInTheDocument();
    expect(screen.getByTestId('motion-mode-pill')).toBeInTheDocument();
  });
});
