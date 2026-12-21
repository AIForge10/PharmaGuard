const { test, expect } = require('../../static/command-map/node_modules/@playwright/test');
test('inspect stock, reset, enter the transfer simulation and return to the US', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await expect(page.getByText('70 hospitals')).toBeVisible();
  await expect(page.getByText(/25 hospitals in 5 transfer regions/)).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await page.locator('#site').selectOption('UT');
  await expect(page.getByRole('heading', { name: 'Salt Lake City Demo Hospital' })).toBeVisible();
  await expect(page.getByText('Monitoring only', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Monitoring only · no transfer demo' })).toBeDisabled();
  await page.locator('#site').selectOption('KY');
  await expect(page.getByRole('heading', { name: 'Lexington Demo Hospital' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Monitoring only · no transfer demo' })).toBeDisabled();
  await page.getByRole('button', { name: /Honolulu/ }).click();
  await expect(page.getByRole('heading', { name: 'Honolulu Demo Hospital' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset view' }).click();
  await page.screenshot({ path: info.outputPath('national.png') });
  await page.locator('#site').selectOption('H1');
  await page.getByRole('button', { name: /Open 3D transfer demo · Arizona/ }).click();
  await expect(page.getByTestId('pg-us-view')).toBeEnabled();
  await expect(page.getByTestId('pg-reset-view')).toBeEnabled();
  await expect(page.getByTestId('pg-empty')).toHaveCount(0);
  await expect(page.getByTestId('pg-region')).toHaveValue('AZ');
  await page.getByTestId('pg-us-view').click();
  await expect(page.getByText('70 hospitals')).toBeVisible();
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(page.getByTestId('pg-region')).toHaveValue('AZ');
  expect(errors).toEqual([]);
});

test('a hospital in another transfer region opens that region', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('/');
  await page.locator('#site').selectOption('TX1');
  await expect(page.getByRole('heading', { name: 'Trinity General' })).toBeVisible();
  await expect(page.getByText('Transfer region: Texas')).toBeVisible();
  await page.getByRole('button', { name: /Open 3D transfer demo · Texas/ }).click();
  await expect(page.getByTestId('pg-region')).toHaveValue('TX');
  await expect(page.locator('.pg-banner-source')).toContainText('Texas region');
  await expect(page.getByTestId('pg-approve')).toContainText('TP-ca857c36');
  await page.getByTestId('pg-us-view').click();
  await expect(page.getByText('70 hospitals')).toBeVisible();
  expect(errors).toEqual([]);
});

test('at 800px the inventory picker and regional reset stay usable', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 800 });
  await page.goto('/');
  await page.locator('#site').selectOption('TX1');
  await page.getByRole('button', { name: /Open 3D transfer demo · Texas/ }).click();
  await expect(page.getByTestId('pg-region')).toHaveValue('TX');
  await page.getByTestId('pg-us-view').click();
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect(page.getByTestId('pg-region')).toHaveValue('TX');
  await expect(page.getByTestId('pg-reset-view')).toBeInViewport();
});
