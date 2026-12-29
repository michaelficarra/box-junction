import type { Page } from '@playwright/test';
import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { CABRIO, CAR, EASIER, EASY, expect, OTHER, test } from './page.ts';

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

test('7.6: without a link, the game opens a level with a difficulty of 1 to 3', async ({ game }) => {
  await game.page.goto('');
  await expect(game.moves).toHaveText('0 moves');
  await expect(game.difficulty).toHaveText(/^Difficulty: [1-3] of 10$/);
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

test.describe('the difficulty of a level from a link', () => {
  // 1 level of each difficulty, as the list of levels has them.
  const LEVELS = ['0JiSHRo', '5oSeuth', '1Nr5go3', 'BAEdTsk', '3G0TTOq', 'WGBsu3y', 'AqBAhXt', 'KCjZW4A', 'J1KchFa', 'V8V182V'];

  test('1.4, 1.5: is the same as in the list of levels, in every browser', async ({ game }) => {
    for (const [i, id] of LEVELS.entries()) {
      await game.page.goto(`#${id}`);
      await expect(game.difficulty).toHaveText(`Difficulty: ${i + 1} of 10`);
    }
  });

  test('1.5: is not worked out again for a level that was open before', async ({ game }) => {
    await game.open();
    await expect(game.difficulty).toHaveText('Difficulty: 1 of 10');
    await game.button('Random').click();
    await expect(game.difficulty).toHaveText(/^Difficulty: [4-8] of 10$/);
    const shown = await game.difficulty.innerText();
    await game.page.goBack();
    await expect(game.difficulty).toHaveText('Difficulty: 1 of 10');
    await holdRatings(game.page);
    await game.page.goForward();
    await expect(game.difficulty).toHaveText(shown);
  });

  /** Keeps the page from working out any difficulties until `release` is called on it. */
  const holdRatings = (page: Page) => page.evaluate(() => {
    const held: (() => void)[] = [];
    window.Worker = class extends Worker {
      override postMessage(call: { request: { ask: string } }) {
        if (call.request.ask === 'rate') held.push(() => { super.postMessage(call); }); else super.postMessage(call);
      }
    };
    addEventListener('release', () => { for (const go of held.splice(0)) go(); });
  });
  const release = (page: Page) => page.evaluate(() => dispatchEvent(new Event('release')));

  test('1.5, 9.11: can come later, and the level can be played in the meantime', async ({ game }) => {
    await game.open(EASIER);
    await holdRatings(game.page);
    await game.page.goto(`#${EASY}`);
    await expect(game.best).toHaveText('Best possible: 2');
    await expect(game.difficulty).toHaveText('Difficulty: …');
    await game.drag(CAR, [3.5, 5]);
    await expect(game.moves).toHaveText('1 move');
    await expect(game.announced).toHaveText(/moved down 3\.$/);
    await release(game.page);
    await expect(game.difficulty).toHaveText('Difficulty: 1 of 10');
    await expect(game.announced).toHaveText(/moved down 3\. Difficulty 1 of 10\.$/);
    await expect(game.moves).toHaveText('1 move');
  });

  test('1.5: is never that of a level that was open before', async ({ game }) => {
    await game.open();
    await holdRatings(game.page);
    for (const id of ['V8V182V', EASIER]) {
      await game.page.goto(`#${id}`);
      await expect(game.page).toHaveURL(new RegExp(`#${id}$`));
      await expect(game.difficulty).toHaveText('Difficulty: …');
    }
    await expect(game.best).toHaveText('Best possible: 1');
    await release(game.page);
    await expect(game.difficulty).toHaveText('Difficulty: 1 of 10');
    await game.page.waitForTimeout(300);
    await expect(game.difficulty).toHaveText('Difficulty: 1 of 10');
  });

  test.describe('when it cannot be worked out', () => {
    test.use({ expectedErrors: /The level library failed/ });

    test('1.5: is unknown, and the level can still be played', async ({ game }) => {
      await game.page.addInitScript(() => {
        window.Worker = class extends Worker {
          override postMessage(call: { request: { ask: string } }) {
            super.postMessage(call.request.ask === 'rate' ? { ...call, request: { ask: 'rate', id: 'not an ID' } } : call);
          }
        };
      });
      await game.open();
      await expect(game.difficulty).toHaveText('Difficulty: unknown');
      await game.solve();
      await expect(game.win).toBeVisible();
    });
  });
});
