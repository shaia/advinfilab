import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/6-3/';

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

// QuadraticForm's range inputs, in order (src/sims/QuadraticForm.tsx): a, b, c, θ.
const sliders = (fig: Locator) => {
  const r = fig.locator('input[type=range]');
  return { a: r.nth(0), b: r.nth(1), c: r.nth(2), theta: r.nth(3) };
};
const button = (fig: Locator, name: string) => fig.getByRole('button', { name, exact: true }).click();

test.describe('lesson 6.3: quadratic forms and the Hessian matrix', () => {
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

  test('raising |b| while keeping a, c > 0 breaks positive-definiteness and ticks break-pd', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-3a');
    const s = sliders(fig);
    await expect(fig.locator('[data-readout="class"]')).toContainText('חיובית מוגדרת');
    await expect(fig.locator('[data-readout="eigs"]')).toContainText('λ_min = 2');
    expect((await progress(page))?.tasks?.['fig-6-3a:break-pd']).toBeFalsy();
    await slide(s.b, 3.25);
    await expect(fig.locator('[data-readout="class"]')).toContainText('לא מוגדרת');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-3a:break-pd']).toBeTruthy();
  });

  test('building a negative-definite matrix ticks make-nd, and rotating θ to λ_min ticks find-lmin', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-3a');
    const s = sliders(fig);
    // Find θ achieving λ_min = 2 on [[3,1],[1,3]] (at 3π/4 ≈ 2.36)
    expect((await progress(page))?.tasks?.['fig-6-3a:find-lmin']).toBeFalsy();
    await slide(s.theta, 2.36);
    await expect(fig.locator('[data-readout="val"]')).toContainText('2');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-3a:find-lmin']).toBeTruthy();

    // Negative definite via preset
    expect((await progress(page))?.tasks?.['fig-6-3a:make-nd']).toBeFalsy();
    await button(fig, 'שלילית מוגדרת');
    await expect(fig.locator('[data-readout="class"]')).toContainText('שלילית מוגדרת');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-3a:make-nd']).toBeTruthy();
  });

  test('second figure shows diag(0,-1) counterexample and ticks its semidefinite tasks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-3b');
    const s = sliders(fig);
    await expect(fig.locator('[data-readout="invariants"]')).toContainText('Δ₁ = 0');
    await expect(fig.locator('[data-readout="invariants"]')).toContainText('Δ₂ = 0');
    await expect(fig.locator('[data-readout="class"]')).toContainText('שלילית חצי מוגדרת');
    await slide(s.c, -2);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-3b:zero-minors-nsd']).toBeTruthy();

    await button(fig, 'חיובית חצי מוגדרת');
    await expect(fig.locator('[data-readout="class"]')).toContainText('חיובית חצי מוגדרת');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-3b:psd-boundary']).toBeTruthy();
  });

  test('a text step drives the figure: the third Explore step shows [[1,2],[2,1]]', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-6-3a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-6-3a"]').nth(2);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="form"]')).toContainText('x² + 4xy + y²');
    await expect(fig.locator('[data-readout="class"]')).toContainText('לא מוגדרת');
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-6-3a"], .step[data-fig="fig-6-3b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-6-3a:break-pd',
      'fig-6-3a:make-nd',
      'fig-6-3a:find-lmin',
      'fig-6-3b:zero-minors-nsd',
      'fig-6-3b:psd-boundary',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('the Check has all twelve bank questions, and worked solutions stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-6.3-def',
      'Q-6.3-entries',
      'Q-6.3-2x2',
      'Q-6.3-lambda',
      'Q-6.3-semi-multi',
      'Q-6.3-diagonal',
      'Q-6.3-negdef',
      'Q-6.3-semi-sylv',
      'Q-6.3-proof',
      'Q-6.3-threshold',
      'Q-6.3-inf',
      'Q-6.3-norms',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-6-3-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('the anchors other pages link to exist, and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'classification-types',
      'eigenvalues-classification',
      'diagonal-vs-eigenvalues',
      'compactness-bound',
      'bound-any-norm',
      'sylvester-all-minors',
      'sylvester-negative',
      'sylvester-semi-fails',
      'perturbation-stability',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    const labels = await page.locator('strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה וטענה|הגדרה|למה|טענה|משפט|מסקנה) 6\.3\.(\d+[א-ת]?)(?: \([^)]*\))?\.$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
  });
});
