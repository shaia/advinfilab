import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/5-2/';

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

/** Move the ε slider (the second range input) until the verdict reads the wanted tube width. */
async function setEps(fig: Locator, text: string) {
  const eps = fig.locator('input[type=range]').nth(1);
  const max = Number(await eps.getAttribute('max'));
  for (let i = 0; i <= max; i++) {
    await slide(eps, i);
    if ((await fig.locator('[data-readout="verdict"]').innerText()).includes(text)) return;
  }
  throw new Error(`no ε slider position reads ${text}`);
}

const task = async (page: Page, id: string) => (await progress(page))?.tasks?.[id];

// FunctionBall (tube mode) is read here as a ball of (C[0,1], ‖·‖∞): the green limit is the point u, the ink graph is
// u + hₙ, and the sup readout is ‖hₙ‖∞ (src/sims/FunctionBall.tsx, src/math/funcseq.ts).
test.describe('lesson 5.2: the differential between normed spaces, and the chain rule', () => {
  test('both figures draw, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const canvases = page.locator('.sim-stage canvas');
    await expect(canvases).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const c = canvases.nth(i);
      await c.scrollIntoViewIfNeeded();
      await hydrated(c);
      await expect(c).toHaveCSS('direction', 'ltr');
      await expect.poll(() => inked(c)).toBeGreaterThan(200);
    }
  });

  test('u = 0 and hₙ = x/n: with ε = 0.1 the step leaves the ball at n = 10 and enters it at n = 11, which ticks find-n', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-2a');
    await expect(fig.locator('[data-readout="verdict"]')).toContainText('ε = 0.1');
    const n = fig.locator('input[type=range]').nth(0);
    await slide(n, 10);
    await expect(fig.locator('[data-readout="sup"]')).toContainText('sup = 0.1');
    await expect(fig.locator('[data-readout="verdict"]')).toContainText('אינה');
    await page.waitForTimeout(200);
    expect(await task(page, 'fig-5-2a:find-n')).toBeFalsy();
    await slide(n, 11);
    await expect(fig.locator('[data-readout="sup"]')).toContainText('0.0909');
    await expect(fig.locator('[data-readout="verdict"]')).not.toContainText('אינה');
    await expect.poll(() => task(page, 'fig-5-2a:find-n')).toBeTruthy();
  });

  test('u = |x − ½|: with ε = 0.05 the first n inside the ball is 21 (‖h‖∞ = 1/21), which ticks smooth-corner', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-2a');
    await fig.getByRole('button', { name: 'ערך מוחלט מוחלק' }).click();
    await setEps(fig, 'ε = 0.05');
    const n = fig.locator('input[type=range]').nth(0);
    await slide(n, 20);
    await expect(fig.locator('[data-readout="sup"]')).toContainText('sup = 0.05');
    await expect(fig.locator('[data-readout="verdict"]')).toContainText('אינה');
    await slide(n, 21);
    await expect(fig.locator('[data-readout="sup"]')).toContainText('0.0476');
    await expect.poll(() => task(page, 'fig-5-2a:smooth-corner')).toBeTruthy();
  });

  test('u = eˣ and u + h = s₄: with ε = 0.01, ‖h‖∞ = e − s₄(1) ≈ 9.95·10⁻³ and n = 4 ticks taylor', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-2a');
    await fig.getByRole('button', { name: 'טור חזקות של eˣ' }).click();
    await setEps(fig, 'ε = 0.01');
    const n = fig.locator('input[type=range]').nth(0);
    await slide(n, 3);
    await expect(fig.locator('[data-readout="verdict"]')).toContainText('אינה');
    await slide(n, 4);
    await expect(fig.locator('[data-readout="sup"]')).toContainText('9.95·10⁻³');
    await expect.poll(() => task(page, 'fig-5-2a:taylor')).toBeTruthy();
  });

  test('a text step drives the figure: the second Explore step sets the smoothed corner with n = 4', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-5-2a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-5-2a"]').nth(1);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="n"]')).toContainText('n = 4');
    await expect(fig.locator('[data-readout="sup"]')).toContainText('sup = 0.25');
  });

  test('a text step drives the second figure: the step of טענה 5.2.4 sets n = 21 on the smoothed corner', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-5-2b');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-5-2b"]').nth(0);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="n"]')).toContainText('n = 21');
    await expect(fig.locator('[data-readout="sup"]')).toContainText('0.0476');
  });

  test('a text step never ticks a task', async ({ page }) => {
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-5-2a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const id of ['find-n', 'smooth-corner', 'taylor']) expect(tasks[`fig-5-2a:${id}`]).toBeFalsy();
  });

  test('the Check has its five bank questions, and worked solutions stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of ['Q-5.2-def', 'Q-5.2-along-function', 'Q-5.2-continuous', 'Q-5.2-bounded-needed', 'Q-5.2-statement']) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-5-2-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('the anchors the misconceptions link to exist, and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'definition',
      'divide',
      'uniqueness',
      'continuity',
      'differential',
      'along-vector',
      'along-converse',
      'functionals',
      'norm-matters',
      'hypotheses',
      'chain-rule',
      'chain-norm',
      'chain-hypotheses',
      'matrices',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    // Only the statement headings of the Explain blocks count; the lettered insert 5.2.4א is part of the order.
    const labels = await page.locator('[data-block="explain"] strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה|למה|טענה|משפט|מסקנה) 5\.2\.(\d+[א-ת]?)(?:\.|\s\()/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '2', '3', '4', '4א', '5', '6', '7']);
  });
});
