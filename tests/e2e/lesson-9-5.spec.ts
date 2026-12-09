import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/9-5/';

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

test.describe('lesson 9.5: Fubini theorem', () => {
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

  test('fig-9-5a: swapping slice order, sliding x₀, and checking parabola tick all 3 tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-5a');
    const slider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-9-5a:swap-to-dydx']).toBeFalsy();

    await fig.getByRole('button', { name: /חיתוך אנכי/ }).click();
    await expect(fig.locator('[data-readout="total"]')).toContainText('0.3161');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-5a:swap-to-dydx']).toBeTruthy();

    await slide(slider, 0.76);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-5a:slide-triangle']).toBeTruthy();

    await fig.getByRole('button', { name: /x \+ 2y/ }).click();
    await fig.getByRole('button', { name: /חיתוך אופקי/ }).click();
    await expect(fig.locator('[data-readout="total"]')).toContainText('13/60');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-5a:parabola-both']).toBeTruthy();
  });

  test('fig-9-5b: shrinking δ on unbounded and badslice presets ticks both tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-5b');
    const slider = fig.locator('input[type=range]').first();

    await slide(slider, 0.04);
    await expect(fig.locator('[data-readout="bound"]')).toContainText('625');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-5b:unbounded-small-delta']).toBeTruthy();

    await fig.getByRole('button', { name: /חתך רע/ }).click();
    await slide(slider, 0.05);
    await expect(fig.locator('[data-readout="bound"]')).toContainText('0.1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-5b:inspect-badslice']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-9-5a"], .step[data-fig="fig-9-5b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-9-5a:swap-to-dydx',
      'fig-9-5a:slide-triangle',
      'fig-9-5a:parabola-both',
      'fig-9-5b:unbounded-small-delta',
      'fig-9-5b:inspect-badslice',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 11 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-9.5-statement',
      'Q-9.5-box',
      'Q-9.5-triangle',
      'Q-9.5-swap-bounds',
      'Q-9.5-ex2',
      'Q-9.5-cone',
      'Q-9.5-counter',
      'Q-9.5-counter-why',
      'Q-9.5-inner-missing',
      'Q-9.5-iterated-equal',
      'Q-9.5-rank',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-9-5-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['fubini-theorem-proof', 'domains-and-order-swap', 'fubini-counterexamples']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
