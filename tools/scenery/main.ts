import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { build, type Rolldown } from 'vite';
import { inRepo } from '../pack/files.ts';

/** What can be painted. Each has a `paint.ts` that returns its pictures in base64, by the names of their files. */
const SUBJECTS = ['barriers', 'asphalt'];

const wanted = process.argv.slice(2);
const unknown = wanted.filter(name => !SUBJECTS.includes(name));
if (unknown.length) throw new Error(`There is no ${unknown.join(' or ')} to paint, only ${SUBJECTS.join(' and ')}`);

// Paints the surfaces of the scenery in a browser, because that needs WebGL, and saves the pictures that the game loads.
const browser = await chromium.launch();
try {
  for (const subject of wanted.length ? wanted : SUBJECTS) {
    const [{ output }] = await build({
      configFile: false, root: inRepo(''), publicDir: false, logLevel: 'error',
      build: { write: false, minify: false, target: 'esnext', lib: { entry: inRepo(`tools/scenery/${subject}/paint.ts`), formats: ['iife'], name: 'subject' } },
    }) as Rolldown.RolldownOutput[];
    const page = await browser.newPage();
    page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
    await page.addScriptTag({ content: output[0].code });
    const pictures = await page.evaluate(() => (window as unknown as { subject: { paint(): Record<string, string> } }).subject.paint());
    for (const [file, picture] of Object.entries(pictures)) {
      const bytes = Buffer.from(picture, 'base64');
      await writeFile(inRepo(`src/render/${file}`), bytes);
      console.log(`${file}: ${Math.round(bytes.length / 1024)} kB`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
