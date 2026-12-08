import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-4/';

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

test.describe('lesson 8.4: conservative fields and potential functions', () => {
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

  test('fig-8-4a: moving c2 in conservative keeps diff 0 and ticks conservative-same; rotational ticks rotational-diff', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-4a');
    const r = fig.locator('input[type=range]');
    expect((await progress(page))?.tasks?.['fig-8-4a:conservative-same']).toBeFalsy();
    await slide(r.nth(0), 0.4);
    await expect(fig.locator('[data-readout="diff"]')).toContainText('0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-4a:conservative-same']).toBeTruthy();

    await fig.getByRole('button', { name: '(−y, x)', exact: true }).click();
    await slide(r.nth(0), 0.2);
    await expect(fig.locator('[data-readout="curl"]')).toContainText('2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-4a:rotational-diff']).toBeTruthy();
  });

  test('fig-8-4b: sweeping c2 across origin in angle field jumps diff from 2π to 0 and ticks angle-jump', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-4b');
    const r = fig.locator('input[type=range]');
    await expect(fig.locator('[data-readout="diff"]')).toContainText('2π');
    expect((await progress(page))?.tasks?.['fig-8-4b:angle-jump']).toBeFalsy();
    await slide(r.nth(0), 1.6);
    await expect(fig.locator('[data-readout="diff"]')).toContainText('0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-4b:angle-jump']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-4a"], .step[data-fig="fig-8-4b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-8-4a:conservative-same', 'fig-8-4a:rotational-diff', 'fig-8-4b:angle-jump', 'fig-8-4b:angle-slit']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 11 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.4-ftc', 'Q-8.4-potential', 'Q-8.4-which', 'Q-8.4-angle-r5', 'Q-8.4-exp', 'Q-8.4-3d',
      'Q-8.4-necessary', 'Q-8.4-closed', 'Q-8.4-angle', 'Q-8.4-construct', 'Q-8.4-slit',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-4-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['potential-and-ftc', 'conservative-equiv', 'crossed-partials-and-angle']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
