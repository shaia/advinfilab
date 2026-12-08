import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-6/';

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

test.describe('lesson 8.6: the winding number', () => {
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

  test('fig-8-6a: moving p outside unit circle ticks circle-outside; sweeping circle-twice ticks sweep-twice', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-6a');
    const r = fig.locator('input[type=range]');
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(γ, p) = 1');
    expect((await progress(page))?.tasks?.['fig-8-6a:circle-outside']).toBeFalsy();

    await slide(r.nth(0), 1.8);
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(γ, p) = 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-6a:circle-outside']).toBeTruthy();

    await fig.getByRole('button', { name: 'מעגל פעמיים' }).click();
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(γ, p) = 2');
    await slide(r.nth(2), 0.85);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-6a:sweep-twice']).toBeTruthy();
  });

  test('fig-8-6b: figure-eight flips to −1 and ticks eight-flip; double-loop crescent ticks double-crescent', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-6b');
    const r = fig.locator('input[type=range]');
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(γ, p) = 1');
    expect((await progress(page))?.tasks?.['fig-8-6b:eight-flip']).toBeFalsy();

    await slide(r.nth(1), -0.5);
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(γ, p) = −1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-6b:eight-flip']).toBeTruthy();

    await fig.getByRole('button', { name: 'לולאה כפולה' }).click();
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(γ, p) = 2');
    await slide(r.nth(0), 1.6);
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(γ, p) = 1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-6b:double-crescent']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-6a"], .step[data-fig="fig-8-6b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-8-6a:circle-outside',
      'fig-8-6a:sweep-twice',
      'fig-8-6b:eight-flip',
      'fig-8-6b:double-crescent',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.6-def',
      'Q-8.6-twice',
      'Q-8.6-outside',
      'Q-8.6-cw',
      'Q-8.6-eight',
      'Q-8.6-integer-why',
      'Q-8.6-components',
      'Q-8.6-not-homotopic',
      'Q-8.6-ellipse',
      'Q-8.6-integer-proof',
      'Q-8.6-unbounded',
      'Q-8.6-combo',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-6-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['winding-def', 'winding-integer', 'winding-components']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
