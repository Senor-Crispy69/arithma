import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

async function accessibleText(locator: Locator): Promise<string> {
  return locator.evaluate((el) => {
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
    return clone.textContent ?? '';
  });
}

function evalSimpleDisplay(expr: string): number {
  const trimmed = expr.trim();
  const sq = trimmed.match(/^(\d+)²$/);
  if (sq) {
    const n = Number.parseInt(sq[1]!, 10);
    return n * n;
  }
  if (trimmed.includes(' + ')) {
    return trimmed
      .split(' + ')
      .map((s) => Number.parseInt(s.trim(), 10))
      .reduce((a, b) => a + b, 0);
  }
  const m = trimmed.match(/^(\d+)\s*([−×÷])\s*(\d+)$/);
  if (!m) {
    throw new Error(`Cannot evaluate display expression: "${expr}"`);
  }
  const left = Number.parseInt(m[1]!, 10);
  const op = m[2]!;
  const right = Number.parseInt(m[3]!, 10);
  if (op === '−') return left - right;
  if (op === '×') return left * right;
  if (op === '÷') return left / right;
  throw new Error(`Unsupported op in "${expr}"`);
}

async function solvePracticeProblem(page: Page) {
  const expr = (await page.getByTestId('practice-problem-display').textContent()) ?? '';
  const ans = evalSimpleDisplay(expr);
  await page.keyboard.type(String(ans));
}

test.describe('Arithma End-to-End Suite', () => {
  test('1. Seeded 30s Sprint auto-submits via keyboard, sets PB, and routes slowest op to Practice', async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto('/?seed=42#/sprint');

    await page.getByRole('button', { name: '30s' }).click();
    await page.keyboard.press('Enter');

    const input = page.getByTestId('answer-input');
    await expect(input).toBeFocused();

    // Solve 8 problems, spending noticeably longer on × so mul is deterministically slowest
    let solvedMul = false;
    for (let i = 0; i < 8; i++) {
      const expr = (await page.getByTestId('problem-display').textContent()) ?? '';
      const ans = evalSimpleDisplay(expr);
      const isMul = expr.includes('×');
      if (isMul) solvedMul = true;
      await page.clock.runFor(isMul ? 3500 : 400);
      await page.keyboard.type(String(ans));
      await expect(input).toBeFocused();
    }

    // Expire remaining Sprint clock
    await page.clock.runFor(31_000);

    await expect(page.getByText(/sprint complete/i)).toBeVisible();
    await expect(page.getByTestId('new-pb-badge')).toBeVisible();
    await expect(page.getByTestId('slowest-op-card')).toBeVisible();

    await page.getByRole('button', { name: /drill this/i }).click();
    await expect(page).toHaveURL(/#\/practice/);
    if (solvedMul) {
      await expect(page.getByTestId('mul-family-switcher')).toBeVisible();
    }
  });

  test('2. Trick Library browse/sample and Practice hint/reveal/mastery loop', async ({
    page,
  }) => {
    await page.goto('/#/library');
    await expect(page.getByTestId('trick-card')).toHaveCount(49);
    await expect(page.locator('.katex').first()).toBeVisible();
    const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(bodyFont).toContain('KaTeX_Main');

    await page.getByTestId('trick-card').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.getByRole('button', { name: /generate sample/i }).click();
    await expect(page.getByTestId('library-sample-display')).not.toBeEmpty();
    await page.keyboard.press('Escape');

    await page.goto('/?seed=99#/practice');
    await page.getByRole('button', { name: /start practice/i }).click();

    await expect(page.getByTestId('trick-hidden-badge')).toHaveText(/trick hidden until solved/i);
    await page.keyboard.press('h');
    await expect(page.getByTestId('practice-hints-list')).toBeVisible();

    await solvePracticeProblem(page);
    await expect(page.getByTestId('post-solve-flash')).toBeVisible();

    // Reveal problem 2
    await page.keyboard.press('r');
    await expect(page.getByTestId('practice-reveal-card')).toBeVisible();
    await page.getByRole('button', { name: /next problem/i }).click();

    // Solve problem 3 cleanly
    await solvePracticeProblem(page);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: /practice summary/i })).toBeVisible();
    await expect(page.getByTestId('mastery-deltas-list')).toBeVisible();
  });

  test('3. Stats heatmap and JSON Export -> Reset -> Import round-trip', async ({
    page,
  }) => {
    // Complete a quick 2-problem Practice session so real state exists
    await page.goto('/?seed=123#/practice');
    await page.getByRole('button', { name: /start practice/i }).click();
    await solvePracticeProblem(page);
    await solvePracticeProblem(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: /practice summary/i })).toBeVisible();

    await page.goto('/#/stats');
    await expect(page.getByTestId('calendar-heatmap')).toBeVisible();
    await expect(page.getByTestId('recent-runs-table')).toBeVisible();
    await expect(page.getByTestId('kpi-total-solved')).toHaveText('2');

    // Export JSON backup
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export json/i }).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();

    // Two-step Reset Data
    await page.getByRole('button', { name: /reset data/i }).click();
    await page
      .getByRole('button', { name: /permanently clear local history/i })
      .click();
    await expect(page.getByTestId('kpi-total-solved')).toHaveText('0');

    // Import JSON backup and confirm restore
    await page.getByTestId('import-json-input').setInputFiles(backupPath!);
    await expect(page.getByTestId('import-confirm-card')).toContainText('1 runs');
    await page.getByRole('button', { name: /confirm restore/i }).click();

    await expect(page.getByTestId('kpi-total-solved')).toHaveText('2');
    await expect(page.getByTestId('recent-runs-table')).toContainText('Practice');
  });

  test('5. Reduced motion & Axe WCAG AA audit across all screens in light and dark themes', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/sprint');

    const reducedAttr = await page.evaluate(
      () => document.documentElement.dataset.reducedMotion,
    );
    expect(reducedAttr).toBe('true');

    const routes = [
      '/#/sprint',
      '/#/library',
      '/#/practice',
      '/#/carry',
      '/#/factoring',
      '/#/amc',
      '/#/stats',
    ] as const;

    // Light theme (default Studio Paper)
    for (const route of routes) {
      await page.goto(route);
      const results = await new AxeBuilder({ page }).analyze();
      const severe = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severe, `Axe violations on ${route} (light)`).toEqual([]);
    }

    // Switch to dark theme (Obsidian Cockpit via T cycling 3 times from paper-slate)
    await page.goto('/#/sprint');
    await page.keyboard.press('t');
    await page.keyboard.press('t');
    await page.keyboard.press('t');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe('obsidian-amber');

    for (const route of routes) {
      await page.goto(route);
      const results = await new AxeBuilder({ page }).analyze();
      const severe = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severe, `Axe violations on ${route} (dark)`).toEqual([]);
    }
  });

  test('6. Offline PWA reload works with zero external network requests', async ({
    page,
    context,
  }) => {
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (
        !url.startsWith('http://localhost:4173') &&
        !url.startsWith('data:') &&
        !url.startsWith('blob:')
      ) {
        externalRequests.push(url);
      }
    });

    await page.goto('/?seed=7#/sprint');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Reload once while online so SW controller takes over the client
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    await context.setOffline(true);
    await page.reload();

    await expect(page.getByRole('button', { name: /start sprint/i })).toBeVisible();
    await page.getByRole('button', { name: /start sprint/i }).click();

    const expr = (await page.getByTestId('problem-display').textContent()) ?? '';
    const ans = evalSimpleDisplay(expr);
    await page.keyboard.type(String(ans));
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');

    expect(externalRequests).toEqual([]);
    await context.setOffline(false);
  });

  test('7. Factoring symbolic auto-submit and AMC 10/12 word-problem hint/reveal/summary flows', async ({
    page,
  }) => {
    // Factoring: narrow to Monic Quadratics (Early) and solve deterministically without Enter
    await page.goto('/?seed=42#/factoring');
    await page.getByRole('button', { name: 'Early' }).click();
    await page.getByRole('button', { name: /identity/i }).click();
    await page.getByRole('button', { name: /monic quadratics/i }).click();
    await page.getByRole('button', { name: /start factoring/i }).click();

    await page.keyboard.press('h');
    await expect(page.getByTestId('factoring-hints-list')).toBeVisible();

    // Reveal hint 2 & 3 to read canonical factored expression or solve directly from trinomial x² ± bx ± c
    await page.keyboard.press('h');
    await page.keyboard.press('h');
    const hint3 = await accessibleText(page.getByTestId('factoring-hints-list'));
    const matchFactored = hint3.match(/binomials:\s*(.+)\.$/);
    expect(matchFactored).toBeTruthy();

    await page.keyboard.type(matchFactored![1]!);
    await expect(page.getByTestId('factoring-solved-count')).toHaveText('1');
    await expect(page.getByTestId('factoring-post-solve-flash')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: /factoring summary/i })).toBeVisible();

    // AMC 10/12: start set, reveal strategy hints, reveal worked solution, solve next via hint, and end set
    await page.goto('/?seed=55#/amc');
    await page.getByRole('button', { name: /start amc set/i }).click();

    await expect(page.getByTestId('amc-hidden-badge')).toContainText(
      /archetype hidden until solved/i,
    );
    await page.keyboard.press('h');
    await expect(page.getByTestId('amc-hints-list')).toBeVisible();

    await page.keyboard.press('r');
    await expect(page.getByTestId('amc-reveal-card')).toBeVisible();
    await page.getByRole('button', { name: /next problem/i }).click();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: /amc 10\/12 summary/i })).toBeVisible();
    await expect(page.getByTestId('amc-mastery-deltas')).toBeVisible();

    // Carry Protocol: Split-Beat micro-step auto-advance without Enter -> Ghost +1 -> Summary
    await page.goto('/?seed=37#/carry');
    await page.getByRole('button', { name: /start carry drill/i }).click();

    await expect(page.getByTestId('carry-stage-badge')).toContainText(/split-beat/i);
    // Solve Beat 1 & Beat 2 by reading active beat equations
    for (let step = 0; step < 2; step++) {
      const beatText = await accessibleText(page.getByTestId('carry-active-beat'));
      const eqMatch = beatText.match(/(\d+\s*\+\s*\d+)\s*=/);
      expect(eqMatch).toBeTruthy();
      const beatAns = evalSimpleDisplay(eqMatch![1]!);
      await page.keyboard.type(String(beatAns));
    }
    await expect(page.getByTestId('carry-solved-count')).toHaveText('1');
    await expect(page.getByTestId('carry-post-solve-flash')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: /carry summary/i })).toBeVisible();
    await expect(page.getByTestId('carry-mastery-deltas')).toBeVisible();
  });
});

test.describe('Mobile 375x667 Touch Viewport', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

  test('4. Mobile Sprint renders custom keypad with inputmode=none and zero vertical scroll', async ({
    page,
  }) => {
    await page.goto('/?seed=12#/sprint');
    await page.getByRole('button', { name: /start sprint/i }).click();

    const keypad = page.getByTestId('numeric-keypad');
    await expect(keypad).toBeVisible();

    const input = page.getByTestId('answer-input');
    await expect(input).toHaveAttribute('inputmode', 'none');
    await expect(input).toHaveAttribute('readonly', '');

    const fitsInViewport = await page.evaluate(
      () => document.documentElement.scrollHeight <= window.innerHeight,
    );
    expect(fitsInViewport).toBe(true);

    const expr = (await page.getByTestId('problem-display').textContent()) ?? '';
    const ans = evalSimpleDisplay(expr);
    for (const ch of String(ans)) {
      await keypad.getByRole('button', { name: ch, exact: true }).click();
    }
    await expect(page.getByTestId('sprint-solved-count')).toHaveText('1');
  });

  test('8. Mobile Factoring renders AlgebraKeypad with inputmode=none and zero viewport overflow', async ({
    page,
  }) => {
    await page.goto('/?seed=19#/factoring');
    await page.getByRole('button', { name: /start factoring/i }).click();

    const keypad = page.getByTestId('algebra-keypad');
    await expect(keypad).toBeVisible();

    const input = page.getByTestId('answer-input');
    await expect(input).toHaveAttribute('inputmode', 'none');
    await expect(input).toHaveAttribute('readonly', '');

    const fitsInViewport = await page.evaluate(
      () =>
        document.documentElement.scrollHeight <= window.innerHeight &&
        document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fitsInViewport).toBe(true);

    await keypad.getByRole('button', { name: '(', exact: true }).click();
    await keypad.getByRole('button', { name: 'x', exact: true }).click();
    await keypad.getByRole('button', { name: '+', exact: true }).click();
    await keypad.getByRole('button', { name: '3', exact: true }).click();
    await keypad.getByRole('button', { name: ')', exact: true }).click();
    await expect(input).toHaveValue('(x+3)');
  });

  test('9. Mobile Carry Split-Beat renders NumericKeypad with inputmode=none and zero viewport overflow', async ({
    page,
  }) => {
    await page.goto('/?seed=37#/carry');
    await page.getByRole('button', { name: /start carry drill/i }).click();

    const keypad = page.getByTestId('numeric-keypad');
    await expect(keypad).toBeVisible();

    const input = page.getByTestId('answer-input');
    await expect(input).toHaveAttribute('inputmode', 'none');
    await expect(input).toHaveAttribute('readonly', '');

    const fitsInViewport = await page.evaluate(
      () =>
        document.documentElement.scrollHeight <= window.innerHeight &&
        document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fitsInViewport).toBe(true);

    for (let step = 0; step < 2; step++) {
      const beatText = await accessibleText(page.getByTestId('carry-active-beat'));
      const eqMatch = beatText.match(/(\d+\s*\+\s*\d+)\s*=/);
      expect(eqMatch).toBeTruthy();
      const beatAns = evalSimpleDisplay(eqMatch![1]!);
      for (const ch of String(beatAns)) {
        await keypad.getByRole('button', { name: ch, exact: true }).click();
      }
    }
    await expect(page.getByTestId('carry-solved-count')).toHaveText('1');

    await page.goto('/#/stats');
    const statsNoHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(statsNoHorizontalOverflow).toBe(true);
  });
});
