import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/8-7/';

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

test.describe('lesson 8.7: continuous angle function and fundamental theorem of algebra', () => {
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

  test('fig-8-7a: sweeping double-circle ticks unwrap-double; epicycle ticks leash-epicycle; broken-leash ticks leash-broken', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-7a');
    const r = fig.locator('input[type=range]').first();

    expect((await progress(page))?.tasks?.['fig-8-7a:unwrap-double']).toBeFalsy();
    await slide(r, 0.85);
    await expect(fig.locator('[data-readout="angle"]')).toContainText('Ind(γ, 0) = 2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-7a:unwrap-double']).toBeTruthy();

    await fig.getByRole('button', { name: 'אפיציקל (רצועה קצרה)' }).click();
    await slide(r, 0.5);
    await expect(fig.locator('[data-readout="leash"]')).toContainText('0.5');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-7a:leash-epicycle']).toBeTruthy();

    await fig.getByRole('button', { name: 'רצועה ארוכה מדי (1.5)' }).click();
    await slide(r, 0.5);
    await expect(fig.locator('[data-readout="leash"]')).toContainText('1.5');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-7a:leash-broken']).toBeTruthy();
  });

  test('fig-8-7b: raising R past √2 on z³ − 2z jumps Ind from 1 to 3; z² + 3z + 1 sweeps 0 → 2', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-8-7b');
    const r = fig.locator('input[type=range]').first();

    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(q ∘ γR, 0) = 1');
    await expect(fig.locator('[data-readout="winding"] sub')).toHaveText('R');
    expect((await progress(page))?.tasks?.['fig-8-7b:fta-jump-cubic']).toBeFalsy();
    await slide(r, 2.0);
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(q ∘ γR, 0) = 3');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-7b:fta-jump-cubic']).toBeTruthy();

    await fig.getByRole('button', { name: 'z² + 3z + 1' }).click();
    await slide(r, 0.2);
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(q ∘ γR, 0) = 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-7b:fta-shrink-zero']).toBeTruthy();

    await slide(r, 3.8);
    await expect(fig.locator('[data-readout="winding"]')).toContainText('Ind(q ∘ γR, 0) = 2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-8-7b:fta-two-jumps']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-8-7a"], .step[data-fig="fig-8-7b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-8-7a:unwrap-double',
      'fig-8-7a:leash-epicycle',
      'fig-8-7a:leash-broken',
      'fig-8-7b:fta-jump-cubic',
      'fig-8-7b:fta-two-jumps',
      'fig-8-7b:fta-shrink-zero',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 16 questions, 6 worked examples start closed, all 5 anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-8.7-angle-def',
      'Q-8.7-angle-square',
      'Q-8.7-leash-statement',
      'Q-8.7-large-circle',
      'Q-8.7-angle-unique',
      'Q-8.7-angle-agrees',
      'Q-8.7-epicycle',
      'Q-8.7-leash-conditions',
      'Q-8.7-small-circle',
      'Q-8.7-degree-role',
      'Q-8.7-fta-homotopy',
      'Q-8.7-angle-proof',
      'Q-8.7-leash-nonstrict',
      'Q-8.7-homotopy-proof',
      'Q-8.7-three-radii',
      'Q-8.7-fta-proof',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-8-7-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['continuous-angle', 'angle-uniqueness', 'leash-lemma', 'fta-statement', 'fta-proof']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
