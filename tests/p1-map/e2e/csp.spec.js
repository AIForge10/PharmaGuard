// Owner: P1 · 3D map
// Serves the page under a Forge-like Content-Security-Policy and checks nothing is blocked and the map still draws.
import { test, expect } from '@playwright/test';
import { collectErrors, waitForCanvas, canvasPixels } from './helpers.js';

const FORGE_LIKE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
].join('; ');

test('no CSP violations under a Forge-like policy, canvas still renders', async ({ page, baseURL }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    window.__PG_CSP_VIOLATIONS__ = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__PG_CSP_VIOLATIONS__.push({
        directive: e.violatedDirective,
        blocked: e.blockedURI,
        source: e.sourceFile,
        line: e.lineNumber,
      });
    });
  });
  await page.route(
    (url) => url.origin === new URL(baseURL).origin && (url.pathname === '/' || url.pathname.endsWith('.html')),
    async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'content-security-policy': FORGE_LIKE_CSP },
      });
    },
  );

  const response = await page.goto('/');
  expect(response.headers()['content-security-policy']).toBe(FORGE_LIKE_CSP);
  // Check violations before requiring the canvas, so a blocked script fails with the violation list, not a timeout.
  const rendered = await waitForCanvas(page).then(
    () => true,
    () => false,
  );
  await page.waitForTimeout(1000);

  const violations = await page.evaluate(() => window.__PG_CSP_VIOLATIONS__);
  expect(violations, `CSP violations:\n${JSON.stringify(violations, null, 2)}`).toEqual([]);
  const cspErrors = errors.filter((e) => /Content Security Policy/i.test(e));
  expect(cspErrors, cspErrors.join('\n')).toEqual([]);

  expect(rendered, 'Canvas never appeared under the CSP').toBe(true);
  const stats = await canvasPixels(page);
  expect(stats.foreground, `Pixel stats ${JSON.stringify(stats)}`).toBeGreaterThan(stats.total * 0.001);
});
