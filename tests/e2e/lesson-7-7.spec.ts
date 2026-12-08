import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/7-7/';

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

test.describe('lesson 7.7: functional dependence', () => {
  test('the figure draws, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const c = page.locator('.sim-stage canvas').first();
    await c.scrollIntoViewIfNeeded();
    await expect(c).toHaveCSS('direction', 'ltr');
    await expect.poll(() => inked(c)).toBeGreaterThan(200);
  });

  test('moving point on (x+y, (x+y)^2) ticks parab-collapse; (x, xy) at x=0 ticks drop-rank1', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-7a');
    const r = fig.locator('input[type=range]');
    await slide(r.nth(0), 0.7);
    await slide(r.nth(1), 0.6);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-7a:parab-collapse']).toBeTruthy();

    await fig.getByRole('button', { name: '(x, xy)', exact: true }).click();
    await slide(r.nth(0), 0);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-7a:drop-rank1']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-7-7a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-7-7a:parab-collapse', 'fig-7-7a:drop-rank1', 'fig-7-7a:indep-rank2']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 15 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-7.7-definition', 'Q-7.7-symmetric-relation', 'Q-7.7-rank-at-point', 'Q-7.7-statement',
      'Q-7.7-which-dependent', 'Q-7.7-proof-rank', 'Q-7.7-why-grad-nonzero', 'Q-7.7-diagonal',
      'Q-7.7-G-derivative', 'Q-7.7-which-pair', 'Q-7.7-arctan-branch', 'Q-7.7-constant-rank-proof',
      'Q-7.7-why-constant', 'Q-7.7-v-shape', 'Q-7.7-lemniscate',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-7-7-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['def-dependence', 'why-grad-nonzero', 'constant-rank', 'which-r-functions', 'why-constant-rank', 'v-shape', 'lemniscate', 'symmetric-poly']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
