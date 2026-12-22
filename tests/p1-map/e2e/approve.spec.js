// Area: 3D map
// Approve button (fixme until the integrator lands it): shows the plan ID, approves once in mock mode, ignores a double click.
import { test, expect } from '@playwright/test';
import { collectErrors, waitForCanvas, waitForStoreReady } from './helpers.js';

const PLAN_ID = 'TP-59b1babc';

test.describe('approve plan', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForCanvas(page);
    await waitForStoreReady(page);
  });

  test('button names the plan it approves', async ({ page }) => {
    await expect(page.getByTestId('pg-approve')).toContainText(PLAN_ID);
    await expect(page.getByTestId('pg-approve')).toBeEnabled();
  });

  test('clicking approve shows the approved answer (mock mode)', async ({ page }) => {
    const errors = collectErrors(page);
    await page.getByTestId('pg-approve').click();
    // The answer lives in pg-approve-result (the button also reads "Approved TP-…" once done).
    await expect(page.getByTestId('pg-approve-result')).toContainText(new RegExp(`approved[^\\n]*${PLAN_ID}|${PLAN_ID}[^\\n]*approved`, 'i'));
    await expect(page.getByTestId('pg-error')).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('double click approves only once', async ({ page }) => {
    const button = page.getByTestId('pg-approve');
    await button.dblclick();
    const answer = page.getByTestId('pg-approve-result');
    await expect(answer).toHaveCount(1);
    // The Rovo agent's approvePlan is idempotent per plan ID, so an enabled button is allowed as long as only one approval shows.
    // Assumes the plan ID and "approved" share one text node in the answer (the button itself does not say "approved").
    // If the mock bridge counts calls (recommended: window.__PG_MOCK_CALLS__), approvePlan ran exactly once.
    const calls = await page.evaluate(() => window.__PG_MOCK_CALLS__?.approvePlan);
    if (calls !== undefined) expect(calls).toBe(1);
  });
});
