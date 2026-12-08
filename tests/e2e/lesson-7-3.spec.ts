import { expect, test, type Locator, type Page } from '@playwright/test';
import { freezeSteps, hydrated, inked, progress } from './helpers';

const LESSON = '/lessons/7-3/';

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

test.describe('lesson 7.3: implicit function theorem', () => {
  test('the figure draws, in LTR math space', async ({ page }) => {
    await page.goto(LESSON);
    const c = page.locator('.sim-stage canvas').first();
    await c.scrollIntoViewIfNeeded();
    await expect(c).toHaveCSS('direction', 'ltr');
    await expect.poll(() => inked(c)).toBeGreaterThan(200);
  });

  test('shrinking rectangle on unit circle ticks valid-box; cubic at origin ticks cubic-c0', async ({ page }) => {
    await page.goto(LESSON);
    const fig = await ready(page, 'fig-7-3a');
    const r = fig.locator('input[type=range]');
    expect((await progress(page))?.tasks?.['fig-7-3a:valid-box']).toBeFalsy();
    await slide(r.nth(1), 0.4);
    await expect(fig.locator('[data-readout="box"]')).toContainText('תקין');
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-3a:valid-box']).toBeTruthy();

    await fig.getByRole('button', { name: 'y³ − x = 0', exact: true }).click();
    await slide(r.nth(0), 0.5);
    await slide(r.nth(1), 0.85);
    await expect.poll(async () => (await progress(page))?.tasks?.['fig-7-3a:cubic-c0']).toBeTruthy();
  });

  test('a text step never ticks a task', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(LESSON);
    for (const step of await page.locator('.step[data-fig="fig-7-3a"]').all()) {
      await step.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(400);
    const tasks = (await progress(page))?.tasks ?? {};
    for (const t of ['fig-7-3a:valid-box', 'fig-7-3a:find-vertical', 'fig-7-3a:cubic-c0']) {
      expect(tasks[t]).toBeFalsy();
    }
  });

  test('Check has all 12 questions, 6 worked examples start closed, anchors exist', async ({ page }) => {
    await page.goto(LESSON);
    for (const id of [
      'Q-7.3-statement', 'Q-7.3-circle-points', 'Q-7.3-graph-map', 'Q-7.3-circle-slope',
      'Q-7.3-sphere-partial', 'Q-7.3-circle-second', 'Q-7.3-cube-root', 'Q-7.3-system',
      'Q-7.3-why-G', 'Q-7.3-solve-xy', 'Q-7.3-proof', 'Q-7.3-smoothness',
    ]) {
      await expect(page.locator(`[data-qid="${id}"]`)).toHaveCount(1);
    }
    const examples = page.locator('[id^="ex-7-3-"]');
    await expect(examples).toHaveCount(6);
    await expect(examples.first().locator('details').first()).not.toHaveAttribute('open', '');
    for (const id of ['implicit-statement', 'which-partial', 'implicit-proof', 'chain-formula', 'second-derivative']) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});
