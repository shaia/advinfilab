import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/5-1/';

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

/** Turn x with the keyboard: an arrow turns it by 1°, with Shift by 10° (OperatorNorm). */
async function turn(canvas: Locator, degrees: number) {
  await canvas.focus();
  const kb = canvas.page().keyboard;
  for (let i = 0; i < Math.floor(degrees / 10); i++) await kb.press('Shift+ArrowRight');
  for (let i = 0; i < degrees % 10; i++) await kb.press('ArrowRight');
}

const task = async (page: Page, id: string) => (await progress(page))?.tasks?.[id];

// UnitBalls in mode 'equiv' has one range input: the radius r of the Euclidean disc (src/sims/UnitBalls.tsx).
const rOf = (fig: Locator) => fig.locator('input[type=range]').first();

test.describe('lesson 5.1: the recap of Infi 2, and what does or does not depend on the norm', () => {
  test('the three figures draw, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const canvases = page.locator('.sim-stage canvas');
    await expect(canvases).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const c = canvases.nth(i);
      await c.scrollIntoViewIfNeeded();
      await expect(c).toHaveCSS('direction', 'ltr');
      await expect.poll(() => inked(c)).toBeGreaterThan(200);
    }
  });

  test('the recap sections carry the anchors that misconception remedies point at', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of ['recap-limits', 'recap-partials', 'recap-differentiable', 'recap-c1-gradient', 'recap-chain', 'recap-mean-value', 'recap-schwarz', 'norms', 'frobenius', 'steepest-norms']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });

  test('Explore: the triangular matrix stretches most near 58° by 1.618 (less than its Frobenius norm √3), and it ticks stretch-2', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-1a');
    await expect(fig.locator('[data-readout="norm"]')).not.toContainText('1.618');
    await turn(fig.locator('canvas'), 58);
    await expect(fig.locator('[data-readout="x"]')).toContainText('1.618');
    await expect.poll(() => task(page, 'fig-5-1a:stretch-2')).toBeTruthy();
    await expect(fig.locator('[data-readout="norm"]')).toContainText('1.618');
  });

  test('Explore: (1 2; 3 4) in the ∞-norm reaches 7 = ‖(3,4)‖₁ at the corner (1,1), the king’s step, and it ticks stretch-inf', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-1a');
    await fig.getByRole('button', { name: 'p = ∞' }).click();
    await fig.getByRole('button', { name: 'כללית' }).click();
    await turn(fig.locator('canvas'), 45);
    await expect(fig.locator('[data-readout="x"]')).toContainText('‖Ax‖ = 7');
    await expect.poll(() => task(page, 'fig-5-1a:stretch-inf')).toBeTruthy();
  });

  test('the Explore steps never tick a task', async ({ page }) => {
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-5-1a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(400);
    expect(await task(page, 'fig-5-1a:stretch-2')).toBeFalsy();
    expect(await task(page, 'fig-5-1a:stretch-inf')).toBeFalsy();
  });

  test('the norm-equivalence figure: the smallest disc containing the ball of ‖(x₁+x₂, 2x₂)‖₂ ticks best-outer', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-5-1b');
    await fig.getByRole('button', { name: '‖(x₁ + x₂, 2x₂)‖₂' }).click();
    await slide(rOf(fig), 1.15);
    await expect(fig.locator('[data-readout="outer"]')).toContainText('מכיל');
    await expect.poll(() => task(page, 'fig-5-1b:best-outer')).toBeTruthy();
  });

  test('a text step of Proposition 5.1.4 sets (1 2; 3 4) in the ∞-norm and names the row-sum rule', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-5-1c');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-5-1c"]').nth(2);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="norm"]')).toContainText('7');
    await expect(fig.locator('[data-readout="norm"]')).toContainText('שורה');
  });

  test('the Check has its six bank questions, and the six worked solutions stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of ['Q-5.1-directional', 'Q-5.1-partials-enough', 'Q-5.1-norm', 'Q-5.1-delta-norm', 'Q-5.1-frobenius', 'Q-5.1-sup-norm']) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-5-1-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });
});
