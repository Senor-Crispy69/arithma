import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultPrefs } from '../state/storage';
import { useStudio } from '../hooks/useStudio';
import { SettingsSheet } from './SettingsSheet';

function TestStudio() {
  const [prefs, setPrefs] = useState(createDefaultPrefs);
  useStudio(prefs);
  return (
    <SettingsSheet open prefs={prefs} soundUnavailable={false}
      onUpdatePrefs={patch => setPrefs({ ...prefs, ...patch })}
      onClose={vi.fn()} onResetAll={vi.fn()} />
  );
}

describe('Studio settings', () => {
  it('keeps over 100 distinct controls accessible from the category picker', () => {
    render(<TestStudio />);
    const entries = new Set<string>();
    const categories = screen.getByRole('navigation', { name: 'Settings categories' });
    for (const button of within(categories).getAllByRole('button')) {
      if (button.textContent?.includes('Themes')) continue;
      fireEvent.click(button);
      for (const label of screen.getByRole('region').querySelectorAll('.setting-row')) {
        const name = label.querySelector('span')?.firstChild?.textContent;
        if (name && label.querySelector('input,select')) entries.add(name);
      }
    }
    expect(entries.size).toBeGreaterThanOrEqual(100);
  });

  it('searches across categories and handles contradictory rules', () => {
    render(<TestStudio />);
    const death = screen.getByRole('switch', { name: 'Sudden death' });
    fireEvent.click(death);
    expect(death).toBeChecked();
    fireEvent.click(screen.getByRole('switch', { name: 'Auto-restart on mistake' }));
    expect(death).not.toBeChecked();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'timer style' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Timer style' }), { target: { value: 'mini' } });
    expect(document.documentElement.dataset.timer).toBe('mini');
  });

  it('previews without committing, saves favorites, and guards inaccessible colors', () => {
    render(<TestStudio />);
    fireEvent.click(screen.getByRole('button', { name: 'Themes' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'iris sky' } });
    const preview = screen.getByTestId('theme-iris-sky');
    const saved = document.documentElement.dataset.theme;
    fireEvent.mouseEnter(preview);
    expect(document.documentElement.dataset.theme).toBe('iris-sky');
    fireEvent.mouseLeave(preview);
    expect(document.documentElement.dataset.theme).toBe(saved);
    fireEvent.click(screen.getByRole('button', { name: 'Favorite Iris Sky' }));
    fireEvent.click(screen.getByRole('button', { name: 'Favorites' }));
    fireEvent.click(screen.getByTestId('theme-iris-sky'));
    expect(document.documentElement.dataset.theme).toBe('iris-sky');
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
    const color = screen.getByLabelText('--text');
    fireEvent.change(color, { target: { value: '#251f36' } });
    expect(screen.getByRole('button', { name: 'Save and apply' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('contrast');
  });
});
