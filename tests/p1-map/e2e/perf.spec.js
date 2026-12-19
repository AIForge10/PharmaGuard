// Owner: P1 · 3D map
// Performance floor: frame rate in headless swiftshader and the gzipped size of the main JS bundle.
import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { waitForCanvas } from './helpers.js';

const MIN_HEADLESS_FPS = 20; // real target is >= 50 fps on a laptop, checked by hand in Jira
const MAX_MAIN_BUNDLE_GZIP = 1_000_000;

test(`frame rate is at least ${MIN_HEADLESS_FPS} fps over 3 s (headless swiftshader)`, async ({ page }) => {
  await page.goto('/');
  await waitForCanvas(page);
  await page.waitForTimeout(500); // let shaders compile
  const { frames, ms } = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const tick = (now) => {
          frames += 1;
          if (now - start < 3000) requestAnimationFrame(tick);
          else resolve({ frames, ms: now - start });
        };
        requestAnimationFrame(tick);
      }),
  );
  const fps = (frames * 1000) / ms;
  console.log(`[perf] ${frames} frames in ${ms.toFixed(0)} ms = ${fps.toFixed(1)} fps`);
  test.info().annotations.push({ type: 'fps', description: fps.toFixed(1) });
  expect(fps).toBeGreaterThanOrEqual(MIN_HEADLESS_FPS);
});

test('main JS bundle is at most 1,000,000 bytes gzipped', () => {
  // testDir is tests/p1-map/e2e; the build the webServer just produced is in static/command-map/build-e2e.
  const ASSETS = join(test.info().project.testDir, '../../../static/command-map/build-e2e/assets');
  const scripts = readdirSync(ASSETS).filter((f) => f.endsWith('.js'));
  expect(scripts.length, `No JS in ${ASSETS}`).toBeGreaterThan(0);
  // The main bundle is the module script build-e2e/index.html loads.
  const html = readFileSync(join(ASSETS, '../index.html'), 'utf8');
  const entry = html.match(/<script[^>]+type="module"[^>]+src="[^"]*assets\/([^"]+\.js)"/)?.[1];
  expect(entry, 'No module script in build-e2e/index.html').toBeTruthy();
  const main = { f: entry, gz: gzipSync(readFileSync(join(ASSETS, entry))).length };
  console.log(`[perf] main bundle ${main.f}: ${main.gz} bytes gzipped`);
  expect(main.gz).toBeLessThanOrEqual(MAX_MAIN_BUNDLE_GZIP);
});
