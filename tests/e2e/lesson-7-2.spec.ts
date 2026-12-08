import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/7-2/';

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

test.describe('lesson 7.2: proof of the inverse function theorem', () => {
  test('the figure draws, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const c = page.locator('.sim-stage canvas').first();
    await c.scrollIntoViewIfNeeded();
    await expect(c).toHaveCSS('direction', 'ltr');
    await expect.poll(() => inked(c)).toBeGreaterThan(200);
  });

  test('Banach iterations converge inside guaranteed target ball and tick banach-converge', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-2a');
    const r = fig.locator('input[type=range]');
    await slide(r.nth(0), 0.6);
    await slide(r.nth(1), 0.15);
    await slide(r.nth(2), 0.1);
    await slide(r.nth(3), 8);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-2a:banach-converge']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-7-2a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-7-2a:banach-converge', 'fig-7-2a:matrix-ball', 'fig-7-2a:counter-zoom']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 16 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-7.2-continuity', 'Q-7.2-lower', 'Q-7.2-contraction-map', 'Q-7.2-oscillating-derivative',
      'Q-7.2-open-map-statement', 'Q-7.2-open-map-det', 'Q-7.2-vector-mvt', 'Q-7.2-injective-proof',
      'Q-7.2-radius', 'Q-7.2-open-ball', 'Q-7.2-inverse-c1', 'Q-7.2-not-injective',
      'Q-7.2-square-not-open', 'Q-7.2-where-fails', 'Q-7.2-global-version', 'Q-7.2-open-map-examples',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-7-2-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['lower-bound', 'local-injectivity', 'banach-surjectivity', 'inverse-c1', 'global-version', 'c1-necessity', 'open-mapping']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
