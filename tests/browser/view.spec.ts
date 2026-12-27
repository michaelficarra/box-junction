import { expect, OTHER, ROAD, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test('8.4, 8.6: dragging the road tilts the view and takes away the hint about it, and dragging it back returns to overhead', async ({ game }) => {
  const hint = game.page.getByText('Drag the road up to tilt the view.');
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
