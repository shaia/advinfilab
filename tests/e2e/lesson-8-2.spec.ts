import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-2/';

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

test.describe('lesson 8.2: curves and arc length', () => {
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

  test('fig-8-2a: refining N ticks refine-circle; switching to l1 ticks compare-l1 and reads 8', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-2a');
    const slider = fig.locator('input[type=range]').first();
    expect((await progress(page))?.tasks?.['fig-8-2a:refine-circle']).toBeFalsy();
    await slide(slider, 28);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-2a:refine-circle']).toBeTruthy();

    await fig.getByRole('button', { name: /נורמה ‖·‖₁/ }).click();
    await expect(fig.locator('[data-readout="polygon"]')).toContainText('8');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-2a:compare-l1']).toBeTruthy();
  });

  test('fig-8-2b: arc-length toggle ticks arclength-dots; selecting cusp ticks cusp-zero', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-2b');
    await fig.getByRole('button', { name: /אורך קשת s/ }).click();
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-2b:arclength-dots']).toBeTruthy();

    await fig.getByRole('button', { name: 'חוד' }).click();
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-2b:cusp-zero']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-2a"], .step[data-fig="fig-8-2b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-8-2a:refine-circle',
      'fig-8-2a:compare-l1',
      'fig-8-2a:nonrect-diverge',
      'fig-8-2b:arclength-dots',
      'fig-8-2b:cusp-zero',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.2-cusp',
      'Q-8.2-simple-closed',
      'Q-8.2-helix',
      'Q-8.2-corner',
      'Q-8.2-cycloid',
      'Q-8.2-graph',
      'Q-8.2-sup',
      'Q-8.2-nonrect',
      'Q-8.2-norm1',
      'Q-8.2-rect-proof',
      'Q-8.2-arclength',
      'Q-8.2-arclength-c1',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-2-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['curve-vs-image', 'arc-length-def', 'arc-length-param']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
