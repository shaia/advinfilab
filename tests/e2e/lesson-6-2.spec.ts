import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/6-2/';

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

// CriticalLandscape's range inputs, in order (src/sims/CriticalLandscape.tsx): x, y, and slice angle θ.
const sliders = (fig: Locator) => {
  const r = fig.locator('input[type=range]');
  return { x: r.nth(0), y: r.nth(1), theta: r.nth(2) };
};
const button = (fig: Locator, name: string) => fig.getByRole('button', { name, exact: true }).click();

test.describe('lesson 6.2: critical points and necessary condition for an extremum', () => {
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

  test('cubic x³+y³−3xy: moving to (1,1) zeroes ∇f and ticks find-cubic-crit', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-2a');
    const s = sliders(fig);
    await expect(fig.locator('[data-readout="preset"]')).toContainText('x³ + y³ − 3xy');
    expect((await progress(page))?.tasks?.['fig-6-2a:find-cubic-crit']).toBeFalsy();
    await slide(s.x, 1);
    await slide(s.y, 1);
    await expect(fig.locator('[data-readout="grad"]')).toContainText('(0, 0)');
    await expect(fig.locator('[data-readout="grad"]')).toContainText('נקודה קריטית');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-2a:find-cubic-crit']).toBeTruthy();
  });

  test('saddle x²−y² at origin: rotating θ to 90° ticks saddle-flip; cone at origin has undefined gradient', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-2a');
    const s = sliders(fig);
    await button(fig, 'x² − y²');
    await slide(s.x, 0);
    await slide(s.y, 0);
    await expect(fig.locator('[data-readout="grad"]')).toContainText('(0, 0)');
    expect((await progress(page))?.tasks?.['fig-6-2a:saddle-flip']).toBeFalsy();
    await slide(s.theta, 90);
    await expect(fig.locator('[data-readout="slice"]')).toContainText('90°');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-2a:saddle-flip']).toBeTruthy();
    // Cone at (0, 0): gradient is undefined
    await button(fig, '√(x² + y²)');
    await expect(fig.locator('[data-readout="grad"]')).toContainText('אינו קיים');
  });

  test('Peano surface: toggling parabola y = 1.5x² shows negative value and ticks peano-parabola', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-6-2a');
    await button(fig, '(y − x²)(y − 2x²)');
    expect((await progress(page))?.tasks?.['fig-6-2a:peano-parabola']).toBeFalsy();
    await fig.getByRole('button', { name: /y = 1\.5x²/ }).click();
    await expect(fig.locator('[data-readout="slice"]')).toContainText('−0.0156');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-6-2a:peano-parabola']).toBeTruthy();
  });

  test('a text step drives the figure: the second Explore step shows the saddle at (0,0)', async ({ page }) => {
    await page.goto(LESSON);
    const fig = page.locator('#fig-6-2a');
    await fig.scrollIntoViewIfNeeded();
    await hydrated(fig.locator('canvas'));
    const step = page.locator('.step[data-fig="fig-6-2a"]').nth(1);
    await step.scrollIntoViewIfNeeded();
    await step.click();
    await expect(fig.locator('[data-readout="preset"]')).toContainText('x² − y²');
    await expect(fig.locator('[data-readout="point"]')).toContainText('(0, 0)');
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-6-2a"], .step[data-fig="fig-6-2b"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-6-2a:find-cubic-crit', 'fig-6-2a:saddle-flip', 'fig-6-2a:peano-parabola']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('the Check has all twelve bank questions, and 6 worked examples start closed', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-6.2-localmin-def',
      'Q-6.2-nondiff',
      'Q-6.2-saddle-def',
      'Q-6.2-xsq',
      'Q-6.2-count1',
      'Q-6.2-cubic',
      'Q-6.2-quartic',
      'Q-6.2-none',
      'Q-6.2-boundary',
      'Q-6.2-proof',
      'Q-6.2-lines',
      'Q-6.2-triangle',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-6-2-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
  });

  test('all anchors exist and the numbered statements appear in order', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'local-extrema',
      'fermat',
      'fermat-hypotheses',
      'boundary-extremum',
      'nondiff-extremum',
      'critical-points',
      'critical-system',
      'saddle-def',
      'saddle-examples',
      'peano-surface',
      'test-spaces',
    ]) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
    const labels = await page.locator('strong').allInnerTexts();
    const numbers = labels
      .map((t) => t.trim().match(/^(?:הגדרה וטענה|הגדרה|למה|טענה|משפט|מסקנה) 6\.2\.(\d+[א-ת]?)(?: \([^)]*\))?\.$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => m[1]);
    expect(numbers).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  });
});
