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
