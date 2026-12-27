import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths let the site work under any sub-path, whatever the GitHub repo is called.
  base: './',
  build: { target: 'es2023', assetsInlineLimit: 0 },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
