import { DEFAULT_COUNT, EASY, expect, test } from './page.ts';

const NOT_LOADED = 'That level could not be loaded. Check your connection, and then try again.';

test.describe('without some of the files', () => {
  test.use({ expectedErrors: /Failed to load resource|The level library failed/ });

  test('10.1: a level that is missing says so, and leaves the current one in place', async ({ game }) => {
    await game.open();
    await expect(game.button('Random')).toBeEnabled();
    await game.page.route('**/data/**', route => route.abort());
    await game.button('Random').click();
    await expect(game.message).toHaveText(NOT_LOADED);
    await expect(game.best).toHaveText('Best possible: 2');
    await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
  });

  test('10.1: a level that is damaged says so too', async ({ game }) => {
    await game.open();
    await expect(game.button('Random')).toBeEnabled();
    await game.page.route('**/data/**', async route => {
      const response = await route.fetch();
      const body = await response.body();
      body[body.length >> 1] ^= 1;
      await route.fulfill({ response, body });
    });
    await game.button('Random').click();
    await expect(game.message).toHaveText(NOT_LOADED);
    await expect(game.best).toHaveText('Best possible: 2');
  });

  test('10.2: Try again opens the same level from a link', async ({ game }) => {
    await game.page.route('**/models/**/tanker.bin', route => route.abort());
    await game.page.goto(`#${EASY}`);
    await expect(game.message).toHaveText(NOT_LOADED);
    await game.page.unroute('**/models/**/tanker.bin');
    await game.button('Try again').click();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.best).toHaveText('Best possible: 2');
    await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
    await expect(game.message).toBeEmpty();
    await expect(game.button('Try again')).toBeHidden();
  });

  test('10.2, 10.3: Try again opens a first level when there is no link', async ({ game }) => {
    await game.page.route('**/data/**', route => route.abort());
    await game.page.goto('');
    await expect(game.message).toHaveText(NOT_LOADED);
    await game.page.unroute('**/data/**');
    await game.button('Try again').click();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.message).toBeEmpty();
  });

  test('7.4, 10.3: a link works without the list of levels, which can be asked for again', async ({ game }) => {
    await game.page.route('**/data/**', route => route.abort());
    await game.open();
    await expect(game.page.getByText('The list of levels could not be loaded.')).toBeVisible();
    await expect(game.button('Random')).toBeDisabled();
    await expect(game.difficulty).toHaveText('Difficulty: 1 of 10');
    await game.page.unroute('**/data/**');
    await game.button('Try again').click();
    await expect(game.count).toHaveText(DEFAULT_COUNT);
    await expect(game.button('Random')).toBeEnabled();
  });

  test('10.7: a level can be played without the pictures of the concrete and the asphalt', async ({ game }) => {
    const missing: string[] = [];
    await game.page.route(/\/(concrete|asphalt)-.*\.webp$/, route => {
      missing.push(route.request().url());
      return route.abort();
    });
    await game.open();
    expect(missing).toHaveLength(4);
    await expect(game.message).toBeEmpty();
    await game.solve();
    await expect(game.win).toBeVisible();
  });
});

test.describe('without 3D', () => {
  test.use({ expectedErrors: /Error creating WebGL context/ });

  test('10.4: the page explains why there is no board, and hides whatever needs one', async ({ game }) => {
    await game.page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await game.page.goto(`#${EASY}`);
    await expect(game.message).toHaveText('The board needs WebGL, which this browser has turned off or does not support.');
    await expect(game.board).toBeHidden();
    for (const name of ['Random', 'Filters', 'Undo', 'Show solution']) await expect(game.button(name)).toBeHidden();
  });
});

test('10.5: the board comes back after the browser takes its graphics memory away', async ({ game }) => {
  await game.open();
  const before = await game.picture();
  await game.board.evaluate(async (canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    const restored = new Promise(resolve => { canvas.addEventListener('webglcontextrestored', resolve); });
    extension.loseContext();
    await new Promise(resolve => { setTimeout(resolve, 100); });
    extension.restoreContext();
    await restored;
  });
  expect(await game.alike(await game.picture(), before)).toBe(true);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('10.6: the page says that the game needs it', async ({ game }) => {
    await game.page.goto('');
    const notice = game.page.locator('noscript');
    await expect(notice).toBeVisible();
    // Playwright takes this kind of element to have no text, even when it shows some.
    expect(await notice.evaluate(element => element.textContent)).toBe('Box Junction needs JavaScript.');
  });
});
