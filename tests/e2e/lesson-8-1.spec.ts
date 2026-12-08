import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-1/';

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

test.describe('lesson 8.1: functions of bounded variation', () => {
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

  test('fig-8-1a: refining sin ticks sin-exact; peak partition of x sin(π/2x) ticks xsin-grow', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-1a');
    const slider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-8-1a:sin-exact']).toBeFalsy();
    await slide(slider, 4);
    await expect(fig.locator('[data-readout="vsum"]')).toContainText('4');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-1a:sin-exact']).toBeTruthy();

    await fig.getByRole('button', { name: 'x sin(π/2x)' }).click();
    await fig.getByRole('button', { name: 'חלוקת שיאים' }).click();
    await slide(slider, 30);
    await expect(fig.locator('[data-readout="exact"]')).toContainText('∞');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-1a:xsin-grow']).toBeTruthy();

    await fig.getByRole('button', { name: 'x² sin(1/x)' }).click();
    await slide(slider, 50);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-1a:x2sin-bound']).toBeTruthy();
  });

  test('fig-8-1b: Jordan decomposition presets tick jordan-sin and jordan-sqrt', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-1b');
    await fig.getByRole('button', { name: 'sin x' }).click();
    await expect(fig.locator('[data-readout="jordan"]')).toContainText('4');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-1b:jordan-sin']).toBeTruthy();

    await fig.getByRole('button', { name: '√x' }).click();
    await expect(fig.locator('[data-readout="jordan"]')).toContainText('0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-1b:jordan-sqrt']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-1a"], .step[data-fig="fig-8-1b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-8-1a:sin-exact',
      'fig-8-1a:xsin-grow',
      'fig-8-1a:x2sin-bound',
      'fig-8-1b:jordan-sin',
      'fig-8-1b:jordan-sqrt',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.1-def',
      'Q-8.1-neg',
      'Q-8.1-sin',
      'Q-8.1-cubic',
      'Q-8.1-sqrt',
      'Q-8.1-jump',
      'Q-8.1-continuous',
      'Q-8.1-which',
      'Q-8.1-lip-proof',
      'Q-8.1-jordan',
      'Q-8.1-jordan-cos',
      'Q-8.1-countable',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-1-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['variation-def', 'bv-families', 'jordan-decomposition']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
