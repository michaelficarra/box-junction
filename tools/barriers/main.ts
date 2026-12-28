import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { build, type Rolldown } from 'vite';
import { inRepo } from '../pack/files.ts';

/** The pictures to make, with the size of each beside the first. */
const PICTURES = [{ file: 'concrete.webp', size: 1 }, { file: 'concrete-small.webp', size: 0.5 }];
/** How many pixels the first one has to a cell, which is enough for a barrier at the front of a large, sharp screen. */
const DETAIL = 320;
/** With any less than this, the fine grain begins to smear. */
const QUALITY = 0.8;

// Paints the concrete of the barriers in a browser, because it needs WebGL, and saves the pictures that the game loads.
const { output } = await build({
  configFile: false, root: inRepo(''), publicDir: false, logLevel: 'error',
  build: { write: false, minify: false, target: 'esnext', lib: { entry: inRepo('tools/barriers/paint.ts'), formats: ['iife'], name: 'barriers' } },
}).then(built => (built as Rolldown.RolldownOutput[])[0]);

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
  await page.addScriptTag({ content: output[0].code });
  const pictures = await page.evaluate(options => (window as unknown as { barriers: typeof import('./paint.ts') }).barriers.paint(options), {
    detail: DETAIL, quality: QUALITY, sizes: PICTURES.map(({ size }) => size),
  });
  for (const [i, { file }] of PICTURES.entries()) {
    const bytes = Buffer.from(pictures[i], 'base64');
    await writeFile(inRepo(`src/render/${file}`), bytes);
    console.log(`${file}: ${Math.round(bytes.length / 1024)} kB`);
  }
} finally {
  await browser.close();
}
