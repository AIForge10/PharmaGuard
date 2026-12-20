// Owner: P1 · 3D map
// Smoke: the production build loads cleanly, WebGL draws real content, and the safety notice is on screen.
import { test, expect } from '@playwright/test';
import { CANVAS, NOTICE, collectErrors, waitForCanvas, canvasPixels } from './helpers.js';

test('page loads with no console or page errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await waitForCanvas(page);
  await page.waitForTimeout(500);
  expect(errors, `Errors:\n${errors.join('\n')}`).toEqual([]);
});

test('canvas exists with a non-zero size', async ({ page }) => {
  await page.goto('/');
  const canvas = await waitForCanvas(page);
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  expect(box.width).toBeGreaterThan(100);
  expect(box.height).toBeGreaterThan(100);
  expect(await page.locator(CANVAS).count()).toBeGreaterThan(0);
});

test('canvas is not blank: background plus clearly different scene content', async ({ page }) => {
  await page.goto('/');
  await waitForCanvas(page);
  await page.getByTestId('pg-us-view').click(); // up close the land fills the canvas; the US view shows both
  await expect(page.getByTestId('pg-canvas')).toHaveClass(/pg-canvas--us/);
  const stats = await canvasPixels(page);
  test.info().annotations.push({ type: 'pixels', description: JSON.stringify(stats) });
  // Some pixels are the water and some pixels are clearly something else (the scene).
  expect(stats.foreground, `Pixel stats ${JSON.stringify(stats)}`).toBeGreaterThan(stats.total * 0.001);
  expect(stats.total - stats.foreground, `Pixel stats ${JSON.stringify(stats)}`).toBeGreaterThan(stats.total * 0.1);
  expect(stats.distinctColours).toBeGreaterThanOrEqual(2);
});

test('safety notice is visible with the required wording', async ({ page }) => {
  await page.goto('/');
  const notice = page.locator(NOTICE).first();
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Synthetic hospital network');
  await expect(notice).toContainText('pharmacist approves every change');
});
