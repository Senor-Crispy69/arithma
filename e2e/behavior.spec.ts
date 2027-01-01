import { expect, test, type Page } from '@playwright/test';

// Seed 42 starts a standard sprint with 6 × 86 = 516. The leading zero
// used below is an invalid prefix for every possible standard answer.
async function startSprint(page: Page) {
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: /start sprint/i }).click();
  await expect(page.getByTestId('problem-display')).toHaveText('6 × 86');
}

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost:)/, route => route.abort());
  await page.clock.install();
  await page.goto('/?seed=42#/sprint');
  await page.getByRole('button', { name: '30s', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Behavior', exact: true }).click();
});

test('sudden death ends on a wrong digit and excludes a partial score from personal bests', async ({ page }) => {
  await page.getByRole('switch', { name: 'Sudden death' }).check();
  await startSprint(page);
  await page.keyboard.type('516');
  await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');
  await page.keyboard.type('0');

  const summary = page.getByRole('region', { name: 'Sprint Summary' });
  await expect(summary).toContainText('Sudden death');
  await expect(summary).toContainText('75% accuracy');
  await expect(summary.getByTestId('new-pb-badge')).toHaveCount(0);
  await summary.getByTestId('replay-button').click();
  await expect(page.getByRole('button', { name: /Mistake/ })).toBeVisible();
});

test('blind mode hides live score, accuracy, pace and error flash but reports the corrected solve', async ({ page }) => {
  await page.getByRole('switch', { name: 'Blind mode' }).check();
  await startSprint(page);
  const active = page.getByRole('region', { name: 'Active Sprint' });
  await page.keyboard.type('0');
  await expect(active).not.toHaveAttribute('data-error');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('516');
  await expect(page.getByTestId('problem-display')).not.toHaveText('6 × 86');
  await expect(page.getByTestId('sprint-solved-count')).toBeHidden();
  await expect(active.getByText(/accuracy|PPM/i)).toHaveCount(0);
  await expect(page.getByTestId('sprint-timer')).toBeVisible();

  await page.clock.fastForward(31_000);
  const summary = page.getByRole('region', { name: 'Sprint Summary' });
  await expect(summary.getByRole('heading', { level: 1 })).toHaveText(/1 problems? solved/i);
  await expect(summary).toContainText('75% accuracy');
});

test('mistake and slowdown restarts clear the buffer, score and clock without logging abandoned runs', async ({ page }) => {
  const suddenDeath = page.getByRole('switch', { name: 'Sudden death' });
  await suddenDeath.check();
  await page.getByRole('switch', { name: 'Auto-restart on mistake' }).check();
  await expect(suddenDeath).not.toBeChecked();
  await page.getByRole('switch', { name: 'Auto-restart on slowdown' }).check();
  await startSprint(page);

  for (const trigger of ['mistake', 'slowdown']) {
    await page.keyboard.type('516');
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');
    await page.clock.fastForward(2500);
    if (trigger === 'mistake') await page.keyboard.type('0');
    else await page.clock.fastForward(6500);
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('0');
    await expect(page.getByTestId('answer-input')).toHaveValue('');
    await expect(page.getByTestId('sprint-timer')).toHaveText('0:30');
    await expect(page.getByTestId('problem-display')).toHaveText('6 × 86');
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await expect(page.getByText('No completed runs recorded yet.')).toBeVisible();
});

test('confidence mode blocks keyboard corrections while preserving automatic submission', async ({ page }) => {
  await page.getByRole('switch', { name: 'Confidence mode' }).check();
  await startSprint(page);
  await page.keyboard.type('51');
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('answer-input')).toHaveValue('51');
  await page.keyboard.type('6');
  await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');
  await expect(page.getByTestId('answer-input')).toHaveValue('');
});

test.describe('touch input', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

  test('confidence mode also blocks keypad backspace and clear', async ({ page }) => {
    await page.getByRole('switch', { name: 'Confidence mode' }).check();
    await startSprint(page);
    const tap = (name: string) => page.getByTestId('numeric-keypad').getByRole('button', { name, exact: true }).tap();
    await tap('5');
    await tap('Backspace');
    await tap('Clear');
    await expect(page.getByTestId('answer-input')).toHaveValue('5');
    await tap('1');
    await tap('6');
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');
  });
});

for (const shortcut of ['Tab + Enter', 'Esc']) {
  test(`quick restart with ${shortcut} resets the run and leaves the other shortcut for setup`, async ({ page }) => {
    await page.getByRole('combobox', { name: 'Quick restart' }).selectOption({ label: shortcut });
    await startSprint(page);
    const useShortcut = async (escape: boolean) => {
      if (escape) return page.keyboard.press('Escape');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
    };
    await page.keyboard.type('516');
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');
    await useShortcut(shortcut === 'Esc');
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('0');
    await expect(page.getByTestId('answer-input')).toBeFocused();
    await useShortcut(shortcut !== 'Esc');
    await expect(page.getByRole('button', { name: /start sprint/i })).toBeVisible();
    await expect(page.getByTestId('command-palette')).toHaveCount(0);
  });
}

for (const threshold of ['Minimum accuracy', 'Minimum PPM']) {
  test(`${threshold} ends a run below the selected threshold`, async ({ page }) => {
    await page.getByRole('slider', { name: threshold }).press('End');
    await startSprint(page);
    if (threshold === 'Minimum accuracy') await page.keyboard.type('0');
    else await page.clock.fastForward(5500);
    await expect(page.getByRole('region', { name: 'Sprint Summary' }))
      .toContainText(new RegExp(`Below ${threshold}`, 'i'));
  });
}
