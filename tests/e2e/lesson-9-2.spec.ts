import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/9-2/';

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

test.describe('lesson 9.2: sets of measure zero and content zero', () => {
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

  test('fig-9-2a: rationals, cantor, and segment2d tick their guided tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-2a');

    // Task 1: rationals-cover (ε ≤ 0.3, N ≥ 10)
    expect((await progress(page))?.tasks?.['fig-9-2a:rationals-cover']).toBeFalsy();
    const epsSlider = fig.locator('input[type=range]').nth(0);
    const countSlider = fig.locator('input[type=range]').nth(1);
    await slide(epsSlider, 0.25);
    await slide(countSlider, 12);
    await expect(fig.locator('[data-readout="cover"]')).toContainText('0.25');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-2a:rationals-cover']).toBeTruthy();

    // Task 2: cantor-shrink (k ≥ 5 so (2/3)^k < 0.15)
    await fig.getByRole('button', { name: 'קבוצת קנטור' }).click();
    const kSlider = fig.locator('input[type=range]').first();
    await slide(kSlider, 5);
    await expect(fig.locator('[data-readout="cover"]')).toContainText('0.1317');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-2a:cantor-shrink']).toBeTruthy();

    // Task 3: segment-thin (ε ≤ 0.2)
    await fig.getByRole('button', { name: /קטע ב-/ }).click();
    const segEpsSlider = fig.locator('input[type=range]').first();
    await slide(segEpsSlider, 0.15);
    await expect(fig.locator('[data-readout="cover"]')).toContainText('0.15');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-2a:segment-thin']).toBeTruthy();
  });

  test('fig-9-2b: shrinking graph cover and sin(1/x) strip cover tick their tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-2b');

    // Task 1: graph-shrink (area < 0.1 on sin2pi)
    const nSlider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-9-2b:graph-shrink']).toBeFalsy();
    await slide(nSlider, 30);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-2b:graph-shrink']).toBeTruthy();

    // Task 2: sin1x-strip (δ = 0.04, n = 120 => totalArea < 0.25)
    await fig.getByRole('button', { name: 'sin(1/x)' }).click();
    const nSlider2 = fig.locator('input[type=range]').nth(0);
    const deltaSlider = fig.locator('input[type=range]').nth(1);
    await slide(deltaSlider, 0.04);
    await slide(nSlider2, 120);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-2b:sin1x-strip']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-9-2a"], .step[data-fig="fig-9-2b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-9-2a:rationals-cover',
      'fig-9-2a:cantor-shrink',
      'fig-9-2a:segment-thin',
      'fig-9-2b:graph-shrink',
      'fig-9-2b:sin1x-strip',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-9.2-def',
      'Q-9.2-which',
      'Q-9.2-diag',
      'Q-9.2-cantor',
      'Q-9.2-uncountable',
      'Q-9.2-rationals',
      'Q-9.2-union-rank',
      'Q-9.2-union-eps',
      'Q-9.2-line-graph',
      'Q-9.2-compact',
      'Q-9.2-graph-rank',
      'Q-9.2-sine',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-9-2-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['measure-and-content-def', 'countable-unions-and-cantor', 'compact-and-graphs']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
