import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/9-4/';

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

test.describe('lesson 9.4: integration over sets and volume', () => {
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

  test('fig-9-4a: refining disc, triangle, and rationals ticks all 3 tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-4a');
    const slider = fig.locator('input[type=range]').first();

    expect((await progress(page))?.tasks?.['fig-9-4a:disc-refine']).toBeFalsy();
    await slide(slider, 28);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-4a:disc-refine']).toBeTruthy();

    await fig.getByRole('button', { name: 'משולש' }).click();
    await slide(slider, 12);
    await expect(fig.locator('[data-readout="exact"]')).toContainText('0.5');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-4a:tri-squeeze']).toBeTruthy();

    await fig.getByRole('button', { name: 'ℚ² ∩ [0,1]²' }).click();
    await slide(slider, 10);
    await expect(fig.locator('[data-readout="exact"]')).toContainText('אין נפח');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-4a:rationals-stuck']).toBeTruthy();
  });

  test('fig-9-4b: enlarging enclosing box and separating D tick both tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-4b');
    const sliders = fig.locator('input[type=range]');
    const boxSlider = sliders.nth(0);
    const dxSlider = sliders.nth(1);

    expect((await progress(page))?.tasks?.['fig-9-4b:box-invariant']).toBeFalsy();
    await slide(boxSlider, 1.5);
    await expect(fig.locator('[data-readout="box"]')).toContainText('0.2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-4b:box-invariant']).toBeTruthy();

    expect((await progress(page))?.tasks?.['fig-9-4b:disjoint-add']).toBeFalsy();
    await slide(dxSlider, 0.42);
    await expect(fig.locator('[data-readout="additivity"]')).toContainText('0.4');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-4b:disjoint-add']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-9-4a"], .step[data-fig="fig-9-4b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-9-4a:disc-refine',
      'fig-9-4a:tri-squeeze',
      'fig-9-4a:rationals-stuck',
      'fig-9-4b:box-invariant',
      'fig-9-4b:disjoint-add',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 10 questions, 6 worked examples start closed, all anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-9.4-def',
      'Q-9.4-indicator-disc',
      'Q-9.4-L-shape',
      'Q-9.4-tri-lower',
      'Q-9.4-has-volume',
      'Q-9.4-measure-zero-volume',
      'Q-9.4-union',
      'Q-9.4-volume-zero',
      'Q-9.4-Q2',
      'Q-9.4-open',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-9-4-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of [
      'integral-over-sets',
      'jordan-volume-criterion',
      'integral-properties',
      'nonmeasurable-sets',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
