import { defineConfig } from 'vite';

// Builds the mock-ups into a site of their own, along with the game's levels and vehicles. From the project root:
// npx vite build mockups/colours --outDir <somewhere>
export default defineConfig({
  base: './',
  publicDir: '../../public',
  build: { target: 'es2024', assetsInlineLimit: 0, emptyOutDir: true, rollupOptions: { input: ['mockups/colours/index.html', 'mockups/colours/play.html'] } },
  worker: { format: 'es' },
});
