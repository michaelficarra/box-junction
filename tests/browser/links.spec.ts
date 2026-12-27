import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { CABRIO, CAR, EASY, expect, OTHER, test } from './page.ts';

test('7.2: the address follows the current level, and Back and Forward go through the ones that were opened', async ({ game }) => {
  await game.open();
  await game.button('Random').click();
  await expect(game.page).not.toHaveURL(new RegExp(`#${EASY}$`));
  await expect(game.page).toHaveURL(/#[0-9A-Za-z]{7}$/);
  const [second, best] = [game.page.url(), await game.best.innerText()];
  await game.page.goBack();
  await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
  await expect(game.best).toHaveText('Best possible: 2');
  await game.page.goForward();
  await expect(game.page).toHaveURL(second);
  await expect(game.best).toHaveText(best);
});

test('7.2, 7.8: the address follows each move, and Back finds a level as it was left', async ({ game }) => {
  await game.open();
  await game.drag(CAR, [3.5, 4]);
  await expect(game.page).toHaveURL(new RegExp(`#${EASY}-.$`));
  await game.drag(OTHER, [2, 5.5]);
  await expect(game.page).toHaveURL(new RegExp(`#${EASY}-..$`));
  const left = await game.picture();
  await game.button('Random').click();
  await expect(game.page).toHaveURL(/#[0-9A-Za-z]{7}$/);
  await game.page.goBack();
  await expect(game.moves).toHaveText('2 moves');
  expect(await game.alike(await game.picture(), left)).toBe(true);
  await game.button('Undo').click();
  await expect(game.page).toHaveURL(new RegExp(`#${EASY}-.$`));
  await game.button('Reset').click();
  await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
});

test('7.8: a link brings back a game with its moves, which Undo can take back', async ({ game }) => {
  await game.open();
  await game.drag(CAR, [3.5, 5]);
  const first = await game.picture();
  await game.drag(OTHER, [3, 5.5]);
  await expect(game.moves).toHaveText('2 moves');
  const second = await game.picture();
  await game.page.reload();
  await expect(game.moves).toHaveText('2 moves');
  expect(await game.alike(await game.picture(), second)).toBe(true);
  await game.button('Undo').click();
  await expect(game.moves).toHaveText('1 move');
  expect(await game.alike(await game.picture(), first)).toBe(true);
  await game.drag(CABRIO, [5, 2.5]);
  await expect(game.win).toContainText('You did it in 2 moves, the fewest possible.');
});

test('7.8: a link to a solved level brings back the message', async ({ game }) => {
  await game.open();
  await game.solve();
  await expect(game.win).toBeVisible();
  await game.page.reload();
  await expect(game.win).toContainText('You did it in 2 moves, the fewest possible.');
  await expect(game.moves).toHaveText('2 moves');
  await game.win.getByRole('button', { name: 'Undo' }).click();
  await expect(game.moves).toHaveText('1 move');
});

test('7.9: a link with moves that are not possible says so, and opens the level from its start', async ({ game }) => {
  await game.open(`${EASY}-0z`);
  await expect(game.message).toHaveText('The moves in that link are not possible, so the level starts from the beginning.');
  await expect(game.best).toHaveText('Best possible: 2');
  await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
});

test.describe('Copy link', () => {
  test('7.5: copies the link to the current game', async ({ game }) => {
    await game.open();
    await game.drag(CAR, [3.5, 5]);
    await expect(game.moves).toHaveText('1 move');
    // Reading the real clipboard needs a permission that only some browsers can grant to a test.
    await game.page.evaluate(() => {
      navigator.clipboard.writeText = text => { document.body.dataset.copied = text; return Promise.resolve(); };
    });
    await game.button('Copy link').click();
    await expect(game.button('Link copied')).toBeVisible();
    await expect(game.page.locator('body')).toHaveAttribute('data-copied', game.page.url());
    expect(game.page.url()).toMatch(new RegExp(`#${EASY}-.$`));
  });

  test('7.5: says where else to find the link when it cannot be copied', async ({ game }) => {
    await game.open();
    await game.page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('Not allowed')); });
    await game.button('Copy link').click();
    await expect(game.message).toHaveText('The link could not be copied, but it is also in the address bar.');
  });
});

test('7.6: without a link, the game opens a level that needs 6 to 12 moves', async ({ game }) => {
  await game.page.goto('');
  await expect(game.moves).toHaveText('0 moves');
  await expect(game.best).toHaveText(/^Best possible: ([6-9]|1[0-2])$/);
});

// 2 cones keep the car across the lane.
const unsolvable = boardId(parseBoard('oooooxoooooBAAoooBoooooxoooooooooooo'));
for (const [name, id, message] of [
  ['does not lead to a level', 'nonsense!', 'That link does not lead to a level.'],
  ['leads to a board that cannot be solved', unsolvable, 'The level in that link cannot be solved.'],
]) {
  test(`7.7: a link that ${name} says so, and a random level opens instead`, async ({ game }) => {
    await game.open(id);
    await expect(game.message).toHaveText(message);
    await expect(game.page).toHaveURL(/#[0-9A-Za-z]{7}$/);
    await expect(game.page).not.toHaveURL(new RegExp(`#${id}$`));
  });
}
