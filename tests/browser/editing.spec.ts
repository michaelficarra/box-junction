import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { CABRIO, CAR, EASIER, EASY, expect, OTHER, OUTSIDE, test, type GamePage, type Place } from './page.ts';

/** Returns the ID of a board, which has a space after each row here. */
const idOf = (board: string) => boardId(parseBoard(board.replaceAll(' ', '')));
/** Checks which board the address of the editor leads to. */
const holds = (game: GamePage, board: string) => expect(game.page).toHaveURL(new RegExp(`#edit-${idOf(board)}$`));
/** What is on the board of `EASY`. */
const START = 'oooooo oooBoo AAoBoo oooooo oooooo CCoooo';

/** Puts a cone at each end of the car in `EASY`, which then cannot get out of the cabrio's way. */
async function block(game: GamePage): Promise<void> {
  await game.tap([3.5, 0.5]);
  await game.tap([3.5, 3.5]);
  await expect(game.verdict).toHaveText('No way outThe cabrio can never reach the exit');
}
const BLOCKED = 'oooxoo oooBoo AAoBoo oooxoo oooooo CCoooo';

const cross = (game: GamePage) => game.page.getByRole('button', { name: /^Remove / });

test.describe('the board', () => {
  test('13.1: is the current level where it starts, looking as it does in the game', async ({ game }) => {
    await game.open();
    const colours = async () => [await game.colour(CABRIO), await game.colour(CAR)];
    const before = await colours();
    await game.drag(CAR, [3.5, 5]);
    await expect(game.moves).toHaveText('1 move');
    await game.button('Edit level').click();
    await holds(game, START);
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await game.picture();
    const after = await colours();
    for (const [i, { red, green, blue }] of before.entries()) {
      expect(Math.abs(red - after[i].red) + Math.abs(green - after[i].green) + Math.abs(blue - after[i].blue)).toBeLessThan(40);
    }
  });

  test('13.1, 13.2: can be turned, and drawn on from every side', async ({ game }) => {
    await game.edit();
    await game.dragAround(OUTSIDE, 1);
    await holds(game, START);
    await game.drag([0.5, 0.5], [2.5, 0.5]);
    await holds(game, 'DDDooo oooBoo AAoBoo oooooo oooooo CCoooo');
  });

  test('13.2: gets a cone, a car, or a truck, depending on how far someone draws', async ({ game }) => {
    await game.edit();
    await game.tap([5.5, 0.5]);
    await holds(game, 'ooooox oooBoo AAoBoo oooooo oooooo CCoooo');
    await game.drag([0.5, 0.5], [1.5, 0.5]);
    await holds(game, 'DDooox oooBoo AAoBoo oooooo oooooo CCoooo');
    await game.drag([4.5, 5.5], [4.5, 3.5]);
    await holds(game, 'DDooox oooBoo AAoBoo ooooEo ooooEo CCooEo');
    // Something is in the way of this one, and the next goes further than any vehicle.
    await game.drag([1.5, 1.5], [5.5, 1.5]);
    await holds(game, 'DDooox oFFBoo AAoBoo ooooEo ooooEo CCooEo');
    await game.drag([0.5, 3.5], [3.9, 3.5]);
    await holds(game, 'DDooox oFFBoo AAoBoo GGGoEo ooooEo CCooEo');
  });

  test('13.3: lets anything be moved, without turning it', async ({ game }) => {
    await game.edit();
    await game.drag(CAR, [5.5, 4]);
    await holds(game, 'oooooo oooooo AAoooo oooooB oooooB CCoooo');
    await game.drag(OTHER, [3, 0.5]);
    await holds(game, 'ooCCoo oooooo AAoooo oooooB oooooB oooooo');
    // This goes back, because it would be on top of the other car.
    await game.drag([3, 0.5], [5, 3.5]);
    await expect(game.message).toHaveText('Something is in the way.');
    await holds(game, 'ooCCoo oooooo AAoooo oooooB oooooB oooooo');
    await game.drag(CABRIO, [2, 0.5]);
    await holds(game, 'ooCCoo oooooo oAAooo oooooB oooooB oooooo');
  });

  test('13.4: keeps to the rules, and the page says why', async ({ game }) => {
    await game.edit();
    await game.drag([5.5, 2.5], [4.5, 2.5]);
    await expect(game.message).toHaveText('Only the cabrio can point along that row.');
    await game.tap([5.5, 2.5]);
    await expect(game.message).toHaveText('A cone there would block the cabrio for good.');
    await game.drag(OTHER, [5, 2.5]);
    await expect(game.message).toHaveText('Only the cabrio can point along that row.');
    await holds(game, START);
    await block(game);
    await expect(game.message).toBeEmpty();
    await game.tap([0.5, 0.5]);
    await expect(game.message).toHaveText('A level has 2 cones at the most.');
    await holds(game, BLOCKED);
  });

  test('13.5: is hatched where something cannot go, for as long as it is on the move', async ({ game }) => {
    await game.edit();
    /** Measures how red a cell is, across its middle. */
    const redness = async (x: number, z: number) => {
      const patches: number[] = [];
      for (const place of [-0.2, -0.1, 0, 0.1, 0.2]) {
        const { red, blue } = await game.colour([x + place, z]);
        patches.push(red - blue);
      }
      return patches.reduce((sum, patch) => sum + patch) / patches.length;
    };
    const lane: Place = [4.5, 2.5];
    const [before, open] = [await redness(...lane), await redness(4.5, 4.5)];
    await game.point(OTHER);
    await game.page.mouse.down();
    await game.point([2, 5.5], 4);
    await game.picture();
    expect(await redness(...lane)).toBeGreaterThan(before + 15);
    expect(await redness(4.5, 4.5)).toBeLessThan(open + 5);
    await game.page.mouse.up();
    await game.picture();
    expect(await redness(...lane)).toBeLessThan(before + 5);
  });

  test('13.6: marks whatever is tapped, with a cross that removes it', async ({ game }) => {
    await game.edit();
    await expect(cross(game)).toBeHidden();
    await game.tap(CAR);
    await expect(cross(game)).toBeVisible();
    // It is on the top right corner of the car.
    const [{ x, y, width, height }, corner] = [(await cross(game).boundingBox())!, await game.inWindow([4, 1])];
    expect(Math.hypot(x + width / 2 - corner.x, y + height / 2 - corner.y)).toBeLessThan(width);
    await game.tap(CAR);
    await expect(cross(game)).toBeHidden();
    await game.tap(CABRIO);
    await expect(cross(game)).toBeHidden();
    await game.tap(CAR);
    await cross(game).click();
    await expect(cross(game)).toBeHidden();
    await holds(game, 'oooooo oooooo AAoooo oooooo oooooo CCoooo');
    await game.tap([4.5, 4.5]);
    await cross(game).click();
    await holds(game, 'oooooo oooooo AAoooo oooooo oooooo CCoooo');
  });

  test('13.6: loses only what the cross was on, even while that is held', async ({ game }) => {
    await game.edit();
    await game.tap(CAR);
    await game.point(CAR);
    await game.page.mouse.down();
    await cross(game).dispatchEvent('click');
    await game.point([3.5, 4.5], 4);
    await game.page.mouse.up();
    await holds(game, 'oooooo oooooo AAoooo oooooo oooooo CCoooo');
  });

  test('13.15: has the same colours after going back to it', async ({ game }) => {
    await game.edit();
    await game.drag([0.5, 0.5], [1.5, 0.5]);
    await game.drag([0.5, 4.5], [2.5, 4.5]);
    /** Finds out what everything is called, which includes its colour. */
    const names = async () => {
      const found: string[] = [];
      for (const [place, where] of [[[1, 0.5], 'row 1,'], [[1.5, 4.5], 'row 5,'], [CAR, 'column 4,'], [OTHER, 'row 6,']] as const) {
        await game.tap(place);
        await expect(game.announced).toContainText(where);
        // Whether the level can be solved might still be announced after the first of these.
        found.push((await game.announced.innerText()).split('.')[0]);
      }
      return found;
    };
    const before = await names();
    for (const name of ['Suggest a part', 'Clear']) {
      await game.button(name).click();
      await expect(game.page).toHaveURL(url => !url.hash.endsWith(idOf('DDoooo oooBoo AAoBoo oooooo EEEooo CCoooo')));
      await game.page.goBack();
      await holds(game, 'DDoooo oooBoo AAoBoo oooooo EEEooo CCoooo');
      await expect(game.announced).toHaveText(/^Level editor\. .* of 10\.$/);
      expect(await names()).toEqual(before);
    }
  });

  test('13.15: keeps the colour of each vehicle, and gives new ones others', async ({ game }) => {
    await game.edit();
    await game.drag([0.5, 0.5], [1.5, 0.5]);
    await expect(game.announced).toHaveText(/^Added /);
    const [, first] = /^Added ([^,]+),/.exec(await game.announced.innerText())!;
    await game.drag([4.5, 5.5], [5.5, 5.5]);
    await expect(game.announced).toHaveText(/^Added .*, row 6, columns 5 to 6\./);
    expect(await game.announced.innerText()).not.toContain(first);
    await game.drag(OTHER, [3, 4.5]);
    await game.drag([1, 0.5], [2, 0.5]);
    await expect(game.announced).toHaveText(new RegExp(`^Moved ${first} to row 1, columns 2 to 3\\.`));
  });
});

test.describe('the controls', () => {
  test('13.7: the strip follows the last of several quick changes', async ({ game }) => {
    await game.edit();
    await game.board.focus();
    // This adds a cone, removes it, and adds it again, all before the first of those has been checked.
    await game.board.evaluate(board => {
      for (const key of [' ', 'ArrowUp', ' ', ' ', 'Delete', ' ', ' ']) board.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
    await holds(game, 'oooooo oxoBoo AAoBoo oooooo oooooo CCoooo');
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await game.page.waitForTimeout(400);
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
  });

  test.describe('when a level cannot be checked', () => {
    test.use({ expectedErrors: /The level library failed/ });

    test('13.7: the strip says so', async ({ game }) => {
      await game.page.addInitScript(() => {
        window.Worker = class extends Worker {
          override postMessage(call: { request: { ask: string } }) {
            super.postMessage(call.request.ask === 'judge' ? { ...call, request: { ask: 'judge', board: null } } : call);
          }
        };
      });
      await game.open();
      await game.button('Edit level').click();
      await expect(game.verdict).toHaveText('Not checkedReload the page to try again');
      await expect(game.button('Play it')).toBeDisabled();
    });
  });

  test('13.7: a strip says how hard the level is, or that there is no way to solve it', async ({ game }) => {
    await game.edit();
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await game.drag(CAR, [3.5, 1]);
    await expect(game.verdict).toHaveText('1 moveDifficulty: 1 of 10');
    await game.drag(CABRIO, [5, 2.5]);
    await expect(game.verdict).toHaveText('Already outThe cabrio has to start further back');
    await expect(game.button('Play it')).toBeDisabled();
  });

  test('13.8: Play it opens the level, and Copy link copies its link', async ({ game, browserName, context }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await game.edit();
    await game.drag(OTHER, [5, 0.5]);
    const id = idOf('ooooCC oooBoo AAoBoo oooooo oooooo oooooo');
    await game.button('Copy link').click();
    if (browserName === 'chromium') {
      await expect(game.button('Link copied')).toBeVisible();
      expect(await game.page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`/#${id}$`));
    }
    await game.button('Play it').click();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.page).toHaveURL(new RegExp(`#${id}$`));
    await expect(game.verdict).toBeHidden();
    await game.solve();
    await expect(game.win).toBeVisible();
  });

  test('13.8: neither can be used while there is no way to solve the level', async ({ game }) => {
    await game.edit();
    await block(game);
    for (const name of ['Play it', 'Copy link', 'Suggest a part', 'Hardest start']) await expect(game.button(name)).toBeDisabled();
    // The cone that was added last still has its cross.
    await cross(game).click();
    for (const name of ['Play it', 'Copy link', 'Suggest a part']) await expect(game.button(name)).toBeEnabled();
  });

  test('13.9: Hardest start goes to the hardest arrangement, unless that is on the board', async ({ game }) => {
    await game.edit(EASIER);
    await game.button('Hardest start').click();
    await holds(game, START);
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await expect(game.button('Hardest start')).toBeDisabled();
  });

  test('13.10: Suggest a part makes the level take more moves', async ({ game }) => {
    await game.edit();
    await game.button('Suggest a part').click();
    await expect(game.announced).toHaveText(/^Added /);
    await expect(game.verdict).toHaveText(/^([3-9]|\d\d) moves/);
    await expect(cross(game)).toBeVisible();
  });

  test('13.10: the page says so if nothing would', async ({ game }) => {
    // There is no room for anything else.
    await game.page.goto(`#edit-${idOf('BBCCDD EEFFGG AAoooo HHIIJJ KKLLMM NNOOPP')}`);
    await expect(game.verdict).toHaveText('1 moveDifficulty: 1 of 10');
    await game.button('Suggest a part').click();
    await expect(game.message).toHaveText('Nothing that fits would make this level any harder.');
  });

  test('13.11: Clear leaves only the cabrio', async ({ game }) => {
    await game.edit();
    await game.button('Clear').click();
    await holds(game, 'oooooo oooooo AAoooo oooooo oooooo oooooo');
    await expect(game.message).toHaveText('To get everything back, go back in your browser.');
    await expect(game.button('Clear')).toBeDisabled();
  });
});

test.describe('the address', () => {
  test('13.12: leads to the board as it is, and going back undoes the controls', async ({ game }) => {
    await game.edit();
    await game.drag(OTHER, [5, 0.5]);
    await game.button('Suggest a part').click();
    await expect(game.announced).toHaveText(/^Added /);
    await game.button('Clear').click();
    await holds(game, 'oooooo oooooo AAoooo oooooo oooooo oooooo');
    await game.page.goBack();
    await expect(game.verdict).toHaveText(/^([3-9]|\d\d) moves/);
    await game.page.goBack();
    await holds(game, 'ooooCC oooBoo AAoBoo oooooo oooooo oooooo');
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await game.page.reload();
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await holds(game, 'ooooCC oooBoo AAoBoo oooooo oooooo oooooo');
    await game.button('Back to the game').click();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
  });

  test('13.12: going back from a level that was played leads to the editor', async ({ game }) => {
    await game.edit();
    await game.drag(OTHER, [5, 0.5]);
    await game.button('Play it').click();
    await expect(game.moves).toHaveText('0 moves');
    await game.drag(CAR, [3.5, 5]);
    await expect(game.moves).toHaveText('1 move');
    // The solution might still be playing by then.
    await game.button('Show solution').click();
    await game.page.goBack();
    await expect(game.verdict).toBeVisible();
    await holds(game, 'ooooCC oooBoo AAoBoo oooooo oooooo oooooo');
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await game.drag([5, 0.5], [1, 5.5]);
    await holds(game, START);
  });

  test('13.13: the game is as it was left, after either way back to it', async ({ game }) => {
    await game.open();
    await game.drag(CAR, [3.5, 5]);
    for (const leave of [() => game.button('Back to the game').click(), () => game.page.goBack()]) {
      await game.button('Edit level').click();
      await expect(game.verdict).toBeVisible();
      await expect(game.moves).toBeHidden();
      await game.drag(OTHER, [5, 0.5]);
      await holds(game, 'ooooCC oooBoo AAoBoo oooooo oooooo oooooo');
      await leave();
      await expect(game.moves).toHaveText('1 move');
      await expect(game.verdict).toBeHidden();
      await expect(cross(game)).toBeHidden();
      await expect(game.page).toHaveURL(new RegExp(`#${EASY}-4$`));
    }
    await game.drag(CABRIO, [5, 2.5]);
    await expect(game.win).toBeVisible();
  });

  test('13.13: a first level opens if the editor was opened from its own link', async ({ game }) => {
    await game.page.goto(`#edit-${EASY}`);
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
    await game.button('Back to the game').click();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.difficulty).toHaveText(/^Difficulty: [1-3] of 10$/);
    // What was in the editor is still there.
    await game.page.goBack();
    await holds(game, START);
    await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
  });

  test('13.13: a double click on Back to the game only goes back once', async ({ game }) => {
    await game.edit();
    await game.button('Back to the game').evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
  });

  test('13.12: a level that was still on its way does not replace the editor after going back to it', async ({ game }) => {
    await game.page.addInitScript(() => {
      const held: (() => void)[] = [];
      let holding = false;
      window.Worker = class extends Worker {
        override postMessage(call: { request: { ask: string } }) {
          if (holding && call.request.ask === 'open') held.push(() => { super.postMessage(call); }); else super.postMessage(call);
        }
      };
      addEventListener('hold', () => { holding = true; });
      addEventListener('release', () => { for (const go of held.splice(0)) go(); });
    });
    await game.edit();
    await game.page.evaluate(id => { dispatchEvent(new Event('hold')); location.hash = id; }, EASIER);
    await expect(game.page).toHaveURL(new RegExp(`#${EASIER}$`));
    await game.page.goBack();
    await holds(game, START);
    await game.page.evaluate(() => dispatchEvent(new Event('release')));
    await game.page.waitForTimeout(300);
    await holds(game, START);
    await expect(game.verdict).toBeVisible();
  });

  test.describe('without the levels', () => {
    test.use({ expectedErrors: /Failed to load resource|The level library failed/ });

    test('13.13: the board cannot be edited once the editor is closed', async ({ game }) => {
      await game.page.route('**/data/**', route => route.abort());
      await game.page.goto(`#edit-${EASY}`);
      await expect(game.verdict).toHaveText('2 movesDifficulty: 1 of 10');
      await game.button('Back to the game').click();
      await expect(game.page.getByText('The list of levels could not be loaded.')).toBeVisible();
      await game.tap([4.5, 4.5]);
      await expect(cross(game)).toBeHidden();
      await expect(game.page).not.toHaveURL(/#edit/);
    });
  });

  test('7.7, 13.12: the page says so if a link to the editor does not lead to a board', async ({ game }) => {
    await game.page.goto('#edit-nonsense!');
    await expect(game.message).toHaveText('That link does not lead to a level.');
    await expect(game.moves).toHaveText('0 moves');
  });
});

test('9.13, 13.14: everything can be done from the keyboard, and is announced', async ({ game }) => {
  await game.edit();
  const press = async (key: string, said: string | RegExp) => {
    await game.board.press(key);
    await expect(game.announced).toHaveText(said);
  };
  await game.board.focus();
  await press('Space', 'Gold cabrio, row 3, columns 1 to 2.');
  await press('ArrowUp', 'Empty, row 2, column 2.');
  await press('Space', 'Drawing.');
  await press('ArrowLeft', /, row 2, columns 1 to 2\.$/);
  await press('Space', /^Added .*, row 2, columns 1 to 2\. 2 moves\. Difficulty: 1 of 10\.$/);
  await holds(game, 'oooooo DDoBoo AAoBoo oooooo oooooo CCoooo');
  await press('Space', /^Picked up /);
  await press('ArrowUp', /, row 1, columns 1 to 2\.$/);
  await press('Space', /^Moved .* to row 1, columns 1 to 2\. 2 moves\. Difficulty: 1 of 10\.$/);
  await holds(game, 'DDoooo oooBoo AAoBoo oooooo oooooo CCoooo');
  // This changes nothing.
  await press('Space', /^Picked up /);
  await press('ArrowRight', /, row 1, columns 2 to 3\.$/);
  await game.board.press('Escape');
  await holds(game, 'DDoooo oooBoo AAoBoo oooooo oooooo CCoooo');
  await press('ArrowDown', /^Empty, row 2, column \d\.$/);
  await press('ArrowUp', /, row 1, columns 1 to 2\.$/);
  await press('Delete', /^Removed .*\. 2 moves\. Difficulty: 1 of 10\.$/);
  await holds(game, START);
  // A tap is the same as pressing Space twice.
  await press('Space', 'Drawing.');
  await press('Space', /^Added Cone, row 1, column \d\. 2 moves\. Difficulty: 1 of 10\.$/);
  await press('Delete', /^Removed Cone\./);
  // The keyboard is always at whatever is marked, even if it went further than that could go.
  await press('Space', 'Drawing.');
  for (let i = 0; i < 4; i++) await game.board.press('ArrowRight');
  await press('Space', /^Added .*, row 1, columns \d to \d\. /);
  await press('Space', /^Picked up /);
  await press('ArrowRight', /, row 1, columns \d to \d\.$/);
  await press('ArrowDown', 'Something is in the way.');
  await game.board.press('Space');
  await press('Space', /^Picked up /);
  await press('Escape', /./);
  await press('Delete', /^Removed /);
  await holds(game, START);
  await game.board.press('Escape');
  // The arrow keys then turn the board again.
  const before = await game.picture();
  await game.board.press('ArrowRight');
  expect(await game.alike(await game.picture(), before)).toBe(false);
});

test.describe('with fingers', () => {
  test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'Only Chromium can imitate fingers that move');

  test('13.1, 13.2: 1 finger draws, and 2 tilt the view without leaving anything behind', async ({ game }) => {
    await game.edit();
    await game.swipe([0.5, 0.5], [2.5, 0.5]);
    await holds(game, 'DDDooo oooBoo AAoBoo oooooo oooooo CCoooo');
    const before = await game.picture();
    await game.touch([[1.5, 4.5]], [[1.5, 4.5], [4.5, 4.5]], [[1.5, 2.5], [4.5, 2.5]]);
    expect(await game.alike(await game.picture(), before)).toBe(false);
    await holds(game, 'DDDooo oooBoo AAoBoo oooooo oooooo CCoooo');
  });
});
