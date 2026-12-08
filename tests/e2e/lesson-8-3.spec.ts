import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-3/';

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

test.describe('lesson 8.3: vector fields and the line integral', () => {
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

  test('fig-8-3a: orientation reversal flips sign, speed warp keeps work invariant, radial gives 0', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-3a');
    expect((await progress(page))?.tasks?.['fig-8-3a:reverse-sign']).toBeFalsy();

    // Reverse orientation in rotational preset -> −6.283 and ticks reverse-sign
    await fig.getByRole('button', { name: /היפוך כיוון/ }).click();
    await expect(fig.locator('[data-readout="work"]')).toContainText('−6.283');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-3a:reverse-sign']).toBeTruthy();

    // Toggle warped speed -> total work still −6.283 and ticks warp-invariant
    await fig.getByRole('button', { name: 'מהירות משתנה' }).click();
    await expect(fig.locator('[data-readout="work"]')).toContainText('−6.283');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-3a:warp-invariant']).toBeTruthy();

    // Switch to radial preset and slide u >= 0.5 -> work is 0 and ticks radial-zero
    await fig.getByRole('button', { name: 'רדיאלי על מעגל' }).click();
    await slide(fig.locator('input[type=range]').first(), 0.7);
    await expect(fig.locator('[data-readout="work"]')).toContainText('∫F·ds = 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-3a:radial-zero']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-3a"], .step[data-fig="fig-8-3b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-8-3a:reverse-sign', 'fig-8-3a:warp-invariant', 'fig-8-3a:radial-zero', 'fig-8-3b:ml-equality']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.3-def', 'Q-8.3-parabola', 'Q-8.3-circle', 'Q-8.3-square', 'Q-8.3-props', 'Q-8.3-reparam',
      'Q-8.3-reverse', 'Q-8.3-reparam-proof', 'Q-8.3-reparam-num', 'Q-8.3-bound', 'Q-8.3-small-circle', 'Q-8.3-equality',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-3-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['line-integral-def', 'reparametrisation', 'ml-bound']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
