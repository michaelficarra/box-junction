import { CAR, EASY, expect, OTHER, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test('2.2, 4.1: the cabrio drives all the way out once it reaches the exit', async ({ game }) => {
  // The first place is just inside the exit. The other is on the road outside, where the cabrio's bonnet comes to a stop. The
  // cabrio is far brighter than the road in both.
  await game.drag(CAR, [3.5, 5]);
  await game.board.focus();
  await game.board.press('Space');
  for (let i = 0; i < 3; i++) await game.board.press('ArrowRight');
  await game.picture();
  const before = { inside: await game.brightness([4.6, 2.75]), outside: await game.brightness([7.45, 2.25]) };
  // The message would cover the board, so leave it out.
  await game.page.addStyleTag({ content: '#win { opacity: 0 !important; }' });
  await game.board.press('ArrowRight');
  await expect(game.moves).toHaveText('2 moves');
  await game.picture();
  expect(await game.brightness([4.6, 2.75])).toBeLessThan(before.inside - 20);
  expect(await game.brightness([7.45, 2.25])).toBeGreaterThan(before.outside + 20);
});

test.describe('the message', () => {
  test('4.2: says how many moves were made, and how few it could have taken', async ({ game }) => {
    await expect(game.win).toBeHidden();
    await game.drag(OTHER, [3, 5.5]);
    await game.solve();
    await expect(game.page.getByRole('group', { name: 'You made it out!' })).toBeVisible();
    await expect(game.win).toContainText('You did it in 3 moves. The fewest possible is 2.');
  });

  test('4.3: is a different one for the fewest possible moves', async ({ game }) => {
    await game.solve();
    await expect(game.page.getByRole('group', { name: 'A perfect run!' })).toBeVisible();
    await expect(game.win).toContainText('You did it in 2 moves, the fewest possible.');
  });

  test('4.4: keeps the vehicles from being moved', async ({ game }) => {
    await game.solve();
    await expect(game.win).toBeVisible();
    // Wait for the cabrio to finish driving out, and then try to pull it back.
    await game.picture();
    await game.drag([6.7, 2.5], [4, 2.5]);
    await game.drag(OTHER, [3, 5.5]);
    await expect(game.moves).toHaveText('2 moves');
    await expect(game.win).toBeVisible();
  });

  test('4.5: starts the level again with Reset', async ({ game }) => {
    await game.solve();
    await game.win.getByRole('button', { name: 'Reset' }).click();
    await expect(game.win).toBeHidden();
    await expect(game.moves).toHaveText('0 moves');
    // Wait for the vehicles to slide back, because only a vehicle's place on the screen can be grabbed.
    await game.picture();
    await game.solve();
    await expect(game.win).toBeVisible();
  });

  test('4.6: opens another level that matches the filters with Random', async ({ game }) => {
    await expect(game.button('Random')).toBeEnabled();
    await game.filter('Fewest required moves', 40);
    await game.page.keyboard.press('Escape');
    await game.solve();
    await game.win.getByRole('button', { name: 'Random' }).click();
    await expect(game.win).toBeHidden();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.best).toHaveText(/^Best possible: [4-6]\d$/);
    await expect(game.page).not.toHaveURL(new RegExp(`#${EASY}`));
  });

  test('4.6, 4.8: has no Random when nothing matches the filters, so Reset gets the focus', async ({ game }) => {
    await expect(game.button('Random')).toBeEnabled();
    await game.openFilters();
    await game.button('Clear filters').click();
    await game.filter('Fewest trucks', 7);
    await game.filter('Fewest cars', 15);
    await game.page.keyboard.press('Escape');
    await game.board.focus();
    await game.solve();
    await expect(game.win.getByRole('button', { name: 'Random' })).toBeDisabled();
    await expect(game.win.getByRole('button', { name: 'Reset' })).toBeFocused();
  });

  test('4.7: goes away along with the last move, with either Undo', async ({ game }) => {
    for (const place of [game.win, game.page.locator('#actions')]) {
      await game.solve();
      await expect(game.win).toBeVisible();
      await place.getByRole('button', { name: 'Undo' }).click();
      await expect(game.win).toBeHidden();
      await expect(game.moves).toHaveText('1 move');
      // Wait for the cabrio to drive back, because only a vehicle's place on the screen can be grabbed.
      await game.picture();
      await game.button('Reset').click();
      await game.picture();
    }
  });

  test('4.8: takes the focus from the board, and gives it back afterwards', async ({ game }) => {
    await expect(game.button('Random')).toBeEnabled();
    await game.board.focus();
    for (const key of ['Space', 'Space', 'ArrowDown', 'ArrowDown', 'Shift+Space', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await game.board.press(key);
    await expect(game.win.getByRole('button', { name: 'Random' })).toBeFocused();
    await game.win.getByRole('button', { name: 'Reset' }).press('Enter');
    await expect(game.win).toBeHidden();
    await expect(game.board).toBeFocused();
  });
});
