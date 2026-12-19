// Owner: P1 · 3D map
// Forge Custom UI serves build/ from a sub-path inside an iframe, so asset URLs must be relative (base: './').
// Everything is bundled: Forge's content security policy blocks CDNs.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tests live in ../../tests/p1-map, which has no node_modules above it; point bare imports at this package's.
const localModules = fileURLToPath(new URL('./node_modules/', import.meta.url));

// troika-three-text (drei <Text>) hard-codes jsdelivr URLs for its unicode fallback fonts and a WebGL debug script.
// We bundle Inter and keep label text inside its glyphs, so neither should run; strip the URLs so they never can.
const CDN_URL = /https:\/\/cdn\.jsdelivr\.net\/[^'"`\s]*/g;
const stripTroikaCdn = {
  name: 'pg-strip-troika-cdn',
  enforce: 'pre',
  transform(code, id) {
    if (!id.includes('troika-three-text') || !CDN_URL.test(code)) return null;
    CDN_URL.lastIndex = 0;
    return { code: code.replace(CDN_URL, ''), map: null };
  },
};

export default defineConfig({
  base: './',
  plugins: [react(), stripTroikaCdn],
  resolve: {
    dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei'],
    alias: [
      {
        find: /^(react|react-dom|@testing-library\/react|@testing-library\/dom|zustand|@forge\/bridge)(\/.*)?$/,
        replacement: `${localModules}$1$2`,
      },
    ],
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
  test: {
    include: ['../../tests/p1-map/**/*.test.{js,jsx}'],
    environment: 'node',
  },
  server: {
    fs: { allow: ['../..'] },
  },
});
