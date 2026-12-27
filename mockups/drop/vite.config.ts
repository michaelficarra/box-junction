import { defineConfig } from 'vite';

// Builds the mock-ups into a site of their own, along with the game's vehicles. From the project root:
// npx vite build mockups/drop --outDir <somewhere>
export default defineConfig({
  base: './',
  publicDir: '../../public',
  build: { target: 'es2024', assetsInlineLimit: 0, emptyOutDir: true, rollupOptions: { input: ['mockups/drop/index.html', 'mockups/drop/play.html'] } },
  worker: { format: 'es' },
});
