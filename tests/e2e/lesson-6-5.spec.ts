import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/6-5/';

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

// CompactExtrema's range inputs, in order (src/sims/CompactExtrema.tsx): boundary parameter s,
// and cutoff radius R (only while the active preset is non-compact).
const sliders = (fig: Locator) => {
  const r = fig.locator('input[type=range]');
  return { s: r.nth(0), R: r.nth(1) };
};
const button = (fig: Locator, name: string) => fig.getByRole('button', { name, exact: true }).click();

test.describe('lesson 6.5: absolute extrema on a compact set', () => {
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

  test('compact presets: disc boundary max, rectangle edge midpoint min (2,2), triangle hypotenuse max 1.5', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-5a');
    const sl = sliders(fig);

    // Disc: interior critical point value −0.333, boundary max ≈ 2.3 at s ≈ 0.415
    await expect(fig.locator('[data-readout="compare"]')).toContainText('−0.333');
    expect((await progress(page))?.tasks?.['fig-6-5a:disc-max']).toBeFalsy();
    await slide(sl.s, 0.415);
    await expect(fig.locator('[data-readout="boundary"]')).toContainText('2.3');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-5a:disc-max']).toBeTruthy();

    // Rectangle: edge midpoint (2, 2) at s = 0.6 gives f = 0 and ticks rect-edge-min
    await button(fig, 'מלבן [0, 3]×[0, 2]');
    expect((await progress(page))?.tasks?.['fig-6-5a:rect-edge-min']).toBeFalsy();
    await slide(sl.s, 0.6);
    await expect(fig.locator('[data-readout="boundary"]')).toContainText('(2, 2)');
    await expect(fig.locator('[data-readout="boundary"]')).toContainText('= 0');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-5a:rect-edge-min']).toBeTruthy();

    // Triangle: hypotenuse midpoint (1.5, 1.5) at s = 0.5 gives f = 1.5 and ticks tri-hyp-max
    await button(fig, 'משולש T');
    expect((await progress(page))?.tasks?.['fig-6-5a:tri-hyp-max']).toBeFalsy();
    await slide(sl.s, 0.5);
    await expect(fig.locator('[data-readout="boundary"]')).toContainText('(1.5, 1.5)');
    await expect(fig.locator('[data-readout="boundary"]')).toContainText('1.5');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-5a:tri-hyp-max']).toBeTruthy();
  });

  test('unbounded presets: coercive cutoff lifts boundary above f(0,0)=0; unattained dips below 0.05', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-5b');
    const sl = sliders(fig);

    // Coercive: at R = 3, min on ∂B[0,3] is negative; at R = 5, min > 0 and ticks coercive-cutoff
    expect((await progress(page))?.tasks?.['fig-6-5b:coercive-cutoff']).toBeFalsy();
    await slide(sl.R, 5);
    await expect(fig.locator('[data-readout="compare"]')).toContainText('כל השפה מעל');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-5b:coercive-cutoff']).toBeTruthy();

    // Unattained: lower R first so switching preset doesn't already satisfy min < 0.05
    await slide(sl.R, 3);
    await button(fig, 'לא מתקבל x²+(xy−1)²');
    expect((await progress(page))?.tasks?.['fig-6-5b:unattained-dip']).toBeFalsy();
    await slide(sl.R, 5);
    await expect(fig.locator('[data-readout="compare"]')).toContainText('0.0385');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-5b:unattained-dip']).toBeTruthy();
  });

  test('a text step drives the figure: the second Explore step shows the rectangle preset', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-6-5a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-6-5a"]').nth(1);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="preset"]')).toContainText('x² − 2xy + 2y');
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-6-5a"], .step[data-fig="fig-6-5b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of [
      'fig-6-5a:disc-max',
      'fig-6-5a:rect-edge-min',
      'fig-6-5a:tri-hyp-max',
      'fig-6-5b:coercive-cutoff',
      'fig-6-5b:unattained-dip',
    ]) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('the Check has all twelve bank questions, and 6 worked examples stay closed until opened', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-6.5-which',
      'Q-6.5-R2',
      'Q-6.5-disc',
      'Q-6.5-closed',
      'Q-6.5-where',
      'Q-6.5-disc2',
      'Q-6.5-rect',
      'Q-6.5-method',
      'Q-6.5-notattained',
      'Q-6.5-triangle',
      'Q-6.5-coercive',
      'Q-6.5-bounded-below',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-6-5-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('the anchors other pages link to exist, and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'weierstrass',
      'candidates',
      'interior-vs-boundary',
      'boundary-param',
      'unbounded',
      'coercive',
      'unattained',
      'local-vs-global',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    const labels = await page.locator('strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה וטענה|הגדרה|למה|טענה|משפט|מסקנה) 6\.5\.(\d+[א-ת]?)(?: \([^)]*\))?\.$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  });
});
