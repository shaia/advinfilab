import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-8/';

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

test.describe('lesson 8.8: curve approximation and homotopy of continuous paths', () => {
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

  test('fig-8-8a: refining k covers Lebesgue balls and stabilizes integral at 2π; C² speed and spiral tick tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-8a');
    const slider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-8-8a:refine-cover']).toBeFalsy();

    await slide(slider, 16);
    await expect(fig.locator('[data-readout="integral"]')).toContainText('2π');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-8a:refine-cover']).toBeTruthy();

    await fig.getByRole('button', { name: /פרופיל מהירות/ }).click();
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-8a:show-c2-speed']).toBeTruthy();

    await fig.getByRole('button', { name: /ספירלה פתוחה/ }).click();
    await expect(fig.locator('[data-readout="integral"]')).toContainText('5π/2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-8a:try-spiral']).toBeTruthy();
  });

  test('fig-8-8b: counterexample keeps integral 2π as k increases and ticks counterexample-k', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-8b');
    const slider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-8-8b:counterexample-k']).toBeFalsy();

    await slide(slider, 8);
    await expect(fig.locator('[data-readout="error"]')).toContainText('‖σ8 − γ‖∞ = 1/4');
    await expect(fig.locator('[data-readout="error"] sub').first()).toHaveText('8');
    await expect(fig.locator('[data-readout="integral"]')).toContainText('2π');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-8b:counterexample-k']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-8a"], .step[data-fig="fig-8-8b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-8-8a:refine-cover',
      'fig-8-8a:show-c2-speed',
      'fig-8-8a:try-spiral',
      'fig-8-8b:counterexample-k',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 11 questions, 6 worked examples start closed, anchor exists', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.8-def-integral',
      'Q-8.8-what-was-missing',
      'Q-8.8-open-margin',
      'Q-8.8-polygon-pieces',
      'Q-8.8-c2-corners',
      'Q-8.8-spiral',
      'Q-8.8-choice-free',
      'Q-8.8-simply-connected',
      'Q-8.8-uniform-close',
      'Q-8.8-two-holes',
      'Q-8.8-approx-proof',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-8-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    await expect(page.locator('[id="continuous-integral"]')).toHaveCount(1);
  });
});
