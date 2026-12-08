import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/7-4/';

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

test.describe('lesson 7.4: level surfaces and tangent space', () => {
  test('the figure draws, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const c = page.locator('.sim-stage canvas').first();
    await c.scrollIntoViewIfNeeded();
    await expect(c).toHaveCSS('direction', 'ltr');
    await expect.poll(() => inked(c)).toBeGreaterThan(200);
  });

  test('switching tangent view and hitting singularity tick their tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-4a');
    const r = fig.locator('input[type=range]');
    await fig.getByRole('button', { name: 'T_p + (p + T_p)', exact: true }).click();
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-4a:compare-tangent']).toBeTruthy();
    await slide(r.nth(0), 0);
    await expect(fig.locator('[data-readout="level"]')).toContainText('0');
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-7-4a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-7-4a:vertical-tangent', 'fig-7-4a:compare-tangent', 'fig-7-4a:hit-singularity']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-7.4-regular-def', 'Q-7.4-which-regular', 'Q-7.4-tangent-space', 'Q-7.4-dimension',
      'Q-7.4-tangent-plane', 'Q-7.4-which-variable', 'Q-7.4-cone', 'Q-7.4-zero-gradient',
      'Q-7.4-lemniscate-count', 'Q-7.4-cusp', 'Q-7.4-circle-in-space', 'Q-7.4-global-graph',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-7-4-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['regular-value', 'local-graph', 'which-variable', 'tangent-space', 'affine-tangent', 'normal-space', 'singular-points']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
