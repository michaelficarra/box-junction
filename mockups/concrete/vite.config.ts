import { defineConfig } from 'vite';

// Builds the mock-up into a site of its own, along with the game's vehicles. From the project root:
// npx vite build mockups/concrete --outDir <somewhere>
export default defineConfig({
  base: './',
  publicDir: '../../public',
  build: { target: 'es2024', assetsInlineLimit: 0, emptyOutDir: true },
  worker: { format: 'es' },
});
