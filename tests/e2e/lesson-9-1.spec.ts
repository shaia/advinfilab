import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/9-1/';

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

test.describe('lesson 9.1: boxes, partitions and Darboux sums', () => {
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

  test('fig-9-1a: refining xy, inspecting 4-box spike sharing, and checking Dirichlet tick all 3 tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-1a');
    const nx = fig.locator('input[type=range]').nth(0);
    const ny = fig.locator('input[type=range]').nth(1);

    expect((await progress(page))?.tasks?.['fig-9-1a:xy-gap']).toBeFalsy();
    await slide(nx, 5);
    await slide(ny, 5);
    await expect(fig.locator('[data-readout="sums"]')).toContainText('0.2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-1a:xy-gap']).toBeTruthy();

    await fig.getByRole('button', { name: '1(½,½)' }).click();
    await slide(nx, 4);
    await slide(ny, 4);
    await expect(fig.locator('[data-readout="info"]')).toContainText('4');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-1a:spike-four']).toBeTruthy();

    await fig.getByRole('button', { name: 'χℚ²' }).click();
    await slide(nx, 8);
    await slide(ny, 8);
    await expect(fig.locator('[data-readout="sums"]')).toContainText('1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-1a:dirichlet-stuck']).toBeTruthy();
  });

  test('fig-9-1b: non-nested partitions and refining bowl tick both tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-1b');
    const n2 = fig.locator('input[type=range]').nth(2);
    const m2 = fig.locator('input[type=range]').nth(3);

    expect((await progress(page))?.tasks?.['fig-9-1b:non-nested']).toBeFalsy();
    await slide(n2, 3);
    await slide(m2, 3);
    await expect(fig.locator('[data-readout="refine-info"]')).toContainText('אף חלוקה אינה מעדנת את השנייה');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-1b:non-nested']).toBeTruthy();

    await fig.getByRole('button', { name: '(x − ½)² + y' }).click();
    await slide(n2, 8);
    await slide(m2, 8);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-1b:refine-bowl']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-9-1a"], .step[data-fig="fig-9-1b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-9-1a:xy-gap',
      'fig-9-1a:spike-four',
      'fig-9-1a:dirichlet-stuck',
      'fig-9-1b:non-nested',
      'fig-9-1b:refine-bowl',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 13 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-9.1-subboxes',
      'Q-9.1-box-volume',
      'Q-9.1-upper-sum',
      'Q-9.1-defs',
      'Q-9.1-refine-chain',
      'Q-9.1-refine-any',
      'Q-9.1-lower-le-upper',
      'Q-9.1-xy-sums',
      'Q-9.1-xy-n',
      'Q-9.1-dirichlet',
      'Q-9.1-point',
      'Q-9.1-criterion',
      'Q-9.1-unbounded',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-9-1-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['boxes-and-partitions', 'darboux-sums-and-refinement', 'riemann-criterion']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
