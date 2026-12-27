import { expect, OTHER, ROAD, test, type GamePage } from './page.ts';

test.beforeEach(({ game }) => game.open());

test('8.4: dragging the road tilts the view, and dragging it back returns to overhead', async ({ game }) => {
  const overhead = await game.picture();
  await game.drag(ROAD, [4.7, 2]);
  expect(await game.alike(await game.picture(), overhead)).toBe(false);
  await game.drag([4.7, 0.5], [4.7, 6]);
  expect(await game.alike(await game.picture(), overhead)).toBe(true);
  await expect(game.moves).toHaveText('0 moves');
});

test('8.4: the up and down arrow keys tilt the view when no vehicle is chosen', async ({ game }) => {
  await game.board.focus();
  const overhead = await game.picture();
  await game.board.press('ArrowUp');
  expect(await game.alike(await game.picture(), overhead)).toBe(false);
  await game.board.press('ArrowDown');
  expect(await game.alike(await game.picture(), overhead)).toBe(true);
});

test('8.8: dragging the road sideways turns the board, and dragging it back puts it straight', async ({ game }) => {
  const straight = await game.picture();
  // Dragging the road by 4 cells is a quarter turn. The road below the middle goes to the right with the pointer.
  await game.drag([0.6, 4.5], [4.6, 4.5]);
  const turned = await game.picture();
  expect(await game.alike(turned, straight)).toBe(false);
  await game.drag([4.6, 4.5], [0.6, 4.5]);
  expect(await game.alike(await game.picture(), straight)).toBe(true);
  // To turn the same way from above the middle, the road has to go to the left. This stops a little short of straight.
  await game.drag([4.6, 0.5], [0.8, 0.5]);
  expect(await game.alike(await game.picture(), turned)).toBe(true);
  await expect(game.moves).toHaveText('0 moves');
});

test('8.8: the left and right arrow keys turn the board when no vehicle is chosen, and it can go all the way around', async ({ game }) => {
  await game.board.focus();
  const straight = await game.picture();
  await game.board.press('ArrowLeft');
  expect(await game.alike(await game.picture(), straight)).toBe(false);
  await game.board.press('ArrowRight');
  expect(await game.alike(await game.picture(), straight)).toBe(true);
  for (let i = 0; i < 4; i++) await game.turn();
  expect(await game.alike(await game.picture(), straight)).toBe(true);
});

test("8.9: EXIT faces the cabrio's driver, and the arrow above it points out", async ({ game }) => {
  // The driver sees the E on the left, which is at the top of the screen, and the T on the right. This looks at the places
  // that only have paint on them if the word is that way around: the upright of the E, and the ends of the bar of the T.
  // Its bar is so thin that a place at its very end would be partly road, so `bar` is a little further in than `right`.
  const [left, bar, right] = [2.096, 2.89, 2.93];
  const [near, middle, far] = [6.21, 6.36, 6.774];
  const bright = async (x: number, z: number) => await game.brightness([x, z]) > 125;
  expect(await bright(middle, left)).toBe(true);
  expect(await bright(middle, right)).toBe(false);
  expect(await bright(far, bar)).toBe(true);
  expect(await bright(near, right)).toBe(false);
  // The arrow is wide at the back of its head, and narrow both before that and towards its tip.
  for (const side of [2.37, 2.63]) {
    expect(await bright(7, side)).toBe(false);
    expect(await bright(7.19, side)).toBe(true);
    expect(await bright(7.39, side)).toBe(false);
  }
  expect(await bright(7, 2.5)).toBe(true);
});

test.describe('on every size of screen', () => {
  /** Phones, tablets, and computers, with the phones and tablets held both ways. */
  const SIZES = [[320, 480], [360, 560], [390, 664], [412, 839], [568, 320], [664, 390], [844, 390], [768, 1024], [1024, 768], [1000, 860], [1280, 720], [1920, 1080], [2560, 1080]];

  /** Finds everything that takes up room on the page, and whatever is wrong with where it is. */
  const misplaced = (game: GamePage) => game.page.evaluate(() => {
    const boxes = [...document.querySelectorAll('h1, button, input, #moves, #best, #step, #message, #unlisted p, .board')].filter(element => element.checkVisibility() && element.clientHeight).map(element => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { name: element.id || element.className || element.localName, left, right, top, bottom, spills: element.scrollWidth > element.clientWidth + 1 && element.localName === 'button' };
    });
    // Text and pictures can be placed at a fraction of a pixel.
    const slack = 0.5;
    const outside = boxes.filter(({ left, right, top, bottom }) => left < -slack || top < -slack || right > innerWidth + slack || bottom > innerHeight + slack);
    const overlapping = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => a.left < b.right - slack && b.left < a.right - slack && a.top < b.bottom - slack && b.top < a.bottom - slack).map(b => `${a.name} and ${b.name}`));
    const { scrollWidth, scrollHeight } = document.documentElement;
    return {
      outside: outside.map(({ name }) => name), overlapping, spilling: boxes.filter(({ spills }) => spills).map(({ name }) => name),
      scrolls: scrollWidth > innerWidth || scrollHeight > innerHeight,
    };
  });
  const NOTHING = { outside: [], overlapping: [], spilling: [], scrolls: false };

  test('8.5, 8.7: everything fits in the window, and nothing covers the board', async ({ game }) => {
    for (const [width, height] of SIZES) {
      await game.page.setViewportSize({ width, height });
      expect(await misplaced(game), `at ${width} × ${height}`).toEqual(NOTHING);
    }
    // Without a graphics card, a large window takes far too long to draw for a solution to play in it.
    await game.page.setViewportSize({ width: 320, height: 480 });
    await game.button('Show solution').click();
    await expect(game.button('Replay')).toBeVisible();
    for (const [width, height] of SIZES) {
      await game.page.setViewportSize({ width, height });
      expect(await misplaced(game), `at ${width} × ${height}, with the solution open`).toEqual(NOTHING);
    }
  });

  test.describe('without some of the files', () => {
    test.use({ expectedErrors: /Failed to load resource|The level library failed/ });

    /** Checks every size of screen while the page says that something is wrong. */
    const checkAll = async (game: GamePage) => {
      for (const [width, height] of SIZES) {
        await game.page.setViewportSize({ width, height });
        expect(await misplaced(game), `at ${width} × ${height}`).toEqual(NOTHING);
      }
    };

    test('8.5: a message about a level does not cover the board', async ({ game }) => {
      await expect(game.button('Random')).toBeEnabled();
      await game.page.route('**/data/**', route => route.abort());
      await game.button('Random').click();
      await expect(game.message).toHaveText(/could not be loaded/);
      await checkAll(game);
    });

    test('8.5: a message about the list of levels does not cover the board', async ({ game }) => {
      await game.page.route('**/data/**', route => route.abort());
      await game.page.reload();
      await expect(game.page.getByText('The list of levels could not be loaded.')).toBeVisible();
      await expect(game.moves).toHaveText('0 moves');
      await checkAll(game);
    });
  });

  test('6.14, 8.7: the filters fit in the window, and leave Random in reach', async ({ game }) => {
    await game.openFilters();
    for (const [width, height] of SIZES) {
      await game.page.setViewportSize({ width, height });
      const [filters, random] = await Promise.all([game.page.locator('#find').boundingBox(), game.button('Random').boundingBox()]);
      const [right, bottom] = [filters!.x + filters!.width, filters!.y + filters!.height];
      expect(Math.min(filters!.x, filters!.y, width - right, height - bottom), `at ${width} × ${height}`).toBeGreaterThanOrEqual(0);
      expect(right <= random!.x || bottom <= random!.y, `beside or above Random at ${width} × ${height}`).toBe(true);
    }
  });

  test('8.7: the message for a solved level fits on the board', async ({ game }) => {
    await game.page.setViewportSize({ width: 320, height: 560 });
    await game.drag(OTHER, [3, 5.5]);
    await game.solve();
    await expect(game.win).toBeVisible();
    const [board, sign] = await Promise.all([game.clear.boundingBox(), game.page.locator('#win .sign').boundingBox()]);
    expect(sign!.x).toBeGreaterThanOrEqual(board!.x);
    expect(sign!.y).toBeGreaterThanOrEqual(board!.y);
    expect(sign!.x + sign!.width).toBeLessThanOrEqual(board!.x + board!.width);
    expect(sign!.y + sign!.height).toBeLessThanOrEqual(board!.y + board!.height);
  });
});
