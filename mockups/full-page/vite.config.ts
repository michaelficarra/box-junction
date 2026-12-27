import { defineConfig } from 'vite';

// Builds the mock-ups into a site of their own, along with the game's levels and vehicles. From the project root:
// npx vite build mockups/full-page --outDir <somewhere>
export default defineConfig({
  base: './',
  publicDir: '../../public',
  build: { target: 'es2024', assetsInlineLimit: 0, emptyOutDir: true, rollupOptions: { input: ['mockups/full-page/index.html', 'mockups/full-page/play.html'] } },
  worker: { format: 'es' },
});
