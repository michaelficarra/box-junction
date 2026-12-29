import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { CABRIO, CAR, expect, OTHER, OUTSIDE, ROAD, test, type GamePage } from './page.ts';

test.beforeEach(({ game }) => game.open());

/** Whether the board looks as it did in a picture, once whatever is under way has come to an end. */
const looksLike = (game: GamePage, picture: Buffer) => expect.poll(async () => game.alike(await game.picture(), picture));

test('8.4: scrolling up tilts the view, and scrolling down returns to overhead', async ({ game, isMobile, browserName }) => {
  test.skip(isMobile && browserName === 'webkit', 'Playwright has no scroll wheel for phones with Safari');
  const overhead = await game.picture();
  await game.point(ROAD);
  await game.page.mouse.wheel(0, -300);
  await looksLike(game, overhead).toBe(false);
  await game.page.mouse.wheel(0, 2000);
  await looksLike(game, overhead).toBe(true);
});

test('8.4: dragging up and down with Shift held tilts the view, on the road or on a vehicle', async ({ game }) => {
  const overhead = await game.picture();
  await game.page.keyboard.down('Shift');
  for (const [x, z] of [ROAD, CAR]) {
    await game.drag([x, z], [x, z - 2]);
    await looksLike(game, overhead).toBe(false);
    await game.drag([x, z], [x, z + 3]);
    await looksLike(game, overhead).toBe(true);
  }
  await expect(game.moves).toHaveText('0 moves');
});

test('8.4: Shift only matters to a drag when it begins', async ({ game }) => {
  /** Drags from outside the barriers, with Shift held for either half of the way. */
  const drag = async (...held: readonly [boolean, boolean]) => {
    const shift = (down: boolean) => game.page.keyboard[down ? 'down' : 'up']('Shift');
    await game.point(OUTSIDE);
    await shift(held[0]);
    await game.page.mouse.down();
    await game.point([6.6, 3.6], 4);
    await shift(held[1]);
    await game.point([6.2, 2.8], 4);
    await game.page.mouse.up();
    await shift(false);
    const picture = await game.picture();
    await game.page.reload();
    await expect(game.moves).toHaveText('0 moves');
    return picture;
  };
  const [tilted, turned] = [await drag(true, true), await drag(false, false)];
  expect(await game.alike(tilted, turned)).toBe(false);
  expect(await game.alike(await drag(true, false), tilted)).toBe(true);
  expect(await game.alike(await drag(false, true), turned)).toBe(true);
});

test.describe('with 2 fingers', () => {
  test.skip(({ hasTouch, browserName }) => !hasTouch || browserName !== 'chromium', 'Only Chromium can imitate fingers that move');

  test('8.4: moving them up and down tilts the view, even if one of them is on a vehicle', async ({ game }) => {
    const overhead = await game.picture();
    await game.touch([CAR], [CAR, ROAD], [[3.5, 0], [4.7, 2.5]]);
    await looksLike(game, overhead).toBe(false);
    await game.touch([ROAD], [ROAD, CAR], [[4.7, 7.5], [3.5, 5]]);
    await looksLike(game, overhead).toBe(true);
    await expect(game.moves).toHaveText('0 moves');
  });

  test('8.4: a second finger does not stop a vehicle that is already on its way', async ({ game }) => {
    await game.touch([CAR], [[3.5, 4]], [[3.5, 4], ROAD], [[3.5, 5], [4.7, 5.5]]);
    await expect(game.announced).toHaveText(/moved down 3\.$/);
  });
});

test('8.4: the up and down arrow keys tilt the view when no vehicle is chosen', async ({ game }) => {
  await game.board.focus();
  const overhead = await game.picture();
  await game.board.press('ArrowUp');
  expect(await game.alike(await game.picture(), overhead)).toBe(false);
  await game.board.press('ArrowDown');
  expect(await game.alike(await game.picture(), overhead)).toBe(true);
});

// A separate test for each place, because a slow computer can take over a second to draw each step of a drag.
for (const [side, place] of [['the exit', OUTSIDE], ['the top', [3.5, -0.9]], ['the left', [-0.8, 3.5]], ['the bottom', [2.5, 6.9]], ['a barrier', [6.3, 5]]] as const) {
  test(`8.8: the road goes around the middle of the board with the pointer, from ${side}`, async ({ game }) => {
    const straight = await game.picture();
    await game.board.focus();
    for (let i = 0; i < 6; i++) await game.board.press('ArrowRight');
    // The mark around the board that has the keyboard's focus would be in the picture.
    await game.board.blur();
    const quarter = await game.picture();
    await game.board.focus();
    for (let i = 0; i < 6; i++) await game.board.press('ArrowLeft');
    await game.dragAround(place, 1);
    await looksLike(game, quarter).toBe(true);
    await game.dragAround(place, -1);
    await looksLike(game, straight).toBe(true);
    await expect(game.moves).toHaveText('0 moves');
  });
}

test('8.8: a drag that begins on empty road inside the barriers does not turn the board, even if it goes outside them', async ({ game }) => {
  const straight = await game.picture();
  await game.drag(ROAD, [2, 4.5]);
  await game.drag(ROAD, OUTSIDE);
  await game.drag(ROAD, [4.7, 7]);
  expect(await game.alike(await game.picture(), straight)).toBe(true);
  await expect(game.moves).toHaveText('0 moves');
});

test('8.4, 8.8: the road stays with the pointer when someone scrolls in the middle of a drag', async ({ game, isMobile, browserName }) => {
  test.skip(isMobile && browserName === 'webkit', 'Playwright has no scroll wheel for phones with Safari');
  await game.board.focus();
  for (let i = 0; i < 8; i++) await game.board.press('ArrowUp');
  for (let i = 0; i < 6; i++) await game.board.press('ArrowRight');
  await game.board.blur();
  const turned = await game.picture();
  await game.page.reload();
  await expect(game.moves).toHaveText('0 moves');
  await game.dragAround(OUTSIDE, 1, () => game.scrollUp());
  await looksLike(game, turned).toBe(true);
});

test('8.12: the gold of the cabrio reflects a car beside it, until that car moves away', async ({ game }) => {
  // The car is below the cabrio, where its shadow falls away from it.
  await game.open(boardId(parseBoard('ooooooooooooAAooooBBoooooooooooooooo')));
  await expect(game.best).toHaveText('Best possible: 1');
  const [from, to] = [await game.inWindow([0.1, 2.1]), await game.inWindow([1.9, 2.9])];
  const cabrio = async () => {
    await game.picture();
    return game.page.screenshot({ clip: { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y } });
  };
  const beside = await cabrio();
  await game.point([1, 3.5]);
  await game.page.mouse.down();
  await game.point([5, 3.5]);
  expect(await game.alike(await cabrio(), beside)).toBe(false);
  await game.point([1, 3.5]);
  await game.page.mouse.up();
  expect(await game.alike(await cabrio(), beside)).toBe(true);
});

test('8.8: the board stays wherever the drag leaves it, and can go all the way around', async ({ game }) => {
  const straight = await game.picture();
  await game.dragAround(OUTSIDE, 1 / 3);
  // The pointer only has the shape for a vehicle where there is one.
  for (const [place, shape] of [[CAR, 'grab'], [OTHER, 'grab'], [[2.5, 5.5], 'default'], [[3.5, 3.5], 'default']] as const) {
    await game.point(place);
    await expect(game.board).toHaveCSS('cursor', shape);
  }
  await game.dragAround(OUTSIDE, 11 / 3);
  await looksLike(game, straight).toBe(true);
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

test('8.11: the shape of the pointer shows what a drag would do', async ({ game }) => {
  const shape = (cursor: string) => expect(game.board).toHaveCSS('cursor', cursor);
  const { keyboard, mouse } = game.page;
  await game.point(ROAD);
  await shape('default');
  await game.point(OUTSIDE);
  await shape('move');
  await game.point(CAR);
  await shape('grab');
  // Shift changes it at once, without waiting for the pointer to move.
  await keyboard.down('Shift');
  await shape('ns-resize');
  await keyboard.up('Shift');
  await shape('grab');

  // While a drag is under way, it shows what that one is doing.
  await mouse.down();
  await game.point([3.5, 2.2]);
  await shape('grabbing');
  await keyboard.down('Shift');
  await shape('grabbing');
  await mouse.up();
  await shape('ns-resize');
  await mouse.down();
  await keyboard.up('Shift');
  await shape('ns-resize');
  await mouse.up();
  await shape('grab');
});

test("8.9: EXIT faces the cabrio's driver, and the arrow above it points out", async ({ game }) => {
  // The driver sees the E on the left, which is at the top of the screen, and the T on the right. This looks at the places
  // that only have paint on them if the word is that way around: the upright of the E, and the end of the bar of the T.
  const [left, right] = [2.045, 2.945];
  const [near, middle, far] = [6.196, 6.36, 6.804];
  const bright = async (x: number, z: number) => await game.brightness([x, z]) > 115;
  expect(await bright(middle, left)).toBe(true);
  expect(await bright(middle, right)).toBe(false);
  expect(await bright(far, right)).toBe(true);
  expect(await bright(near, right)).toBe(false);
  // The arrow is wide at the back of its head, and narrow both before that and towards its tip.
  for (const side of [2.375, 2.625]) {
    expect(await bright(7.1, side)).toBe(false);
    expect(await bright(7.36, side)).toBe(true);
    expect(await bright(7.53, side)).toBe(false);
  }
  expect(await bright(7.1, 2.5)).toBe(true);
});

test.describe('on every size of screen', () => {
  /** Phones, tablets, and computers, with the phones and tablets held both ways. */
  const SIZES = [[320, 480], [360, 560], [390, 664], [412, 839], [568, 320], [640, 360], [664, 390], [844, 390], [900, 460], [768, 1024], [1024, 768], [1000, 860], [1280, 720], [1920, 1080], [2560, 1080]];

  /** Finds everything that takes up room on the page, and whatever is wrong with where it is. */
  const misplaced = (game: GamePage) => game.page.evaluate(() => {
    const boxes = [...document.querySelectorAll('h1, button, input, #moves, #best, #difficulty, #step, #message, #unlisted p, .board, #editing p, #verdict')].filter(element => element.checkVisibility() && element.clientHeight).map(element => {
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

  test('8.5, 8.7: so does the level editor, whatever it says about the level', async ({ game }) => {
    await game.edit();
    /** The cross belongs on the board, so it is out of the way for this. */
    const checkAll = async (when: string) => {
      await game.board.press('Space');
      await game.board.press('Escape');
      for (const [width, height] of SIZES) {
        await game.page.setViewportSize({ width, height });
        expect(await misplaced(game), `at ${width} × ${height}, ${when}`).toEqual(NOTHING);
      }
      // Without a graphics card, anything on the move takes far too long to draw in a large window.
      await game.page.setViewportSize({ width: 390, height: 664 });
    };
    await checkAll('with a way out');
    await game.drag(CAR, [3.5, 1]);
    await game.drag(CABRIO, [5, 2.5]);
    await expect(game.verdict).toHaveText(/^Already out/);
    await checkAll('with the cabrio at the exit');
    await game.drag([5, 2.5], CABRIO);
    await game.drag([3.5, 1], CAR);
    await game.tap([3.5, 0.5]);
    await game.tap([3.5, 3.5]);
    await expect(game.verdict).toHaveText(/^No way out/);
    await checkAll('with no way out');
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

  test('6.14, 8.7: the filters fit in the window, and leave Random in reach and the numbers in view', async ({ game }) => {
    await game.openFilters();
    for (const [width, height] of SIZES) {
      await game.page.setViewportSize({ width, height });
      const [filters, random] = await Promise.all([game.page.locator('#find').boundingBox(), game.button('Random').boundingBox()]);
      const [right, bottom] = [filters!.x + filters!.width, filters!.y + filters!.height];
      expect(Math.min(filters!.x, filters!.y, width - right, height - bottom), `at ${width} × ${height}`).toBeGreaterThanOrEqual(0);
      expect(right <= random!.x || bottom <= random!.y, `beside or above Random at ${width} × ${height}`).toBe(true);
      // The smallest phones have no room for them.
      if (height > width && height < 600) continue;
      for (const part of [game.moves, game.best, game.difficulty]) {
        const number = (await part.boundingBox())!;
        expect(right <= number.x || filters!.y >= number.y + number.height, `beside or below the numbers at ${width} × ${height}`).toBe(true);
      }
    }
  });

  test('6.16: each filter is as wide as the panel on a large screen, and they are in 2 columns on a phone', async ({ game }) => {
    await game.openFilters();
    for (const [width, height] of SIZES) {
      await game.page.setViewportSize({ width, height });
      const { room, widths, scrolls } = await game.page.locator('#find').evaluate(panel => {
        const { paddingLeft, paddingRight } = getComputedStyle(panel);
        return {
          room: panel.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight),
          widths: [...panel.querySelectorAll('fieldset')].map(filter => filter.getBoundingClientRect().width),
          scrolls: panel.scrollHeight > panel.clientHeight,
        };
      });
      const large = Math.min(width, height) >= 700;
      expect(widths.map(filter => Math.round(room / filter)), `at ${width} × ${height}`).toEqual(widths.map(() => large ? 1 : 2));
      expect(scrolls, `at ${width} × ${height}`).toBe(false);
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
