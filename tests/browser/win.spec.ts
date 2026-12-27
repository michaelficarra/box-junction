import { EASY, expect, OTHER, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test('a win in the fewest possible moves gets a message of its own', async ({ game }) => {
  await expect(game.win).toBeHidden();
  await game.solve();
  await expect(game.page.getByRole('group', { name: 'A perfect run!' })).toBeVisible();
  await expect(game.win).toContainText('You did it in 2 moves, the fewest possible.');
});

test('any other win says how many moves it could have taken', async ({ game }) => {
  await game.drag(OTHER, [3, 5.5]);
  await game.solve();
  await expect(game.page.getByRole('group', { name: 'You made it out!' })).toBeVisible();
  await expect(game.win).toContainText('You did it in 3 moves. The fewest possible is 2.');
});

test('Reset starts the level again', async ({ game }) => {
  await game.solve();
  await game.win.getByRole('button', { name: 'Reset' }).click();
  await expect(game.win).toBeHidden();
  await expect(game.moves).toHaveText('0 moves');
  // Wait for the vehicles to slide back, because only a vehicle's place on the screen can be grabbed.
  await game.picture();
  await game.solve();
  await expect(game.win).toBeVisible();
});

test('Random opens another level that matches the filters', async ({ game }) => {
  await expect(game.button('Random')).toBeEnabled();
  await game.page.getByRole('slider', { name: 'Fewest required moves' }).fill('40');
  await game.solve();
  await game.win.getByRole('button', { name: 'Random' }).click();
  await expect(game.win).toBeHidden();
  await expect(game.moves).toHaveText('0 moves');
  await expect(game.best).toHaveText(/^Best possible: [4-6]\d$/);
  await expect(game.page).not.toHaveURL(new RegExp(`#${EASY}$`));
});

test('Random is off when nothing matches the filters', async ({ game }) => {
  await expect(game.button('Random')).toBeEnabled();
  await game.button('Clear filters').click();
  await game.page.getByRole('slider', { name: 'Fewest trucks' }).fill('7');
  await game.page.getByRole('slider', { name: 'Fewest cars' }).fill('15');
  await game.board.focus();
  await game.solve();
  await expect(game.win.getByRole('button', { name: 'Random' })).toBeDisabled();
  await expect(game.win.getByRole('button', { name: 'Reset' })).toBeFocused();
});

test('Undo takes the message away along with the last move', async ({ game }) => {
  await game.solve();
  await expect(game.win).toBeVisible();
  await game.button('Undo').click();
  await expect(game.win).toBeHidden();
  await expect(game.moves).toHaveText('1 move');
});

test('watching the solution does not count as a win, and closing it brings a win back', async ({ game }) => {
  await game.button('Show solution').click();
  await expect(game.button('Replay')).toBeVisible();
  await expect(game.win).toBeHidden();
  await game.button('Close').click();
  await expect(game.win).toBeHidden();
  await game.solve();
  await expect(game.win).toBeVisible();
  await game.button('Show solution').click();
  await expect(game.win).toBeHidden();
  await game.button('Close').click();
  await expect(game.win).toBeVisible();
});

test('the message can be used from the keyboard, and gives the board back afterwards', async ({ game }) => {
  await expect(game.button('Random')).toBeEnabled();
  await game.board.focus();
  for (const key of ['Space', 'Space', 'ArrowDown', 'ArrowDown', 'Shift+Space', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await game.board.press(key);
  await expect(game.win.getByRole('button', { name: 'Random' })).toBeFocused();
  await game.win.getByRole('button', { name: 'Reset' }).press('Enter');
  await expect(game.win).toBeHidden();
  await expect(game.board).toBeFocused();
});

test('the message fits on the board, even on a narrow screen', async ({ game }) => {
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
