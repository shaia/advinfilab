import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/6-1/';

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

// TaylorSurface's range inputs, in order (src/sims/TaylorSurface.tsx): h₁, h₂.
const sliders = (fig: Locator) => {
  const r = fig.locator('input[type=range]');
  return { h1: r.nth(0), h2: r.nth(1) };
};
const button = (fig: Locator, name: string) => fig.getByRole('button', { name, exact: true }).click();

test.describe('lesson 6.1: Taylor theorem in several variables', () => {
  test('the figure draws, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const canvases = page.locator('.sim-stage canvas');
    await expect(canvases).toHaveCount(1);
    const c = canvases.first();
    await c.scrollIntoViewIfNeeded();
    await expect(c).toHaveCSS('direction', 'ltr');
    await expect.poll(() => inked(c)).toBeGreaterThan(200);
  });

  test('eˣ cos y: enabling P₂ and moving off the diagonal ticks p2-beats-p1, and (0.1, −0.2) gives 1.085', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-1a');
    const s = sliders(fig);
    await expect(fig.locator('[data-readout="preset"]')).toContainText('eˣ cos y');
    expect((await progress(page))?.tasks?.['fig-6-1a:p2-beats-p1']).toBeFalsy();
    await button(fig, 'P₂');
    await slide(s.h1, 0.4);
    await slide(s.h2, 0);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-1a:p2-beats-p1']).toBeTruthy();
    await slide(s.h1, 0.1);
    await slide(s.h2, -0.2);
    await expect(fig.locator('[data-readout="step"]')).toContainText('1.085');
  });

  test('eˣ sin y: shrinking h so cubic Lagrange bound < 0.01 ticks small-error', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-1a');
    const s = sliders(fig);
    await button(fig, 'eˣ sin y');
    await button(fig, 'P₂');
    expect((await progress(page))?.tasks?.['fig-6-1a:small-error']).toBeFalsy();
    await slide(s.h1, 0.1);
    await slide(s.h2, 0.2);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-1a:small-error']).toBeTruthy();
  });

  test('ln(1 + x + 2y): approaching the boundary shifts θ₁ > 0.4 (ticks lagrange-shift) and crossing exits domain', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-1a');
    const s = sliders(fig);
    await button(fig, 'ln(1 + x + 2y)');
    expect((await progress(page))?.tasks?.['fig-6-1a:lagrange-shift']).toBeFalsy();
    await slide(s.h1, -0.2);
    await slide(s.h2, -0.2);
    await expect(fig.locator('[data-readout="lagrange"]')).toContainText('θ₁ = 0.409');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-1a:lagrange-shift']).toBeTruthy();
    await slide(s.h1, -0.4);
    await slide(s.h2, -0.4);
    await expect(fig.locator('[data-readout="step"]')).toContainText('יוצא מהתחום');
  });

  test('a text step drives the figure: the second Explore step switches to eˣ sin y', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-6-1a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-6-1a"]').nth(1);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="preset"]')).toContainText('eˣ sin y');
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-6-1a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-6-1a:p2-beats-p1', 'fig-6-1a:small-error', 'fig-6-1a:lagrange-shift']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('the Check has all thirteen bank questions, and six worked solutions stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-6.1-statement',
      'Q-6.1-gsecond',
      'Q-6.1-excos',
      'Q-6.1-xycoef',
      'Q-6.1-ln',
      'Q-6.1-unique',
      'Q-6.1-proof',
      'Q-6.1-approx',
      'Q-6.1-littleo',
      'Q-6.1-where',
      'Q-6.1-bound',
      'Q-6.1-vector',
      'Q-6.1-segment',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-6-1-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('the anchors other pages link to exist, and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'hessian',
      'quadratic-expansion',
      'restriction-derivs',
      'taylor-order1',
      'lagrange-point',
      'segment-condition',
      'vector-counterexample',
      'taylor-general',
      'degree-uniqueness',
      'total-degree',
      'uniqueness',
      'error-bounds',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    const labels = await page.locator('strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה וטענה|הגדרה|למה|טענה|משפט|מסקנה) 6\.1\.(\d+[א-ת]?)(?: \([^)]*\))?\.$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });
});
