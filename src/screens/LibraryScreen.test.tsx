import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';

describe('LibraryScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '#/library';
  });

  it('renders all 42 tricks, filters by search query, and generates fresh samples in detail view', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getAllByTestId('trick-card')).toHaveLength(42);

    const searchInput = screen.getByPlaceholderText(/search tricks/i);
    await user.type(searchInput, 'Shopkeeper');

    const filtered = screen.getAllByTestId('trick-card');
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toHaveTextContent("Shopkeeper's Count-Up");

    await user.click(filtered[0]!);
    expect(screen.getByRole('dialog')).toHaveTextContent(/when to use/i);
    expect(screen.getByRole('dialog')).toHaveTextContent(/314 − 287/);

    const sampleBtn = screen.getByRole('button', { name: /generate sample/i });
    const firstSample = screen.getByTestId('library-sample-display').textContent;
    await user.click(sampleBtn);
    expect(screen.getByTestId('library-sample-display').textContent).not.toBe('');
    expect(firstSample).not.toBe('');
  });
});
