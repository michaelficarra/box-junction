import type { Page } from '@playwright/test';
import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { EASY, expect, test } from './page.ts';

const count = (page: Page) => page.locator('#count');

test.describe('searching', () => {
  test.beforeEach(({ game }) => game.open());

  test('starts at the default ranges, and Clear filters widens them to everything', async ({ game }) => {
    await expect(count(game.page)).toHaveText('2,504,508');
    await expect(game.page.getByRole('slider', { name: 'Most trucks' })).toHaveValue('4');
    await game.button('Clear filters').click();
    await expect(count(game.page)).toHaveText('2,577,412');
    await expect(game.page.getByRole('slider', { name: 'Most trucks' })).toHaveValue('7');
    await game.button('Default').click();
    await expect(count(game.page)).toHaveText('2,504,508');
  });

  test('Random opens a level from within the ranges', async ({ game }) => {
    await expect(count(game.page)).toHaveText('2,504,508');
    await game.page.getByRole('slider', { name: 'Fewest required moves' }).fill('50');
    await game.page.getByRole('slider', { name: 'Most required moves' }).fill('51');
    for (let i = 0; i < 3; i++) {
      const before = game.page.url();
      await game.button('Random').click();
      await expect(game.page).not.toHaveURL(before);
      await expect(game.best).toHaveText(/^Best possible: 5[01]$/);
    }
  });

  test('the ends of a range cannot cross', async ({ game }) => {
    await game.page.getByRole('slider', { name: 'Fewest cones' }).fill('2');
    await game.page.getByRole('slider', { name: 'Most cones' }).fill('0');
    await expect(game.page.getByRole('slider', { name: 'Most cones' })).toHaveValue('2');
  });

  test('Random is off when nothing matches', async ({ game }) => {
    await expect(count(game.page)).toHaveText('2,504,508');
    await game.button('Clear filters').click();
    await game.page.getByRole('slider', { name: 'Fewest trucks' }).fill('7');
    await game.page.getByRole('slider', { name: 'Fewest cars' }).fill('15');
    await expect(count(game.page)).toHaveText('0');
    await expect(game.button('Random')).toBeDisabled();
  });

  test('only the last of several slow levels opens, and nothing goes on saying that it is loading', async ({ game }) => {
    await expect(count(game.page)).toHaveText('2,504,508');
    const held = Promise.withResolvers<null>();
    await game.page.route('**/*-10.bin', async route => { await held.promise; await route.continue(); });
    // Ask for a level with 10 moves, and then straight away for one with 12.
    await game.page.evaluate(() => {
      const [fewest, most] = document.querySelectorAll<HTMLInputElement>('#filters fieldset:first-child input');
      for (const moves of [10, 12]) {
        for (const slider of [most, fewest, most]) {
          slider.valueAsNumber = moves;
          slider.dispatchEvent(new Event('input'));
        }
        document.querySelector<HTMLButtonElement>('#random')!.click();
      }
    });
    await expect(game.best).toHaveText('Best possible: 12');
    // Longer than it takes for the page to say that a level is loading.
    await game.page.waitForTimeout(600);
    await expect(game.message).toBeEmpty();
    held.resolve(null);
    await game.page.waitForTimeout(300);
    await expect(game.best).toHaveText('Best possible: 12');
  });

  test('Back returns to the level before', async ({ game }) => {
    await expect(count(game.page)).toHaveText('2,504,508');
    await game.button('Random').click();
    await expect(game.page).not.toHaveURL(new RegExp(`#${EASY}$`));
    await game.page.goBack();
    await expect(game.best).toHaveText('Best possible: 2');
  });
});

test('a level can be played before the fonts have arrived', async ({ game }) => {
  const held = Promise.withResolvers<null>();
  await game.page.route('**/*.woff2', async route => { await held.promise; await route.continue(); });
  await game.page.goto(`#${EASY}`, { waitUntil: 'commit' });
  await expect(game.moves).toHaveText('0 moves', { timeout: 2000 });
  await expect(game.button('Random')).toBeEnabled({ timeout: 2000 });
  held.resolve(null);
});

test.describe('links', () => {
  test('without one, the game opens an easy level and puts its link in the address', async ({ game }) => {
    await game.page.goto('');
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.best).toHaveText(/^Best possible: ([6-9]|1[0-2])$/);
    await expect(game.page).toHaveURL(/#[0-9A-Za-z]{7}$/);
  });

  test.describe('that are wrong', () => {
    // 2 cones keep the car across the lane.
    const unsolvable = boardId(parseBoard('oooooxoooooBAAoooBoooooxoooooooooooo'));
    for (const [name, id, message] of [
      ['that is not an ID', 'nonsense!', 'That link does not lead to a level.'],
      ['to a level with no solution', unsolvable, 'The level in that link cannot be solved.'],
    ]) {
      test(`say so, and open another level: 1 ${name}`, async ({ game }) => {
        await game.open(id);
        await expect(game.message).toHaveText(message);
        await expect(game.page).toHaveURL(/#[0-9A-Za-z]{7}$/);
      });
    }
  });
});

test.describe('without some of the files', () => {
  test.use({ expectedErrors: /Failed to load resource|The level library failed/ });

  test('links still work, and the list of levels can be asked for again', async ({ game }) => {
    await game.page.route('**/data/**', route => route.abort());
    await game.open();
    await expect(game.page.getByText('The list of levels could not be loaded.')).toBeVisible();
    await expect(game.button('Random')).toBeDisabled();
    await game.page.unroute('**/data/**');
    await game.button('Try again').click();
    await expect(count(game.page)).toHaveText('2,504,508');
  });

  test('the first level can be asked for again', async ({ game }) => {
    await game.page.route('**/data/**', route => route.abort());
    await game.page.goto('');
    await expect(game.message).toHaveText('That level could not be loaded. Check your connection, and then try again.');
    await expect(game.moves).toBeEmpty();
    await game.page.unroute('**/data/**');
    await game.button('Try again').click();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.message).toBeEmpty();
  });

  test('a vehicle that cannot be loaded can be asked for again, and the link still leads to its own level', async ({ game }) => {
    await game.page.route('**/models/**/tanker.bin', route => route.abort());
    await game.page.goto(`#${EASY}`);
    await expect(game.message).toHaveText('That level could not be loaded. Check your connection, and then try again.');
    await expect(game.moves).toBeEmpty();
    await game.page.unroute('**/models/**/tanker.bin');
    await game.button('Try again').click();
    await expect(game.moves).toHaveText('0 moves');
    await expect(game.best).toHaveText('Best possible: 2');
    await expect(game.page).toHaveURL(new RegExp(`#${EASY}$`));
    await expect(game.message).toBeEmpty();
    await expect(game.button('Try again')).toBeHidden();
  });

  test('a level that cannot be loaded leaves the current one in place', async ({ game }) => {
    await game.open();
    await expect(count(game.page)).toHaveText('2,504,508');
    await game.page.route('**/data/**', route => route.abort());
    await game.button('Random').click();
    await expect(game.message).toHaveText('That level could not be loaded. Check your connection, and then try again.');
    await expect(game.best).toHaveText('Best possible: 2');
  });
});

test('About explains the game and credits its sources, and closes again', async ({ game }) => {
  await game.open();
  // Focus goes back to whatever had it before, and not every browser gives it to a button that is clicked.
  await game.button('About').press('Enter');
  const dialog = game.page.getByRole('dialog', { name: 'About Box Junction' });
  await expect(dialog.getByRole('link', { name: 'research on sliding puzzles' })).toHaveAttribute('href', 'https://www.michaelfogleman.com/rush/');
  await expect(dialog.getByRole('link', { name: 'code that goes with it' })).toHaveAttribute('href', 'https://github.com/fogleman/rush');
  const licences = await game.page.request.get(new URL((await dialog.getByRole('link', { name: 'open licences' }).getAttribute('href'))!, game.page.url()).href);
  expect(await licences.text()).toContain('SIL Open Font License');
  await game.page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(game.button('About')).toBeFocused();
  await game.button('About').click();
  await game.page.mouse.click(4, 4);
  await expect(dialog).toBeHidden();
});

test('nothing sticks out sideways, even on a narrow screen', async ({ game }) => {
  await game.open();
  for (const width of [320, 390, 768, 1280]) {
    await game.page.setViewportSize({ width, height: 800 });
    expect(await game.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test.describe('without WebGL', () => {
  test.use({ expectedErrors: /Error creating WebGL context/ });

  test('the page explains why there is no board', async ({ game }) => {
    await game.page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await game.page.goto(`#${EASY}`);
    await expect(game.message).toHaveText('The board needs WebGL, which this browser has turned off or does not support.');
    // Without a board, there is nothing to find levels for.
    await expect(game.button('Random')).toBeHidden();
    await expect(game.button('Undo')).toBeHidden();
  });
});
