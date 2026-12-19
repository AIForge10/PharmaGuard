// Owner: P1 · 3D map
// Time machine slider and do-nothing / plan toggle (fixme until the integrator lands the slider and mode buttons).
import { test, expect } from '@playwright/test';
import { waitForCanvas, waitForStoreReady, storeState } from './helpers.js';

const MAX_DAY = 7;

async function setDay(page, day) {
  // pg-slider is an <input type=range>; fill() sets the value and fires input + change.
  await page.getByTestId('pg-slider').fill(String(day));
  await expect.poll(async () => (await storeState(page)).day).toBe(day);
}

test.describe('time machine', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForCanvas(page);
    await waitForStoreReady(page);
  });

  test('day 1 do nothing: H5 drops to 5.5 d (amber), H1/H2 to 0.5 d', async ({ page }) => {
    await setDay(page, 1);
    await expect(page.getByTestId('pg-day-label')).toContainText('1');
    await expect(page.getByTestId('pg-ring-value-H5')).toHaveText(/5\.5 d/);
    await expect(page.getByTestId('pg-ring-value-H1')).toHaveText(/0\.5 d/);
    await expect(page.getByTestId('pg-ring-value-H2')).toHaveText(/0\.5 d/);
    await expect(page.getByTestId('pg-ring-value-H3')).toHaveText(/11\.9 d/);
    await expect(page.getByTestId('pg-ring-value-H4')).toHaveText(/13\.0 d/);
    // If the ring value carries its status (recommended), it must be amber for H5.
    const status = await page.getByTestId('pg-ring-value-H5').getAttribute('data-status');
    if (status !== null) expect(status).toBe('amber');
  });

  test('day 2 do nothing: summary says 2 hospitals are out of stock', async ({ page }) => {
    await setDay(page, 2);
    await expect(page.getByTestId('pg-summary')).toContainText(/\b2 hospitals?\b[^.]*out of stock/i);
    await expect(page.getByTestId('pg-ring-value-H5')).toHaveText(/4\.5 d/);
  });

  test('plan mode shows plan TP-59b1babc with its four legs', async ({ page }) => {
    await page.getByTestId('pg-mode-plan').click();
    const state = await storeState(page);
    expect(state.mode).toBe('plan');
    expect(state.plan.planId).toBe('TP-59b1babc');
    expect(state.plan.legs.map((l) => `${l.from}->${l.to}:${l.units}`)).toEqual(['H4->H1:444', 'H3->H2:276', 'H4->H2:60', 'H3->H5:24']);
    await expect(page.getByTestId('pg-summary')).toContainText('TP-59b1babc');
    // Donors give at departure: day 0 with plan shows H3 8.6 d and H4 9.0 d; H5's 24 bags are still on the way (6.5 d).
    await expect(page.getByTestId('pg-ring-value-H3')).toHaveText(/8\.6 d/);
    await expect(page.getByTestId('pg-ring-value-H4')).toHaveText(/9\.0 d/);
    await expect(page.getByTestId('pg-ring-value-H5')).toHaveText(/6\.5 d/);
    await page.getByTestId('pg-mode-doNothing').click();
    expect((await storeState(page)).mode).toBe('doNothing');
  });

  test('keyboard: End jumps to the last day, Home back to day 0', async ({ page }) => {
    const slider = page.getByTestId('pg-slider');
    await slider.focus();
    await page.keyboard.press('End');
    await expect.poll(async () => (await storeState(page)).day).toBe(MAX_DAY);
    await page.keyboard.press('Home');
    await expect.poll(async () => (await storeState(page)).day).toBe(0);
  });
});
