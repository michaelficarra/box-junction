import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { EASY, expect, test } from './page.ts';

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

test.describe('Copy link', () => {
  test('7.5: copies the link to the current level', async ({ game }) => {
    await game.open();
    // Reading the real clipboard needs a permission that only some browsers can grant to a test.
    await game.page.evaluate(() => {
      navigator.clipboard.writeText = text => { document.body.dataset.copied = text; return Promise.resolve(); };
    });
    await game.button('Copy link').click();
    await expect(game.button('Link copied')).toBeVisible();
    await expect(game.page.locator('body')).toHaveAttribute('data-copied', `${game.page.url().split('#')[0]}#${EASY}`);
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
