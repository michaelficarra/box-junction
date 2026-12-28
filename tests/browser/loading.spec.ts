import type { Page } from '@playwright/test';
import { expect, test } from './page.ts';

/** Holds back every file with an ending, and returns a function that lets them through. */
async function hold(page: Page, ending: string): Promise<() => void> {
  let release = () => {};
  const released = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/*.${ending}`, async route => {
    await released;
    await route.continue();
  });
  return release;
}

/** Measures where each button and its icon are. About has no edges to see, so only its icon counts. */
const measure = (page: Page) => page.evaluate(() => [...document.querySelectorAll('button:not(#about-open), button svg')].map(part => {
  const { x, y, width, height } = part.getBoundingClientRect();
  return [x, y, width, height];
}));

test('11.5: the page looks right before its script and its typefaces arrive, and does not move when they do', async ({ game }) => {
  const { page } = game;
  await hold(page, 'js');
  const releaseTypefaces = await hold(page, 'woff2');
  await page.goto('', { waitUntil: 'commit' });
  await expect(game.button('Filters')).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(81, 76, 68)');
  const before = await measure(page);

  // A browser hides the words for as long as it waits for a typeface like this.
  const typefaces = () => page.evaluate(() => [...document.fonts].filter(({ family }) => !family.includes('stand-in')).map(({ display, status }) => `${display}, ${status}`));
  expect(new Set(await typefaces())).toEqual(new Set(['block, loading']));
  releaseTypefaces();
  await expect.poll(async () => new Set(await typefaces())).toEqual(new Set(['block, loaded']));

  const after = await measure(page);
  expect(after).toHaveLength(before.length);
  // The words are not quite as wide without their typeface, which makes a little difference to whatever is beside them.
  const furthest = Math.max(...after.flatMap((part, i) => part.map((side, j) => Math.abs(side - before[i][j]))));
  expect(furthest).toBeLessThanOrEqual(4);
});
