import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/6-4/';

/** Set a range input as a student would: the value, then an input event. */
const slide = (s: Locator, v: number) =>
  s.evaluate((el: HTMLInputElement, value) => {
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);

/** Bring a figure into view, wait for its island, stop text steps from driving it, and reset it. */
async function ready(page: Page, fig: string) {
  const f = page.locator(`#${fig}`);
  await f.scrollIntoViewIfNeeded();
  await hydrated(f.locator('canvas'));
  await freezeSteps(page);
  await f.getByRole('button', { name: 'איפוס' }).click();
  return f;
}

// HessianClassify's range inputs, in order (src/sims/HessianClassify.tsx): window radius ρ, slice angle θ.
const sliders = (fig: Locator) => {
  const r = fig.locator('input[type=range]');
  return { rho: r.nth(0), theta: r.nth(1) };
};
const button = (fig: Locator, name: string) => fig.getByRole('button', { name, exact: true }).click();

test.describe('lesson 6.4: classifying critical points by the Hessian', () => {
  test('the figure draws, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const canvases = page.locator('.sim-stage canvas');
    await expect(canvases).toHaveCount(1);
    const c = canvases.first();
    await c.scrollIntoViewIfNeeded();
    await expect(c).toHaveCSS('direction', 'ltr');
    await expect.poll(() => inked(c)).toBeGreaterThan(200);
  });

  test('x² + y² + x³: negative at ρ = 1.5, quadratic dominates at ρ = 0.25 and ticks zoom-pd', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-4a');
    const s = sliders(fig);
    await expect(fig.locator('[data-readout="hessian"]')).toContainText('חיובית מוגדרת');
    await expect(fig.locator('[data-readout="slice"]')).toContainText('f(−ρu) = −1.13');
    expect((await progress(page))?.tasks?.['fig-6-4a:zoom-pd']).toBeFalsy();
    await slide(s.rho, 0.25);
    await expect(fig.locator('[data-readout="slice"]')).toContainText('ρ = 0.25');
    await expect(fig.locator('[data-readout="slice"]')).toContainText('f(−ρu) = 0.0469');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-4a:zoom-pd']).toBeTruthy();
  });

  test('x² − y² + x³: indefinite saddle, rotating θ to 90° gives negative curvature and ticks saddle-neg', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-4a');
    const s = sliders(fig);
    await button(fig, 'x² − y² + x³');
    await expect(fig.locator('[data-readout="hessian"]')).toContainText('לא מוגדרת');
    await expect(fig.locator('[data-readout="slice"]')).toContainText('uᵀHu = 2');
    expect((await progress(page))?.tasks?.['fig-6-4a:saddle-neg']).toBeFalsy();
    await slide(s.theta, 90);
    await expect(fig.locator('[data-readout="slice"]')).toContainText('uᵀHu = −2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-4a:saddle-neg']).toBeTruthy();
  });

  test('semidefinite presets share diag(2, 0), vanish quadratically at θ = 90° (ticks semi-null), and have different types', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-4a');
    const s = sliders(fig);
    await button(fig, 'x² + y⁴');
    await expect(fig.locator('[data-readout="hessian"]')).toContainText('חיובית חצי מוגדרת');
    await expect(fig.locator('[data-readout="hessian"]')).toContainText('det H = 0');
    await expect(fig.locator('[data-readout="verdict"]')).toContainText('מינימום מקומי ממש');
    expect((await progress(page))?.tasks?.['fig-6-4a:semi-null']).toBeFalsy();
    await slide(s.theta, 90);
    await expect(fig.locator('[data-readout="slice"]')).toContainText('uᵀHu = 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-4a:semi-null']).toBeTruthy();
    await button(fig, 'x² − y⁴');
    await expect(fig.locator('[data-readout="hessian"]')).toContainText('det H = 0');
    await expect(fig.locator('[data-readout="verdict"]')).toContainText('נקודת אוכף');
    await button(fig, 'x² + y³');
    await expect(fig.locator('[data-readout="hessian"]')).toContainText('det H = 0');
    await expect(fig.locator('[data-readout="verdict"]')).toContainText('נקודת אוכף');
  });

  test('a text step drives the figure: the second Explore step shows x² − y² + x³', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-6-4a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-6-4a"]').nth(1);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="preset"]')).toContainText('x² − y² + x³');
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-6-4a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-6-4a:zoom-pd', 'fig-6-4a:saddle-neg', 'fig-6-4a:semi-null']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('the Check has all eleven bank questions, and six worked solutions stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-6.4-statement',
      'Q-6.4-class1',
      'Q-6.4-cubic',
      'Q-6.4-quartic',
      'Q-6.4-proof',
      'Q-6.4-semi-multi',
      'Q-6.4-semi-claim',
      'Q-6.4-continuity',
      'Q-6.4-necessary',
      'Q-6.4-3var',
      'Q-6.4-3var-semi',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-6-4-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('the anchors other pages link to exist, and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'critical-first',
      'openness-pd',
      'second-derivative-test',
      'how-to-classify',
      'necessary-second',
      'semidefinite',
      'when-inconclusive',
      'local-vs-global',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    const labels = await page.locator('strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה וטענה|הגדרה|למה|טענה|משפט|מסקנה) 6\.4\.(\d+[א-ת]?)(?: \([^)]*\))?\.$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7']);
  });
});
