import { CABRIO, CAR, expect, OTHER, type Place, ROAD, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test.describe('dragging', () => {
  test('2.1: a vehicle only slides along its own length', async ({ game }) => {
    await game.drag(OTHER, [1, 3.5]);
    await expect(game.moves).toHaveText('0 moves');
  });

  test('2.3, 2.4: a mouse drags a vehicle as far as whatever is in its way', async ({ game }) => {
    await game.drag(CABRIO, [5.5, 2.5]);
    await expect(game.announced).toHaveText('Gold cabrio moved right 1.');
  });

  test('2.4: a finger drags vehicles without scrolling the page', async ({ game, hasTouch, browserName }) => {
    test.skip(!hasTouch || browserName !== 'chromium', 'Only Chromium can imitate a finger that moves');
    await game.swipe(CAR, [3.5, 5]);
    await expect(game.announced).toHaveText(/moved down 3\.$/);
    await game.swipe(ROAD, [4.7, 2]);
    await expect(game.moves).toHaveText('1 move');
    expect(await game.page.evaluate(() => scrollY)).toBe(0);
  });

  test('2.5: a vehicle follows the pointer when the view is tilted', async ({ game }) => {
    await game.tilt();
    await game.drag(CAR, [3.5, 5]);
    await expect(game.announced).toHaveText(/moved down 3\.$/);
    await game.drag(OTHER, [2, 5.5]);
    await expect(game.announced).toHaveText(/moved right 1\.$/);
  });

  test('2.5, 9.9: a vehicle follows the pointer when the board is turned', async ({ game }) => {
    await game.tilt();
    await game.turn();
    // The exit is at the top now, so what was down is to the right, and what was right is up.
    await game.drag(CAR, [3.5, 5]);
    await expect(game.announced).toHaveText(/moved right 3\.$/);
    await game.drag(OTHER, [2, 5.5]);
    await expect(game.announced).toHaveText(/moved up 1\.$/);
  });

  test('2.7: the cells where a vehicle would land are marked until it is let go', async ({ game }) => {
    // The keyboard takes the car to the same place without marking where it lands.
    await game.board.press('Space');
    await game.board.press('Space');
    for (let i = 0; i < 3; i++) await game.board.press('ArrowDown');
    await expect(game.moves).toHaveText('1 move');
    await game.board.press('Escape');
    // The mark around the board that has the keyboard's focus would be in the picture.
    await game.board.blur();
    const unmarked = await game.picture();
    await game.button('Reset').click();
    await game.picture();

    // The mark is brightest along its edge.
    const [above, below] = [[3.5, 3.09], [3.5, 5.91]] as const;
    await game.point(CAR);
    await game.page.mouse.down();
    // The car is just short of halfway between 2 cells, and then just past it.
    await game.point([3.5, 4.4]);
    const short = { above: await game.brightness(above), below: await game.brightness(below) };
    await game.point([3.5, 4.6]);
    const past = { above: await game.brightness(above), below: await game.brightness(below) };
    expect(short.above).toBeGreaterThan(past.above + 20);
    expect(past.below).toBeGreaterThan(short.below + 20);

    await game.page.mouse.up();
    expect(await game.alike(await game.picture(), unmarked)).toBe(true);
  });

  test('2.7: the way out is marked once letting go would solve the level', async ({ game }) => {
    const outside = [7.3, 2.91] as const;
    await game.drag(CAR, [3.5, 5]);
    await game.point(CABRIO);
    await game.page.mouse.down();
    await game.point([4.4, 2.5]);
    const short = await game.brightness(outside);
    await game.point([4.6, 2.5]);
    expect(await game.brightness(outside)).toBeGreaterThan(short + 20);
  });

  test('2.7: the mark is in the colour of the vehicle', async ({ game }) => {
    /** Drags a vehicle, and returns how much more red than blue that adds to a place on the road. */
    const warmth = async (vehicle: Place, to: Place, place: Place) => {
      const before = await game.colour(place);
      await game.point(vehicle);
      await game.page.mouse.down();
      await game.point(to);
      const after = await game.colour(place);
      await game.page.mouse.up();
      return (after.red - after.blue) - (before.red - before.blue);
    };
    // The car is a bluish green, and the cabrio is gold.
    expect(await warmth(CAR, [3.5, 4.6], [3.5, 5.91])).toBeLessThan(-10);
    expect(await warmth(CABRIO, [4.6, 2.5], [7.3, 2.91])).toBeGreaterThan(20);
  });

  test('2.9: a vehicle that is still sliding ends up in its cells when another one is grabbed', async ({ game }) => {
    await game.drag(CAR, [3.5, 5]);
    await game.point(OTHER);
    await game.page.mouse.down();
    const settled = await game.picture();
    await game.page.mouse.up();
    await game.button('Reset').click();
    await game.picture();

    // With the clock stopped, the car is let go between 2 cells and stays there until something else moves it.
    await game.stopClock();
    await game.drag(CAR, [3.5, 4.7]);
    await game.point(OTHER);
    await game.page.mouse.down();
    expect(await game.alike(await game.clear.screenshot(), settled)).toBe(true);
  });
});

test.describe('the keyboard', () => {
  test('2.10: can play the whole game', async ({ game }) => {
    await game.board.focus();
    await game.board.press('Space');
    await expect(game.announced).toHaveText(/^Gold cabrio, /);
    await game.board.press('Space');
    await expect(game.announced).toHaveText(/column 4, rows 2 to 3\./);
    await game.board.press('ArrowDown');
    await expect(game.announced).toHaveText(/moved down 1\.$/);
    await game.board.press('ArrowDown');
    // The car cannot go sideways, so this does nothing.
    await game.board.press('ArrowRight');
    await expect(game.moves).toHaveText('1 move');
    await game.board.press('Shift+Space');
    await expect(game.announced).toHaveText(/^Gold cabrio, /);
    // Once the cabrio is let go, the arrow keys no longer move it.
    await game.board.press('Escape');
    await game.board.press('ArrowRight');
    await expect(game.moves).toHaveText('1 move');
    await game.board.press('Space');
    for (let i = 0; i < 4; i++) await game.board.press('ArrowRight');
    await expect(game.win).toBeVisible();
  });

  test('2.12, 9.9: an arrow key slides a vehicle the way that it points, however the board is turned', async ({ game }) => {
    await game.turn();
    await game.board.press('Space');
    await game.board.press('Space');
    await expect(game.announced).toHaveText(/It can move left 1 or right 3\.$/);
    // The car was one that goes up and down until the board was turned.
    await game.board.press('ArrowDown');
    await expect(game.moves).toHaveText('0 moves');
    for (let i = 0; i < 3; i++) await game.board.press('ArrowRight');
    await expect(game.announced).toHaveText(/moved right 1\.$/);
    await game.board.press('Shift+Space');
    for (let i = 0; i < 4; i++) await game.board.press('ArrowUp');
    await expect(game.win).toBeVisible();
  });

  test('2.11: marks the vehicle that it chose, until that is let go', async ({ game }) => {
    await game.board.focus();
    const none = await game.picture();
    await game.board.press('Space');
    const first = await game.picture();
    expect(await game.alike(first, none)).toBe(false);
    await game.board.press('Space');
    expect(await game.alike(await game.picture(), first)).toBe(false);
    await game.board.press('Escape');
    expect(await game.alike(await game.picture(), none)).toBe(true);
  });
});

test('3.1, 3.4, 3.5, 3.6: the page counts moves, next to the fewest possible, and can take them back', async ({ game }) => {
  await expect(game.best).toHaveText('Best possible: 2');
  await expect(game.button('Undo')).toBeDisabled();
  await expect(game.button('Reset')).toBeDisabled();
  await game.drag(CAR, [3.5, 5]);
  await expect(game.moves).toHaveText('1 move');
  await game.drag(OTHER, [3, 5.5]);
  await game.drag(CABRIO, [2, 2.5]);
  await expect(game.moves).toHaveText('3 moves');
  await game.button('Undo').click();
  await expect(game.moves).toHaveText('2 moves');
  await game.button('Reset').click();
  await expect(game.moves).toHaveText('0 moves');
  await expect(game.button('Undo')).toBeDisabled();
  await expect(game.button('Reset')).toBeDisabled();
});
