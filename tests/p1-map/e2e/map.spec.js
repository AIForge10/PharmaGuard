// Owner: P1 · 3D map
// Network map (fixme until the integrator lands NetworkScene + window.__PG_STORE__): five hospitals, ring values, X-ray selection, empty state.
import { test, expect } from '@playwright/test';
import { collectErrors, waitForCanvas, waitForStoreReady, storeState } from './helpers.js';

const HOSPITALS = {
  H1: 'Northside General',
  H2: 'Riverside Medical Center',
  H3: 'Lakeview Community Hospital',
  H4: 'Hillcrest Regional',
  H5: "Eastbrook Children's Hospital",
};
// Golden day-0 days of supply (units / daily use): safety stock 3 d, red < 3, amber < 6, green >= 6.
const DAY0 = { H1: '1.5 d', H2: '1.5 d', H3: '12.9 d', H4: '14.0 d', H5: '6.5 d' };

const hospitalsOf = (state) => state?.network?.network?.hospitals ?? state?.network?.hospitals ?? [];

test.describe('network map', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForCanvas(page);
    await waitForStoreReady(page);
  });

  test('store holds the five named hospitals of the synthetic network', async ({ page }) => {
    const state = await storeState(page);
    const hospitals = hospitalsOf(state);
    expect(hospitals.map((h) => h.id).sort()).toEqual(['H1', 'H2', 'H3', 'H4', 'H5']);
    for (const h of hospitals) expect(h.name).toBe(HOSPITALS[h.id]);
  });

  test('ring values show the golden day-0 days of supply', async ({ page }) => {
    for (const [id, text] of Object.entries(DAY0)) {
      await expect(page.getByTestId(`pg-ring-value-${id}`)).toHaveText(new RegExp(`^\\s*${text.replace('.', '\\.')}\\s*$`));
    }
  });

  test('clicking H1 ring value selects daysOfSupply evidence for the X-ray', async ({ page }) => {
    await page.getByTestId('pg-ring-value-H1').click();
    const { selected } = await storeState(page);
    expect(selected).toMatchObject({ kind: 'daysOfSupply', id: 'H1', value: 1.5 });
    const box = page.getByTestId('pg-xray-slot');
    await expect(box).toContainText('Days of supply · Northside General');
    await expect(box).toContainText('120 units on hand ÷ 80 used per day = 1.5 d');
    await expect(box).toContainText('PG-TR §2.1');
  });

  test('clicking an arc\'s units label opens that transfer\'s evidence', async ({ page }) => {
    await page.evaluate(() => window.__PG_STORE__.getState().setMode('plan'));
    await page.getByTestId('pg-arc-label-H3-H2').click();
    const { selected, focusedHospitalId } = await storeState(page);
    expect(selected).toMatchObject({ kind: 'transferLeg', value: 276 });
    expect(focusedHospitalId).toBe(null);
    await expect(page.getByTestId('pg-xray-slot')).toContainText('276');
  });

  test('a click on a ring value never reaches the 3D map behind it (#86)', async ({ page }) => {
    // The labels sit inside the element the 3D map listens on: the first ancestor that also holds the canvas.
    await page.evaluate(() => {
      let el = document.querySelector('[data-testid="pg-ring-value-H5"]');
      while (el && !el.querySelector('canvas')) el = el.parentElement;
      window.__mapClicks = 0;
      el.addEventListener('click', () => (window.__mapClicks += 1));
    });
    await page.getByTestId('pg-ring-value-H5').click();
    const { selected, focusedHospitalId } = await storeState(page);
    expect(selected).toMatchObject({ kind: 'daysOfSupply', id: 'H5' });
    expect(focusedHospitalId).toBe(null);
    expect(await page.evaluate(() => window.__mapClicks)).toBe(0);
  });

  test('Reset view clears a focused hospital (#86)', async ({ page }) => {
    await page.evaluate(() => window.__PG_STORE__.getState().focusHospital('H4'));
    await page.getByTestId('pg-reset-view').click();
    const { focusedHospitalId, viewResets } = await storeState(page);
    expect(focusedHospitalId).toBe(null);
    expect(viewResets).toBe(1);
  });

  test('scrolling zooms in on the spot under the cursor and stays there', async ({ page }) => {
    const canvas = page.getByTestId('pg-canvas');
    const usView = page.getByTestId('pg-us-view');
    await expect(canvas).not.toHaveClass(/pg-canvas--us/, { timeout: 15_000 });
    await usView.click();
    await page.waitForTimeout(4000);
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * 0.76, box.y + box.height * 0.7); // Florida
    for (let i = 0; i < 25; i += 1) {
      await page.mouse.wheel(0, -240);
      await page.waitForTimeout(40);
    }
    await expect(usView).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(3000); // long enough for a flight back to the region, which must not happen
    await expect(canvas).toHaveClass(/pg-canvas--us/);
    await page.getByTestId('pg-reset-view').click();
    await expect(canvas).not.toHaveClass(/pg-canvas--us/, { timeout: 15_000 });
  });

  test('opens on the US, lands on the region, and the US view goes out and back', async ({ page }) => {
    const canvas = page.getByTestId('pg-canvas');
    const ring = page.getByTestId('pg-ring-value-H1');
    await expect(canvas).not.toHaveClass(/pg-canvas--us/, { timeout: 15_000 });
    await expect(ring).toBeVisible();
    await page.getByTestId('pg-us-view').click();
    await expect(canvas).toHaveClass(/pg-canvas--us/, { timeout: 15_000 });
    await expect(ring).toBeHidden(); // five numbers on a region a few pixels wide would pile up
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'test-results/us-view.png' });
    await page.getByTestId('pg-reset-view').click();
    await expect(canvas).not.toHaveClass(/pg-canvas--us/, { timeout: 15_000 });
    await expect(ring).toBeVisible();
  });
});

test('empty state is shown when there is no network', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await waitForStoreReady(page);
  await page.evaluate(() => window.__PG_STORE__.setState({ status: 'ready', network: null, supply: null }));
  await expect(page.getByTestId('pg-empty')).toBeVisible();
  await expect(page.getByTestId('pg-ring-value-H1')).toHaveCount(0);
  expect(errors, errors.join('\n')).toEqual([]);
});
