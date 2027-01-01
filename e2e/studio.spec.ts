import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

function evalSimpleDisplay(expr: string): number {
  const m = expr.trim().match(/^(\d+)\s*([+−×÷])\s*(\d+)$/);
  if (!m) throw new Error(`Cannot evaluate display expression: "${expr}"`);
  const left = Number.parseInt(m[1]!, 10);
  const op = m[2]!;
  const right = Number.parseInt(m[3]!, 10);
  if (op === '+') return left + right;
  if (op === '−') return left - right;
  if (op === '×') return left * right;
  if (op === '÷') return left / right;
  throw new Error(`Unsupported op in "${expr}"`);
}

test.describe('Studio Upgrade Suite', () => {
  test('1. Minimalist landing switches protocols/presets and launches directly into an active run', async ({
    page,
  }) => {
    await page.goto('/?seed=42#/');
    await expect(page.getByTestId('live-demo')).toBeVisible();
    await expect(page.getByRole('button', { name: /solved today/i })).toBeVisible();

    await page.getByRole('group', { name: 'Quick protocol' }).getByRole('button', { name: 'Practice' }).click();
    await expect(page.getByRole('button', { name: /start practice/i })).toBeVisible();
    await page.getByRole('group', { name: 'Quick protocol' }).getByRole('button', { name: 'Sprint' }).click();
    await page.getByRole('group', { name: 'Duration' }).getByRole('button', { name: '30s' }).click();
    await page.getByRole('group', { name: 'Preset' }).getByRole('button', { name: 'gentle' }).click();

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/sprint/);
    await expect(page.getByTestId('answer-input')).toBeFocused();
    await expect(page.locator('footer')).toHaveCount(0);

    const expr = (await page.getByTestId('problem-display').textContent()) ?? '';
    await page.keyboard.type(String(evalSimpleDisplay(expr)));
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');
    await expect(page).toHaveURL(/#\/sprint/);
  });

  test('2. Command palette opens with Ctrl+K and Esc, filters results, and runs actions', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.keyboard.press('ControlOrMeta+k');
    const palette = page.getByTestId('command-palette');
    await expect(palette).toBeVisible();

    await palette.getByRole('combobox', { name: 'Search commands' }).fill('iris sky');
    await palette.getByRole('option', { name: /iris sky/i }).click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('iris-sky');

    await page.keyboard.press('Escape');
    await expect(palette).toBeVisible();
    await palette.getByRole('combobox', { name: 'Search commands' }).fill('weakness finder');
    await palette.getByRole('combobox', { name: 'Search commands' }).press('Enter');
    await expect(page).toHaveURL(/#\/stats/);
    await expect(page.getByTestId('weakness-finder')).toBeVisible();
  });

  test('3. Theme library previews on hover, saves favorites, and custom editor enforces AA contrast', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Themes', exact: true }).click();

    const savedTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.getByRole('searchbox', { name: 'Search themes' }).fill('marine mint');
    const card = page.getByTestId('theme-marine-mint');
    await card.hover();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('marine-mint');

    await page.mouse.move(0, 0);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe(savedTheme);

    await page.getByRole('button', { name: 'Favorite Marine Mint' }).click();
    await page.getByRole('button', { name: 'Favorites' }).click();
    await expect(page.getByTestId('theme-marine-mint')).toBeVisible();

    await page.getByRole('button', { name: 'Custom' }).click();
    const textHex = page.getByRole('textbox', { name: '--text', exact: true });
    await textHex.fill('#f8f6f1');
    await expect(page.getByRole('button', { name: 'Save and apply' })).toBeDisabled();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('contrast');

    await textHex.fill('#18181b');
    await page.getByRole('button', { name: 'Save and apply' }).click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('custom');
  });

  test('4. Recorded sprint supports Replay from summary and Stats archive, Run Analysis, and Weakness Drill handoff', async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto('/?seed=42#/sprint');
    await page.getByRole('button', { name: '30s' }).click();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('answer-input')).toBeFocused();

    // Solve 2 problems with one intentional mistake and a >2s hesitation pause
    for (let i = 0; i < 2; i++) {
      const expr = (await page.getByTestId('problem-display').textContent()) ?? '';
      const ans = String(evalSimpleDisplay(expr));
      if (i === 0) {
        const wrongDigit = ans[0] === '9' ? '1' : '9';
        await page.keyboard.type(wrongDigit);
        await page.keyboard.press('Backspace');
        await page.clock.runFor(2500);
      } else {
        await page.clock.runFor(600);
      }
      await page.keyboard.type(ans);
    }

    await page.clock.runFor(31_000);
    await expect(page.getByText(/sprint complete/i)).toBeVisible();

    // Replay from Run Summary
    await page.getByTestId('replay-button').click();
    const viewer = page.getByTestId('replay-viewer');
    await expect(viewer).toBeVisible();
    await expect(viewer.getByRole('button', { name: 'Mistake' })).toBeVisible();
    for (const rate of ['0.5x', '1x', '2x', '4x']) {
      await viewer.getByRole('button', { name: rate, exact: true }).click();
      await expect(viewer.getByRole('button', { name: rate, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    await viewer.getByRole('button', { name: 'Mistake' }).click();
    await viewer.getByRole('button', { name: 'Next event' }).click();
    await expect(viewer.locator('kbd')).toHaveText('⌫');
    const timeline = viewer.getByRole('slider', { name: 'Replay timeline' });
    await timeline.press('Home');
    await viewer.getByRole('button', { name: 'Play', exact: true }).click();
    await page.clock.runFor(1100);
    await viewer.getByRole('button', { name: 'Pause', exact: true }).click();
    expect(Number(await timeline.inputValue())).toBeGreaterThan(4000);
    await expect(viewer.getByText('2 solved')).toBeVisible();
    await timeline.press('End');
    await expect(viewer.getByText('4.0 PPM')).toBeVisible();
    await viewer.getByRole('button', { name: 'Close replay' }).click();

    // Stats: Run Analysis SVG overlays, Weakness Finder handoff, and archive Replay
    await page.goto('/#/stats');
    await expect(page.getByTestId('run-graph')).toBeVisible();
    const overlays = page.getByRole('group', { name: 'Graph overlays' });
    await overlays.getByRole('button', { name: /Raw PPM/ }).click();
    await overlays.getByRole('button', { name: /Raw PPM/ }).click();

    await page.getByTestId('recent-runs-table').getByTestId('replay-button').click();
    await expect(page.getByTestId('replay-viewer')).toBeVisible();
    await page.getByTestId('replay-viewer').getByRole('button', { name: 'Close replay' }).click();

    const weakness = page.getByTestId('weakness-finder');
    await expect(weakness).toBeVisible();
    await weakness.getByRole('button', { name: /drill this weakness/i }).first().click();
    await expect(page.getByTestId('answer-input')).toBeFocused();
  });

  test('5. Axe WCAG AA audit and zero horizontal overflow on Home, Community, Command Palette, and Settings', async ({
    page,
  }) => {
    const checkViewport = async (width: number, height: number) => {
      await page.setViewportSize({ width, height });
      for (const route of ['/#/', '/#/community'] as const) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `Horizontal overflow on ${route} at ${width}x${height}`).toBe(false);
      }
    };

    await checkViewport(1920, 1080);
    await checkViewport(375, 667);

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const themePass of ['light', 'dark'] as const) {
      await page.goto('/#/');
      if (themePass === 'dark') {
        await page.keyboard.press('t');
        await page.keyboard.press('t');
        await page.keyboard.press('t');
        await expect
          .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
          .toBe('obsidian-amber');
      }
      for (const route of ['/#/', '/#/community'] as const) {
        await page.goto(route);
        await page.waitForTimeout(550);
        const results = await new AxeBuilder({ page }).analyze();
        const severe = results.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious',
        );
        expect(severe, `Axe violations on ${route} (${themePass})`).toEqual([]);
      }
      await page.goto('/#/');
      await page.waitForTimeout(550);
      await page.keyboard.press('ControlOrMeta+k');
      await expect(page.getByTestId('command-palette')).toBeVisible();
      const paletteAxe = await new AxeBuilder({ page }).analyze();
      expect(
        paletteAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
        `Axe violations on Command Palette (${themePass})`,
      ).toEqual([]);
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Themes', exact: true }).click();
      const settingsAxe = await new AxeBuilder({ page }).analyze();
      expect(
        settingsAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
        `Axe violations on Settings Themes (${themePass})`,
      ).toEqual([]);
      await page.getByRole('button', { name: 'Close settings' }).click();
    }
  });

  test('6. Desktop layout hugs viewport corners and carousels span edge-to-edge without overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/');

    const home = await page.evaluate(() => {
      const brand = document.querySelector('header button[aria-label="Arithma Home"]')?.getBoundingClientRect();
      const settings = document.querySelector('header button[aria-label="Settings"]')?.getBoundingClientRect();
      const footerTheme = document.querySelector('footer button[title="Themes (T to cycle)"]')?.getBoundingClientRect();
      const motion = document.querySelector('footer [data-testid="motion-mode-pill"]')?.getBoundingClientRect();
      const carousel = document.querySelector('[data-testid="home-formula-carousel"]')?.getBoundingClientRect();
      return {
        brandX: brand?.x ?? 999,
        settingsRight: (settings?.x ?? 0) + (settings?.width ?? 0),
        footerLeft: footerTheme?.x ?? 999,
        footerRight: (motion?.x ?? 0) + (motion?.width ?? 0),
        carouselX: carousel?.x ?? 999,
        carouselRight: (carousel?.x ?? 0) + (carousel?.width ?? 0),
        scrollOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(home.brandX).toBeLessThanOrEqual(48);
    expect(home.settingsRight).toBeGreaterThanOrEqual(1440 - 48);
    expect(home.footerLeft).toBeLessThanOrEqual(48);
    expect(home.footerRight).toBeGreaterThanOrEqual(1440 - 48);
    expect(home.carouselX).toBeLessThanOrEqual(2);
    expect(home.carouselRight).toBeGreaterThanOrEqual(1440 - 2);
    expect(home.scrollOverflow).toBe(false);

    await page.goto('/#/sprint');
    const sprint = await page.evaluate(() => {
      const marquee = document.querySelector('[data-testid="sprint-protocol-marquee"]')?.getBoundingClientRect();
      return {
        x: marquee?.x ?? 999,
        right: (marquee?.x ?? 0) + (marquee?.width ?? 0),
        scrollOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(sprint.x).toBeLessThanOrEqual(2);
    expect(sprint.right).toBeGreaterThanOrEqual(1440 - 2);
    expect(sprint.scrollOverflow).toBe(false);

    await page.goto('/#/stats');
    const statsWidth = await page.evaluate(() => {
      const headingRow = document.querySelector('section[aria-label="Statistics Dashboard"] > div > div')?.getBoundingClientRect();
      return {
        width: headingRow?.width ?? 0,
        scrollOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(statsWidth.width).toBeGreaterThanOrEqual(1320);
    expect(statsWidth.scrollOverflow).toBe(false);

    await page.setViewportSize({ width: 1920, height: 1080 });
    for (const route of ['/#/', '/#/sprint', '/#/library', '/#/stats', '/#/community'] as const) {
      await page.goto(route);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow, `Overflow on ${route} at 1920x1080`).toBe(false);
    }

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/#/');
    const mobileHeader = await page.evaluate(() => {
      const settings = document.querySelector('header button[aria-label="Settings"]')?.getBoundingClientRect();
      const command = document.querySelector('header button[aria-label="Command palette"]')?.getBoundingClientRect();
      const community = document.querySelector('header button[aria-label="Community"]')?.getBoundingClientRect();
      return {
        settingsRight: (settings?.x ?? 999) + (settings?.width ?? 0),
        commandRight: (command?.x ?? 999) + (command?.width ?? 0),
        communityRight: (community?.x ?? 999) + (community?.width ?? 0),
        sprintVisible: Boolean(document.querySelector('header nav button[aria-label="Sprint"]')?.getBoundingClientRect().width),
      };
    });
    expect(mobileHeader.sprintVisible).toBe(false);
    expect(mobileHeader.communityRight).toBeLessThanOrEqual(375);
    expect(mobileHeader.commandRight).toBeLessThanOrEqual(375);
    expect(mobileHeader.settingsRight).toBeLessThanOrEqual(375);
  });
});
