import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/7-5/';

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

test.describe('lesson 7.5: Lagrange multipliers (one constraint)', () => {
  test('figures draw, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const canvases = page.locator('.sim-stage canvas');
    const count = await canvases.count();
    expect(count).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < count; i++) {
      const c = canvases.nth(i);
      await c.scrollIntoViewIfNeeded();
      await expect(c).toHaveCSS('direction', 'ltr');
      await expect.poll(() => inked(c)).toBeGreaterThan(200);
    }
  });

  test('moving parameter to pi/4 on xy circle ticks xy-max', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-5a');
    const sl = fig.locator('input[type=range]').first();
    await slide(sl, 0.79);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-5a:xy-max']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig^="fig-7-5"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-7-5a:xy-max', 'fig-7-5a:xy-min', 'fig-7-5a:ellipse-max', 'fig-7-5b:line-min', 'fig-7-5b:cusp-min']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 11 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-7.5-statement', 'Q-7.5-geometry', 'Q-7.5-xy-max', 'Q-7.5-plane-distance', 'Q-7.5-plane-decide',
      'Q-7.5-ellipse', 'Q-7.5-cusp-min', 'Q-7.5-candidates', 'Q-7.5-hidden-min', 'Q-7.5-hyperbola', 'Q-7.5-proof',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-7-5-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['lagrange-theorem', 'geometric-meaning', 'solving-method', 'necessary-and-compact', 'regularity-failure', 'noncompact-constraints', 'hessian-trap']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
