// Owner: P1 · 3D map
// The production build must work as Forge Custom UI: index.html at the root of the resource folder, relative asset
// URLs (the iframe serves build/ from a sub-path), and nothing loaded from another origin (Forge's CSP blocks it).
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';

const root = resolve(__dirname, '../../static/command-map');
let outDir;
let html;
let js;

beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), 'pg-map-build-'));
  await build({ root, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  html = readFileSync(join(outDir, 'index.html'), 'utf8');
  const assets = readdirSync(join(outDir, 'assets'));
  js = assets.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(outDir, 'assets', f), 'utf8')).join('\n');
}, 120_000);

afterAll(() => outDir && rmSync(outDir, { recursive: true, force: true }));

describe('command map build', () => {
  it('writes index.html with a module script', () => {
    expect(html).toMatch(/<script type="module"[^>]+src="[^"]+\.js"/);
  });

  it('references assets with relative URLs only', () => {
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(ref.startsWith('./')).toBe(true);
  });

  it('loads nothing from another origin in index.html', () => {
    expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
  });

  it('bundles no known CDN asset URLs (fonts, HDRs, Draco decoders)', () => {
    for (const cdn of ['cdn.jsdelivr.net', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com/draco', 'raw.githack.com']) {
      expect(js.includes(cdn), cdn).toBe(false);
    }
  });
});
