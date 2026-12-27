import { expect, OTHER, ROAD, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test('8.4, 8.6: dragging the road tilts the view and takes away the hint about it, and dragging it back returns to overhead', async ({ game }) => {
  const hint = game.page.locator('#hint');
  await expect(hint).toBeVisible();
  const overhead = await game.picture();
  await game.drag(ROAD, [4.7, 2]);
  expect(await game.alike(await game.picture(), overhead)).toBe(false);
  await expect(hint).toBeHidden();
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

test('8.6, 8.8: dragging the road sideways turns the board and takes away the hint about it, and dragging it back puts it straight', async ({ game }) => {
  await expect(game.page.getByText('Drag the road up to tilt the view, or sideways to turn the board.')).toBeVisible();
  const straight = await game.picture();
  // Half of the board's width is a quarter turn. The road below the middle goes to the right with the pointer.
  await game.drag([0.6, 4.5], [4.6, 4.5]);
  const turned = await game.picture();
  expect(await game.alike(turned, straight)).toBe(false);
  await expect(game.page.locator('#hint')).toBeHidden();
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

test("8.9: EXIT faces the cabrio's driver", async ({ game }) => {
  // The driver sees the E on the left, which is at the top of the screen, and the T on the right. This looks at the places
  // that only have paint on them if the word is that way around: the upright of the E, and the ends of the bar of the T.
  const [left, right] = [2.14, 2.87];
  const [near, middle, far] = [6.6, 6.75, 7.13];
  const bright = async (x: number, z: number) => await game.brightness([x, z]) > 125;
  expect(await bright(middle, left)).toBe(true);
  expect(await bright(middle, right)).toBe(false);
  expect(await bright(far, right)).toBe(true);
  expect(await bright(near, right)).toBe(false);
});

test.describe('on a narrow screen', () => {
  test('8.7: the page does not scroll sideways', async ({ game }) => {
    for (const width of [320, 390, 768, 1280]) {
      await game.page.setViewportSize({ width, height: 800 });
      expect(await game.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test('8.7: the message for a solved level fits on the board', async ({ game }) => {
    await game.page.setViewportSize({ width: 320, height: 640 });
    await game.drag(OTHER, [3, 5.5]);
    await game.solve();
    await expect(game.win).toBeVisible();
    const [board, sign] = await Promise.all([game.page.locator('#board').boundingBox(), game.page.locator('#win .sign').boundingBox()]);
    expect(sign!.x).toBeGreaterThanOrEqual(board!.x);
    expect(sign!.y).toBeGreaterThanOrEqual(board!.y);
    expect(sign!.x + sign!.width).toBeLessThanOrEqual(board!.x + board!.width);
    expect(sign!.y + sign!.height).toBeLessThanOrEqual(board!.y + board!.height);
  });
});
