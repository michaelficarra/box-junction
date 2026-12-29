import type { Page } from '@playwright/test';
import { EASY, expect, test } from './page.ts';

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
  const typefaces = () => page.evaluate(() => [...document.fonts].filter(({ family }) => /^\W?Barlow( Condensed)?\W?$/.test(family)).map(({ display, status }) => `${display}, ${status}`));
  expect(new Set(await typefaces())).toEqual(new Set(['block, loading']));
  releaseTypefaces();
  await expect.poll(async () => new Set(await typefaces())).toEqual(new Set(['block, loaded']));

  const after = await measure(page);
  expect(after).toHaveLength(before.length);
  // The words are not quite as wide without their typeface, which makes a little difference to whatever is beside them.
  const furthest = Math.max(...after.flatMap((part, i) => part.map((side, j) => Math.abs(side - before[i][j]))));
  expect(furthest).toBeLessThanOrEqual(4);
});

test('11.5: the page is drawn before the game keeps the browser busy', async ({ game }) => {
  const { page } = game;
  await page.addInitScript(() => {
    // Setting up a board can take this long on a slow computer, and nothing can be drawn in the meantime.
    const wrapped = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as () => RenderingContext | null;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...options: unknown[]) {
      if (options[0] === 'webgl2') {
        const { startTime } = performance.mark('busy');
        while (performance.now() < startTime + 2000);
      }
      return Reflect.apply(wrapped, this, options) as RenderingContext | null;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  // The styles come last, so the script is ready to go at the very moment that the page can first be drawn.
  const releaseStyles = await hold(page, 'css');
  const script = page.waitForEvent('requestfinished', request => request.url().endsWith('.js'));
  await page.goto('', { waitUntil: 'commit' });
  await script;
  releaseStyles();

  const time = (name: string) => page.evaluate(entry => performance.getEntriesByName(entry)[0]?.startTime, name);
  for (const name of ['first-contentful-paint', 'busy']) await expect.poll(() => time(name)).toBeGreaterThan(0);
  // A picture takes a moment to reach the screen, and by then the game can already have begun.
  expect(await time('first-contentful-paint') - await time('busy')).toBeLessThan(1000);
});

test.describe('11.6: the first board', () => {
  /** Notes how opaque the board is each time that the browser draws the page with a level in it. */
  const watch = (page: Page) => page.addInitScript(() => {
    const seen: number[] = Object.assign(window, { seen: [] }).seen;
    const look = () => {
      const [board, moves] = ['#board', '#moves'].map(part => document.querySelector(part));
      if (board && /moves?$/.test(moves!.textContent)) seen.push(Number(getComputedStyle(board).opacity));
      requestAnimationFrame(look);
    };
    look();
  });
  /** Takes what has been noted so far, once the board has been there in full. */
  const seen = async (page: Page) => {
    const take = () => page.evaluate(() => (window as unknown as { seen: number[] }).seen);
    await expect.poll(async () => (await take()).at(-1)).toBe(1);
    return take();
  };

  test('11.6: fades in, and the next one appears at once', async ({ game }) => {
    await watch(game.page);
    await game.open();
    const first = await seen(game.page);
    expect(first[0]).toBeLessThan(0.5);
    expect(first).toEqual(first.toSorted((a, b) => a - b));

    await game.button('Random').click();
    await expect(game.page).not.toHaveURL(new RegExp(`#${EASY}`));
    expect(new Set((await seen(game.page)).slice(first.length))).toEqual(new Set([1]));
  });

  test.describe('with less motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('11.6: appears at once', async ({ game }) => {
      await watch(game.page);
      await game.open();
      expect(new Set(await seen(game.page))).toEqual(new Set([1]));
    });
  });
});
