// Owner: P1 · 3D map
// Visual regression (fixme until the scene lands): golden screenshots of day 0, day 2 do nothing, and day 0 with the plan.
// Needs the integrator's store flag `paused` (stops useFrame animation) so frames are deterministic.
import { test, expect } from '@playwright/test';
import { waitForCanvas, waitForStoreReady } from './helpers.js';

const SHOT = { maxDiffPixelRatio: 0.02, animations: 'disabled' };

async function freeze(page, { day, mode }) {
  await page.evaluate(
    ({ day, mode }) => {
      const store = window.__PG_STORE__;
      store.setState({ paused: true });
      store.getState().setMode(mode);
      store.getState().setDay(day);
    },
    { day, mode },
  );
  // Give R3F a few frames to draw the new state before capturing.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await page.waitForTimeout(300);
}

test.describe('visual', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForCanvas(page);
    await waitForStoreReady(page);
  });

  test('day 0, do nothing', async ({ page }) => {
    await freeze(page, { day: 0, mode: 'doNothing' });
    await expect(page).toHaveScreenshot('day0-do-nothing.png', SHOT);
  });

  test('day 2, do nothing', async ({ page }) => {
    await freeze(page, { day: 2, mode: 'doNothing' });
    await expect(page).toHaveScreenshot('day2-do-nothing.png', SHOT);
  });

  test('day 0, with plan', async ({ page }) => {
    await freeze(page, { day: 0, mode: 'plan' });
    await expect(page).toHaveScreenshot('day0-plan.png', SHOT);
  });
});
