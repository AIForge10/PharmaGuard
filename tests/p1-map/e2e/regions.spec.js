// Owner: P1 · 3D map
// Switching transfer regions in a real browser: the banner, hospital names and plan all follow the picked region.
import { expect, test } from '@playwright/test';

const REGIONS = [
  { id: 'TX', state: 'Texas', hospital: 'Trinity General' },
  { id: 'FL', state: 'Florida', hospital: 'Lakeshore General' },
  { id: 'NY', state: 'New York', hospital: 'Mohawk Valley General' },
  { id: 'CA', state: 'California', hospital: 'Capitol General' },
];

test('the region picker loads each region', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByTestId('pg-region');
  await expect(picker).toHaveValue('AZ');
  await expect(page.locator('.pg-banner-source')).toContainText('Arizona region');
  for (const r of REGIONS) {
    await picker.selectOption(r.id);
    await expect(page.locator('.pg-banner-source')).toContainText(`${r.state} region`);
    await expect(page.getByText(r.hospital).first()).toBeVisible();
    // The region reads as close up (not the US view), so the hospitals' day counts show on the map.
    await expect(page.getByTestId(`pg-ring-value-${r.id}1`)).toHaveText(/\d d/, { timeout: 15_000 });
    await expect(page.getByTestId('pg-canvas')).not.toHaveClass(/pg-canvas--us/);
    if (process.env.PG_REGION_SHOTS) {
      await page.waitForTimeout(Number(process.env.PG_REGION_SHOTS));
      await page.screenshot({ path: `test-results/region-${r.id}.png` });
    }
  }
  await picker.selectOption('AZ');
  await expect(page.locator('.pg-banner-source')).toContainText('Arizona region');
});

test('each region approves its own plan', async ({ page }) => {
  await page.goto('/');
  const approve = page.getByTestId('pg-approve');
  await expect(approve).toContainText('TP-59b1babc');
  await approve.click();
  await expect(page.getByTestId('pg-approve-result')).toContainText('TP-59b1babc');

  await page.getByTestId('pg-region').selectOption('TX');
  await expect(approve).toContainText('Approve TP-ca857c36');
  await expect(approve).toBeEnabled();
  await expect(page.getByTestId('pg-approve-result')).toHaveCount(0);
  await page.getByRole('button', { name: /With plan/ }).click();
  if (process.env.PG_REGION_SHOTS) {
    await page.waitForTimeout(Number(process.env.PG_REGION_SHOTS));
    await page.screenshot({ path: 'test-results/region-TX-plan.png' });
  }
  await approve.click();
  await expect(page.getByTestId('pg-approve-result')).toContainText('TP-ca857c36');
});
