// Owner: P1 · 3D map
// Forge Custom UI serves build/ from a sub-path inside an iframe, so asset URLs must be relative (base: './').
// Everything is bundled: Forge's content security policy blocks CDNs.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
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
