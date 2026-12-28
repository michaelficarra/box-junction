import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths let the site work under any sub-path, whatever the GitHub repo is called.
  base: './',
  // The page has 1 script and preloads nothing, so it does without the code that Vite adds for browsers that cannot preload.
  build: { target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  worker: { format: 'es' },
  // Some tests explore clusters with tens of thousands of arrangements, which can take a while on a busy computer.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
