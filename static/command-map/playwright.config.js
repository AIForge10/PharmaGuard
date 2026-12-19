// Owner: P1 · 3D map
// Playwright browser tests for the command map: builds with mock data, serves the production build, runs Chromium with software WebGL.
import { defineConfig, devices } from '@playwright/test';
import Module from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The specs live in tests/p1-map/e2e (outside this package), so bare imports such as '@playwright/test' would not
// resolve from there. Point Node at this package's node_modules for the runner and its workers.
const HERE = dirname(fileURLToPath(import.meta.url));
process.env.NODE_PATH = [join(HERE, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(':');
Module._initPaths();

const PORT = 4173;

export default defineConfig({
  testDir: '../../tests/p1-map/e2e',
  testMatch: '**/*.spec.js',
  outputDir: './test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  fullyParallel: false,
  workers: 1, // one WebGL context at a time keeps swiftshader fps stable
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    // Mock-data build goes to build-e2e/, never build/ (the folder Forge deploys).
    command: `VITE_PG_MOCK=1 npx vite build --outDir build-e2e && npx vite preview --outDir build-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
        launchOptions: {
          args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
        },
      },
    },
  ],
});
