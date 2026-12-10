import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/5-3/';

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

// MeanValue (src/sims/MeanValue.tsx), mode 'vector': t₀, t₁ are indices on the curve's grid (the circle:
// t = k·π/24, k = 0…48; the cusp: t = −1.5 + k/32, k = 0…96).
const times = (fig: Locator) => {
  const r = fig.locator('input[type=range]');
  return { k0: r.nth(0), k1: r.nth(1) };
};
const pick = (fig: Locator, formula: string) => fig.getByRole('button', { name: formula, exact: true }).click();

/**
 * Connect (src/sims/Connect.tsx), poly mode: the arrows move a cursor on the grid of tenths (Shift: five steps,
 * i.e. 0.5), Enter adds the cursor as a vertex, Backspace removes the last one. The cursor starts at p.
 */
async function keys(page: Page, fig: Locator, seq: string[]) {
  await fig.locator('canvas').focus();
  for (const k of seq) await page.keyboard.press(k);
}
const rep = (k: string, n: number) => Array.from({ length: n }, () => k);

test.describe('lesson 5.3: the mean value inequality and path-connectedness', () => {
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

  test('the half circle: mean speed 2/π ≈ 0.6366 and no common point; a short arc (≈ 0.9993) ticks circle-sharp', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-3a');
    const t = times(fig);
    await expect(fig.locator('[data-readout="curve"]')).toContainText('[0, π]');
    await expect(fig.locator('[data-readout="ratio"]')).toContainText('0.6366');
    await expect(fig.locator('[data-readout="common"]')).toContainText('אין');
    await slide(t.k1, 1);
    await expect(fig.locator('[data-readout="ratio"]')).toContainText('0.9993');
    await expect(fig.locator('[data-readout="ratio"]')).toContainText('sup‖γ′‖ = 1');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-5-3a:circle-sharp']).toBeTruthy();
  });

  test('the full circle: zero displacement ticks circle-zero', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-3a');
    const t = times(fig);
    await slide(t.k1, 48);
    await expect(fig.locator('[data-readout="curve"]')).toContainText('[0, 2π]');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-5-3a:circle-zero']).toBeTruthy();
  });

  test('the cusp (t², t³) on [−1.5, 1.5]: c₁ = 0, c₂ ≈ ±0.866, so cusp-apart ticks', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-3a');
    const t = times(fig);
    await pick(fig, 'γ(t) = (t², t³)');
    await slide(t.k0, 0);
    await slide(t.k1, 96);
    await expect(fig.locator('[data-readout="components"]')).toContainText('0.866');
    await expect(fig.locator('[data-readout="common"]')).toContainText('אין');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-5-3a:cusp-apart']).toBeTruthy();
  });

  test('annulus: a two-segment path via (0, 1.5) stays inside and ticks annulus-around', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-3b');
    // p = (1.5, 0) → (0, 1.5) → (−1.5, 0) = q
    await keys(page, fig, [...rep('Shift+ArrowLeft', 3), ...rep('Shift+ArrowUp', 3), 'Enter']);
    await expect(fig.locator('[data-readout="status"]')).toContainText('כל הקטעים עד עכשיו');
    await keys(page, fig, [...rep('Shift+ArrowLeft', 3), ...rep('Shift+ArrowDown', 3), 'Enter']);
    await expect(fig.locator('[data-readout="status"]')).toContainText('המסילה מגיעה ל-q');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-5-3b:annulus-around']).toBeTruthy();
  });

  test('punctured plane: the straight segment hits 0; going around through (0, 1) ticks punctured-around', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-3b');
    await fig.getByRole('button', { name: 'המישור בלי הראשית' }).click();
    await keys(page, fig, [...rep('Shift+ArrowLeft', 4), 'Enter']);
    await expect(fig.locator('[data-readout="status"]')).toContainText('יוצא');
    await keys(page, fig, ['Backspace']);
    await keys(page, fig, [...rep('Shift+ArrowLeft', 2), ...rep('Shift+ArrowUp', 2), 'Enter']);
    await keys(page, fig, [...rep('Shift+ArrowLeft', 2), ...rep('Shift+ArrowDown', 2), 'Enter']);
    await expect(fig.locator('[data-readout="status"]')).toContainText('המסילה מגיעה ל-q');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-5-3b:punctured-around']).toBeTruthy();
  });

  test('a text step drives the figure: the third Explore step shows the cusp', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-5-3a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-5-3a"]').nth(2);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="curve"]')).toContainText('(t², t³)');
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-5-3a"], .step[data-fig="fig-5-3b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const id of ['fig-5-3a:circle-sharp', 'fig-5-3a:circle-zero', 'fig-5-3a:cusp-apart', 'fig-5-3b:annulus-around', 'fig-5-3b:punctured-around']) {
      expect(tasks[id]).toBeFalsy();
    }
  });

  test('the Check has its five bank questions, and worked solutions stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of ['Q-5.3-op-vs-frobenius', 'Q-5.3-inequality', 'Q-5.3-convex-needed', 'Q-5.3-constant', 'Q-5.3-path-connected']) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-5-3-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('the anchors other pages link to exist, and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of ['recap', 'vector', 'inequality', 'inf-norm', 'lipschitz', 'nonconvex', 'path-connected', 'zero-derivative', 'partial-x']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    const labels = await page.locator('strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה וטענה|הגדרה|למה|טענה|משפט|מסקנה) 5\.3\.(\d+[א-ת]?)(?: \([^)]*\))?\.$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '1א', '2', '3', '4', '5', '6', '7']);
  });
});
