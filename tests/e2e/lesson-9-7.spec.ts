import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/9-7/';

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

test.describe('lesson 9.7: Sard theorem and partitions of unity', () => {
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

  test('fig-9-7a: shrinking s at fold critical point, switching to regular point, and switching to cusp tick all 3 tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-7a');
    const slider = fig.locator('input[type=range]').first();

    expect((await progress(page))?.tasks?.['fig-9-7a:shrink-fold']).toBeFalsy();
    await slide(slider, 0.1);
    await expect(fig.locator('[data-readout="ratio"]')).toContainText('0.025');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-7a:shrink-fold']).toBeTruthy();

    await fig.getByRole('button', { name: 'נקודה רגולרית' }).click();
    await expect(fig.locator('[data-readout="ratio"]')).toContainText('1.2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-7a:compare-regular']).toBeTruthy();

    await fig.getByRole('button', { name: '(x³ − xy, y)' }).click();
    await expect(fig.locator('[data-readout="map"]')).toContainText('4v³ = 27u²');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-7a:try-cusp']).toBeTruthy();
  });

  test('fig-9-7b: comparing corner bump and verifying partition of unity sum tick both tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-9-7b');

    expect((await progress(page))?.tasks?.['fig-9-7b:compare-corner']).toBeFalsy();
    await fig.getByRole('button', { name: /max\(0, 1 − t²\)/ }).click();
    await expect(fig.locator('[data-readout="corner-info"]')).toContainText('−2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-7b:compare-corner']).toBeTruthy();

    await fig.getByRole('button', { name: 'חלוקת יחידה η_k' }).click();
    const slider = fig.locator('input[type=range]').first();
    await slide(slider, 1.8);
    await expect(fig.locator('[data-readout="sum"]')).toContainText('= 1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-9-7b:verify-pou']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-9-7a"], .step[data-fig="fig-9-7b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-9-7a:shrink-fold',
      'fig-9-7a:compare-regular',
      'fig-9-7a:try-cusp',
      'fig-9-7b:compare-corner',
      'fig-9-7b:verify-pou',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 30 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-9.7-crit-value-def',
      'Q-9.7-count-values',
      'Q-9.7-fold',
      'Q-9.7-points-vs-values',
      'Q-9.7-thin-image',
      'Q-9.7-why-thin',
      'Q-9.7-dense-regular',
      'Q-9.7-curve-image',
      'Q-9.7-sard-rank',
      'Q-9.7-cusp',
      'Q-9.7-phi-derivs',
      'Q-9.7-poly-degree',
      'Q-9.7-taylor',
      'Q-9.7-bump-max',
      'Q-9.7-box-bump',
      'Q-9.7-pou-def',
      'Q-9.7-locally-finite',
      'Q-9.7-two-sets',
      'Q-9.7-finite-partition',
      'Q-9.7-phi-rank',
      'Q-9.7-pou-rank',
      'Q-9.7-distance',
      'Q-9.7-zero-set-closed',
      'Q-9.7-coefficients',
      'Q-9.7-zero-set-rank',
      'Q-9.7-cantor-zero',
      'Q-9.7-crit-general',
      'Q-9.7-crit-values-r3r2',
      'Q-9.7-extend-rank',
      'Q-9.7-no-interior',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-9-7-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['sard-same-dim', 'sard-general-dim', 'bump-functions', 'partition-of-unity', 'smooth-zero-set']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
