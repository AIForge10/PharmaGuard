// Owner: P1 · 3D map
// Accessibility: axe-core finds no serious or critical violations on the map page.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { waitForCanvas } from './helpers.js';

test('no serious or critical axe violations', async ({ page }) => {
  await page.goto('/');
  await waitForCanvas(page);
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = bad
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(' ')).join('\n  ')}`)
    .join('\n');
  expect(bad.map((v) => v.id), `Serious/critical axe violations:\n${report}`).toEqual([]);
});
