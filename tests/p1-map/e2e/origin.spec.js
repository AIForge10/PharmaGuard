// Owner: P1 · 3D map
// Forge CSP guard: every request the page makes stays on its own origin (or is data:/blob:). CDNs are blocked in Jira.
import { test, expect } from '@playwright/test';
import { waitForCanvas } from './helpers.js';

test('every request is same-origin, data: or blob:', async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  const urls = [];
  page.on('request', (req) => urls.push(req.url()));
  await page.goto('/');
  await waitForCanvas(page);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000); // late loads (fonts, textures, workers)

  const offending = urls.filter((u) => {
    if (u.startsWith('data:') || u.startsWith('blob:')) return false;
    try {
      return new URL(u).origin !== origin;
    } catch {
      return true;
    }
  });
  expect(urls.length).toBeGreaterThan(0);
  expect(offending, `Cross-origin requests (blocked by Forge CSP):\n${offending.join('\n')}`).toEqual([]);
});
