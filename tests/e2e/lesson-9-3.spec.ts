import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/9-3/';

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

test.describe("lesson 9.3: Lebesgue's criterion for Riemann integrability", () => {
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

  test('fig-9-3a: parabola, spike center, and Thomae comparison tick all 3 guided tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-3a');
    const deltaSlider = fig.locator('input[type=range]').first();

    expect((await progress(page))?.tasks?.['fig-9-3a:parabola-osc']).toBeFalsy();
    await fig.getByRole('button', { name: 'על הפרבולה (0.5, 0.25)' }).click();
    await slide(deltaSlider, 0.04);
    await expect(fig.locator('[data-readout="osc"]')).toContainText('1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-3a:parabola-osc']).toBeTruthy();

    await fig.getByRole('button', { name: 'קפיצה בנקודה' }).click();
    await fig.getByRole('button', { name: 'מרכז (0.5, 0.5)' }).click();
    await expect(fig.locator('[data-readout="osc"]')).toContainText('1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-3a:spike-center']).toBeTruthy();

    await fig.getByRole('button', { name: 'רימן t(x)' }).click();
    await fig.getByRole('button', { name: 'רציונלי x = ½' }).click();
    await expect(fig.locator('[data-readout="osc"]')).toContainText('0.5');
    await fig.getByRole('button', { name: 'אי-רציונלי x = √2/2' }).click();
    await expect(fig.locator('[data-readout="osc"]')).toContainText('0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-3a:thomae-compare']).toBeTruthy();
  });

  test('fig-9-3b: Thomae shrinks U − L and Dirichlet stays stuck at 1', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-3b');
    const nSlider = fig.locator('input[type=range]').nth(0);
    const epsSlider = fig.locator('input[type=range]').nth(1);

    await fig.getByRole('button', { name: 'רימן t(x)' }).click();
    await slide(epsSlider, 0.2);
    await slide(nSlider, 35);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-3b:thomae-shrink']).toBeTruthy();

    await fig.getByRole('button', { name: 'דיריכלה' }).click();
    await slide(nSlider, 25);
    await expect(fig.locator('[data-readout="diff"]')).toContainText('1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-3b:dirichlet-stuck']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-9-3a"], .step[data-fig="fig-9-3b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-9-3a:parabola-osc',
      'fig-9-3a:spike-center',
      'fig-9-3a:thomae-compare',
      'fig-9-3b:thomae-shrink',
      'fig-9-3b:dirichlet-stuck',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-9.3-osc-def',
      'Q-9.3-osc-jump',
      'Q-9.3-osc-cont',
      'Q-9.3-statement',
      'Q-9.3-osc-thomae',
      'Q-9.3-B-eps',
      'Q-9.3-apply',
      'Q-9.3-countable-change',
      'Q-9.3-thomae',
      'Q-9.3-proof-rank',
      'Q-9.3-abs',
      'Q-9.3-diag-rational',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-9-3-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['oscillation-and-continuity', 'lebesgue-theorem-proof', 'lebesgue-applications']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
