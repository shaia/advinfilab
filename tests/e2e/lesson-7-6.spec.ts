import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/7-6/';

/** Set a range input as a student would: the value, then an input event. */
const slide = (s: Locator, v: number) =>
  s.evaluate((el: HTMLInputElement, value) => {
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);

/** Bring a figure into view, wait for its island, stop text steps from driving it, and reset it. */
async function ready(page: Page, fig: string) {
  const f = page.locator(`#${fig}`);
  await f.scrollIntoViewIfNeeded();
  await hydrated(f.locator('canvas'));
  await freezeSteps(page);
  await f.getByRole('button', { name: 'איפוס' }).click();
  return f;
}

const button = (fig: Locator, name: string) => fig.getByRole('button', { name, exact: true }).click();

test.describe('lesson 7.6: several constraints and applications', () => {
  test('the interactive figure draws, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const canvases = page.locator('.sim-stage canvas');
    await expect(canvases).toHaveCount(1);
    const c = canvases.first();
    await c.scrollIntoViewIfNeeded();
    await expect(c).toHaveCSS('direction', 'ltr');
    await expect.poll(() => inked(c)).toBeGreaterThan(200);
  });

  test('Rayleigh preset: θ = 22.5° with b = 1 reaches λ_max ≈ 3.414 and ticks rayleigh-max', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-6a');
    const sliders = fig.locator('input[type=range]');
    // slider 0: theta, slider 1: b
    await expect(fig.locator('[data-readout="preset"]')).toContainText('תבנית ריבועית');
    expect((await progress(page))?.tasks?.['fig-7-6a:rayleigh-max']).toBeFalsy();
    await slide(sliders.nth(0), 22.5);
    await expect(fig.locator('[data-readout="value"]')).toContainText('3.414');
    await expect(fig.locator('[data-readout="multipliers"]')).toContainText('= 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-6a:rayleigh-max']).toBeTruthy();
    // setting b = 0 makes λ_max = 3
    await slide(sliders.nth(1), 0);
    await expect(fig.locator('[data-readout="value"]')).toContainText('λ_max = 3');
  });

  test('Two-constraint ellipse preset: θ = 225° reaches max 2 + √2 ≈ 3.414 and ticks ellipse-max', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-6a');
    await button(fig, 'שני אילוצים ב-ℝ³');
    const theta = fig.locator('input[type=range]').nth(0);
    expect((await progress(page))?.tasks?.['fig-7-6a:ellipse-max']).toBeFalsy();
    await slide(theta, 225);
    await expect(fig.locator('[data-readout="value"]')).toContainText('3.414');
    await expect(fig.locator('[data-readout="multipliers"]')).toContainText('= 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-6a:ellipse-max']).toBeTruthy();
  });

  test('AM-GM simplex preset: boundary gives xyz = 0, interior (1, 1, 1) gives xyz = 1 and ticks amgm-max', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-6a');
    await button(fig, 'אי-שוויון הממוצעים');
    const sliders = fig.locator('input[type=range]');
    // boundary check at x = 0
    await slide(sliders.nth(0), 0);
    await expect(fig.locator('[data-readout="value"]')).toContainText('xyz = 0');
    await expect(fig.locator('[data-readout="value"]')).toContainText('על השפה');
    expect((await progress(page))?.tasks?.['fig-7-6a:amgm-max']).toBeFalsy();
    // interior maximum (1, 1, 1)
    await slide(sliders.nth(0), 1);
    await slide(sliders.nth(1), 1);
    await expect(fig.locator('[data-readout="value"]')).toContainText('xyz = 1');
    await expect(fig.locator('[data-readout="multipliers"]')).toContainText('= 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-6a:amgm-max']).toBeTruthy();
  });

  test('a text step drives the figure and never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    const fig = page.locator('#fig-7-6a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const steps = page.locator('.step[data-fig="fig-7-6a"]');
    await steps.nth(1).scrollIntoViewIfNeeded();
    await steps.nth(1).click();
    await expect(fig.locator('[data-readout="preset"]')).toContainText('שני אילוצים ב-ℝ³');
    for (const step of await steps.all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-7-6a:rayleigh-max', 'fig-7-6a:ellipse-max', 'fig-7-6a:amgm-max']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('the Check has all twelve bank questions, and 6 worked examples stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-7.6-statement',
      'Q-7.6-rank-check',
      'Q-7.6-form-2x2',
      'Q-7.6-amgm-value',
      'Q-7.6-z-max',
      'Q-7.6-nonsymmetric',
      'Q-7.6-eigen-facts',
      'Q-7.6-amgm-boundary',
      'Q-7.6-form-3x3',
      'Q-7.6-eigen-proof',
      'Q-7.6-cauchy-schwarz',
      'Q-7.6-rank-fail',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-7-6-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('the anchors exist and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'multi-constraints',
      'lagrange-proof',
      'rank-condition',
      'rayleigh-quotient',
      'am-gm',
      'classical-inequalities',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    const labels = await page.locator('strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה וטענה|הגדרה|למה|טענה|משפט|מסקנה) 7\.6\.(\d+[א-ת]?)(?: \([^)]*\))?\.$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  });
});
