import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Wednesday noon keeps the three windows distinct for either week-start setting.
const now = new Date(2026, 11, 16, 12).getTime();

async function startProfile(page: Page, scores: number[]) {
  await page.clock.setFixedTime(now);
  await page.addInitScript(({ scores, now }) => {
    const runs = scores.map((solvedCount, index) => ({
      id: 'sprint-' + index,
      startedAt: new Date(now - 60_000 - [0, 1, 8][index]! * 86_400_000).toISOString(),
      mode: 'sprint',
      durationMs: 30_000,
      configLabel: '30s • + − × ÷ • Standard',
      solvedCount,
      avgMs: Math.round(30_000 / solvedCount),
      isPB: false,
    }));
    localStorage.setItem('arithma.v1.runs', JSON.stringify(runs));
    // Keep the test invite off the system clipboard.
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => sessionStorage.setItem('test-invite', text) },
    });
  }, { scores, now });
  await page.goto('/#/community');
  await expect(page.getByTestId('leaderboards')).toBeVisible();
}

test('local players exchange an invite and compare daily, weekly and all-time scores', async ({
  page, browser, baseURL,
}) => {
  const friend = await browser.newPage({ baseURL });
  await startProfile(friend, [8, 12, 14]);
  await friend.getByLabel('Your local handle').fill('Alice');
  await friend.getByRole('button', { name: 'Save', exact: true }).click();
  await friend.getByRole('button', { name: 'Copy invite code' }).click();
  await expect(friend.getByText('Invite code copied.')).toBeVisible();
  const code = await friend.evaluate(() => sessionStorage.getItem('test-invite'));
  expect(code).toMatch(/^AR1\./);
  await friend.close();

  await startProfile(page, [10]);
  const input = page.getByLabel(/friend’s handle or invite code/i);
  await input.fill('@alice');
  await input.press('Enter');
  await expect(page.getByText('Awaiting invite code')).toBeVisible();
  await input.fill(code!);
  await input.press('Enter');
  await expect(page.getByTestId('pb-comparison')).toContainText('28.0 PPM');
  await expect(page.getByTestId('activity-feed')).toContainText('@alice');

  const board = page.getByTestId('leaderboards');
  await board.getByLabel('Duration').selectOption('30');
  await board.getByLabel('Preset or focus').selectOption('Standard');
  const alice = board.getByRole('row').filter({ hasText: '@alice' });
  for (const [period, rank, ppm] of [['Daily', 2, '16.0'], ['Weekly', 1, '24.0'], ['All-time', 1, '28.0']] as const) {
    await board.getByRole('button', { name: period }).click();
    await expect(alice.getByRole('cell').first()).toHaveText(String(rank));
    await expect(alice.getByRole('cell').last()).toHaveText(ppm);
  }
  await board.getByLabel('Duration').selectOption('60');
  await expect(board.getByText(/no scores yet/i)).toBeVisible();
  await board.getByLabel('Protocol').selectOption('practice');
  await expect(board.getByText(/no scores yet/i)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('pb-comparison')).toContainText('@alice');
});

test('signed-out boards remain available offline on a small screen', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/#/community');
  const profile = page.getByText(/Local profile · Signed out/);
  await expect(profile).toBeVisible();
  await context.setOffline(true);
  await expect(profile).toContainText('Offline');
  await expect(page.getByTestId('leaderboards')).toContainText('No scores yet');
  await page.getByLabel(/friend’s handle or invite code/i).fill('AR1.invalid');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('friends').getByRole('alert')).toContainText('complete invite code');
  await page.getByLabel(/friend’s handle or invite code/i).fill('@lin');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('pb-comparison')).toContainText('@lin');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await context.setOffline(false);
  await expect(profile).not.toContainText('Offline');
});

test('privacy policy renders statically and in-app with AA contrast and no overflow', async ({
  page,
  request,
}) => {
  const staticRes = await request.get('/privacy/index.html');
  expect(staticRes.status()).toBe(200);
  const staticText = await staticRes.text();
  expect(staticText).toContain('Privacy Policy');
  expect(staticText).toContain('display');
  expect(staticText).toContain('username');
  expect(staticText).toContain('profile picture');
  expect(staticText).toContain('malcolm.baldwin622@gmail.com');
  expect(staticText).toContain('Cookiebot');
  expect(staticText).toContain('California Consumer Privacy Act');
  expect(staticText).not.toContain('/cdn-cgi/');
  expect(staticText).not.toContain('[email');

  for (const [width, height] of [[1440, 900], [375, 667]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/#/privacy');
    await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
    await expect(page.locator('article')).toContainText('display name, username, and profile picture');
    await expect(page.locator('article')).toContainText('malcolm.baldwin622@gmail.com');
    await expect(page.locator('article')).toContainText('Cookiebot');
    await expect(page.locator('article')).toContainText('California Consumer Privacy Act');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  for (const themePass of ['light', 'dark'] as const) {
    await page.goto('/#/privacy');
    if (themePass === 'dark') {
      await page.keyboard.press('t');
      await page.keyboard.press('t');
      await page.keyboard.press('t');
      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
        .toBe('obsidian-amber');
    }
    const results = await new AxeBuilder({ page }).analyze();
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe, `Axe violations on /#/privacy (${themePass})`).toEqual([]);
  }
});

test('signed-out Global leaderboard tab loads cleanly without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/#/community');
  const globalBtn = page.getByRole('group', { name: 'Leaderboard scope' }).getByRole('button', { name: 'Global' });
  if (await globalBtn.isVisible().catch(() => false)) {
    await globalBtn.click();
    await expect(globalBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('leaderboards')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('OAuth redirect restores #/community immediately without requiring reload', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('arithma.oauthReturnHash', '#/community');
  });
  await page.goto('/?error=access_denied');
  await expect(page.getByRole('heading', { name: 'Leaderboards', exact: true })).toBeVisible();
  expect(await page.evaluate(() => ({
    hash: window.location.hash,
    search: window.location.search,
  }))).toEqual({ hash: '#/community', search: '' });
});
