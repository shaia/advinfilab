import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/7-1/';

const slide = (s: Locator, v: number) =>
  s.evaluate((el: HTMLInputElement, value) => {
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);

async function ready(page: Page, fig: string) {
  const f = page.locator(`#${fig}`);
  await f.scrollIntoViewIfNeeded();
  await hydrated(f.locator('canvas'));
  await freezeSteps(page);
  await f.getByRole('button', { name: 'איפוס' }).click();
  return f;
}

test.describe('lesson 7.1: inverse function theorem', () => {
  test('both figures draw, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const canvases = page.locator('.sim-stage canvas');
    await expect(canvases).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const c = canvases.nth(i);
      await c.scrollIntoViewIfNeeded();
      await expect(c).toHaveCSS('direction', 'ltr');
      await expect.poll(() => inked(c)).toBeGreaterThan(200);
    }
  });

  test('fig-7-1a: shrinking delta ticks shrink-injective; moving to (0,0) ticks singular', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-1a');
    const r = fig.locator('input[type=range]');
    expect((await progress(page))?.tasks?.['fig-7-1a:shrink-injective']).toBeFalsy();
    await slide(r.nth(2), 0.4);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-1a:shrink-injective']).toBeTruthy();
    await slide(r.nth(0), 0);
    await slide(r.nth(1), 0);
    await expect(fig.locator('[data-readout="det"]')).toContainText('0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-1a:singular']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-7-1a"], .step[data-fig="fig-7-1b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-7-1a:shrink-injective', 'fig-7-1a:singular', 'fig-7-1a:exp-noninj', 'fig-7-1b:polar-det', 'fig-7-1b:cube-zero']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-7.1-statement', 'Q-7.1-cube', 'Q-7.1-dims', 'Q-7.1-xexp', 'Q-7.1-polar', 'Q-7.1-quadratic',
      'Q-7.1-necessary', 'Q-7.1-exp-plane', 'Q-7.1-exp-count', 'Q-7.1-global', 'Q-7.1-squaring', 'Q-7.1-squaring-inverse',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-7-1-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['local-inverse-def', 'ift-statement', 'inverse-derivative', 'inverse-point', 'cube-not-iff', 'local-not-global']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
