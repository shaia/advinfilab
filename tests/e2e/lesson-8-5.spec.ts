import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-5/';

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

test.describe('lesson 8.5: locally conservative fields and homotopy', () => {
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

  test('fig-8-5a: circle-to-square preserves 2π and ticks deform-to-square; illegal-shrink warns at s=1 and ticks try-illegal', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-5a');
    const slider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-8-5a:deform-to-square']).toBeFalsy();

    await slide(slider, 1);
    await expect(fig.locator('[data-readout="integral"]')).toContainText('2π');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-5a:deform-to-square']).toBeTruthy();

    await fig.getByRole('button', { name: 'כיווץ לראשית (אסור)' }).click();
    await slide(slider, 1);
    await expect(fig.locator('[data-readout="dist"]')).toContainText('אזהרה');
    await expect(fig.locator('[data-readout="integral"]')).toContainText('לא מוגדר');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-5a:try-illegal']).toBeTruthy();
  });

  test('fig-8-5b: Lebesgue grid overlay and off-origin contraction tick their tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-5b');
    const slider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-8-5b:inspect-grid']).toBeFalsy();

    await slide(slider, 0.5);
    await expect(fig.locator('[data-readout="grid"]')).toContainText('כל כדורי הכיסוי מוכלים ב-U');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-5b:inspect-grid']).toBeTruthy();

    await fig.getByRole('button', { name: 'כיווץ ליד (2.5, 0)' }).click();
    await slide(slider, 1);
    await expect(fig.locator('[data-readout="integral"]')).toContainText('0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-5b:contract-off-origin']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-5a"], .step[data-fig="fig-8-5b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-8-5a:deform-to-square',
      'fig-8-5a:try-illegal',
      'fig-8-5b:inspect-grid',
      'fig-8-5b:contract-off-origin',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.5-def',
      'Q-8.5-angle-local',
      'Q-8.5-homotopy-def',
      'Q-8.5-simply',
      'Q-8.5-poincare',
      'Q-8.5-radii',
      'Q-8.5-contract',
      'Q-8.5-square',
      'Q-8.5-theorem',
      'Q-8.5-invariance',
      'Q-8.5-slit',
      'Q-8.5-not-sc',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-5-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['local-conservative', 'homotopy-invariance', 'simply-connected']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
