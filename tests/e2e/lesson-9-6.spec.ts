import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/9-6/';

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

test.describe('lesson 9.6: change of variables', () => {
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

  test('fig-9-6a: shrinking h, growing r0, and switching to reflect tick all 3 tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-6a');
    const sliders = fig.locator('input[type=range]');
    const hSlider = sliders.nth(0);
    const u0Slider = sliders.nth(1);

    expect((await progress(page))?.tasks?.['fig-9-6a:polar-shrink']).toBeFalsy();
    await slide(hSlider, 0.1);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-6a:polar-shrink']).toBeTruthy();

    await slide(u0Slider, 1.3);
    await expect(fig.locator('[data-readout="det"]')).toContainText('1.3');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-6a:polar-radius']).toBeTruthy();

    await fig.getByRole('button', { name: 'שיקוף (v, 2u)' }).click();
    await expect(fig.locator('[data-readout="det"]')).toContainText('−2');
    await expect(fig.locator('[data-readout="ratio"]')).toContainText('2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-6a:reflect-abs']).toBeTruthy();
  });

  test('fig-9-6b: approaching pole and switching to cylindrical tick both tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-6b');
    const rSlider = fig.locator('input[type=range]').nth(0);
    const phiSlider = fig.locator('input[type=range]').nth(1);

    expect((await progress(page))?.tasks?.['fig-9-6b:spherical-pole']).toBeFalsy();
    await slide(phiSlider, 0.2);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-6b:spherical-pole']).toBeTruthy();

    await fig.getByRole('button', { name: 'גליליות (r, θ, z)' }).click();
    await slide(rSlider, 1.3);
    await expect(fig.locator('[data-readout="jac"]')).toContainText('1.3');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-6b:switch-cylindrical']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-9-6a"], .step[data-fig="fig-9-6b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-9-6a:polar-shrink',
      'fig-9-6a:reflect-abs',
      'fig-9-6a:polar-radius',
      'fig-9-6b:spherical-pole',
      'fig-9-6b:switch-cylindrical',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-9.6-statement',
      'Q-9.6-linear',
      'Q-9.6-polar-factor',
      'Q-9.6-gauss',
      'Q-9.6-spherical',
      'Q-9.6-diamond',
      'Q-9.6-boundary',
      'Q-9.6-ball',
      'Q-9.6-paraboloid',
      'Q-9.6-cone-vs-paraboloid',
      'Q-9.6-ellipsoid',
      'Q-9.6-rank',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-9-6-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['linear-and-jacobian', 'change-of-variables-theorem', 'polar-cylindrical-spherical']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
