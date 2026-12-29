import type { Locator } from '@playwright/test';
import { readBoardId } from '../../src/engine/id.ts';
import { partsOf } from '../../src/engine/numbering.ts';
import { Explorer } from '../../src/engine/solver.ts';
import { DEFAULT_COUNT, EASIER, EASY, expect, holdRatings, release, test, type GamePage } from './page.ts';

test.beforeEach(({ game }) => game.open());

const sheetOf = (game: GamePage): Locator => game.page.getByRole('dialog', { name: 'Print a sheet' });
const button = (sheet: Locator, name: string) => sheet.getByRole('button', { name, exact: true });

/** Waits until every map is on the sheet. */
const filled = (sheet: Locator) => expect(button(sheet, 'Print')).toBeEnabled();

/** Opens the sheet, and waits until every map is on it. */
async function openSheet(game: GamePage): Promise<Locator> {
  await game.button('Print').click();
  await filled(sheetOf(game));
  return sheetOf(game);
}

/** Changes both ends of one of the sheet's filters, and waits until the sheet has been filled again. */
async function limit(sheet: Locator, [lowest, highest]: readonly [string, string], [low, high]: readonly [number, number]): Promise<void> {
  const set = (name: string, value: number) => sheet.getByRole('slider', { name, exact: true }).fill(String(value));
  // Neither end can pass the other, so one of them can need 2 goes.
  await set(lowest, low);
  await set(highest, high);
  await set(lowest, low);
  await filled(sheet);
}
const DIFFICULTY = ['Lowest difficulty', 'Highest difficulty'] as const;

/** Reads what the sheet says about each of its levels, in order. */
const levelsOn = (sheet: Locator) => sheet.getByRole('listitem').evaluateAll(items => items.map(item => {
  const [, id, moves, difficulty] = /^\s*(\w{7})\s*(\d+) moves?\s*Difficulty (\d+)\s*$/.exec(item.textContent)!;
  return { id, moves: Number(moves), difficulty: Number(difficulty) };
}));

test('12.1, 12.3, 12.4: Print opens a sheet of different levels that match the filters, with the easiest first', async ({ game }) => {
  const sheet = await openSheet(game);
  await button(sheet, 'Pick others').click();
  await filled(sheet);
  const levels = await levelsOn(sheet);
  expect(levels.length).toBeGreaterThan(20);
  expect(new Set(levels.map(({ id }) => id)).size).toBe(levels.length);
  expect(levels).toEqual(levels.toSorted((a, b) => a.difficulty - b.difficulty || a.moves - b.moves));
  await expect(sheet.getByRole('img')).toHaveCount(levels.length);

  const explorer = new Explorer();
  for (const { id, moves, difficulty } of levels) {
    const board = readBoardId(id)!;
    expect(explorer.solve(board)).toHaveLength(moves);
    expect(difficulty).toBeGreaterThanOrEqual(4);
    expect(difficulty).toBeLessThanOrEqual(8);
    const { trucks, cars } = partsOf(board);
    expect(trucks).toBeLessThanOrEqual(4);
    expect(cars).toBeLessThanOrEqual(11);
  }
});

test.describe('the number of levels', () => {
  test('12.5: is as many as fill the pages, on each size of paper', async ({ game }) => {
    const sheet = await openSheet(game);
    const counts: Record<string, number> = {};
    for (const paper of ['A5', 'Letter', 'A4', 'A3']) {
      await sheet.getByLabel('Paper').selectOption(paper);
      await filled(sheet);
      counts[paper] = await sheet.getByRole('listitem').count();
    }
    expect(counts.A5).toBeGreaterThan(10);
    expect(counts.A4).toBeGreaterThan(counts.A5);
    expect(counts.A3).toBeGreaterThan(counts.A4);

    await sheet.getByLabel('Paper').selectOption('A5');
    await expect(button(sheet, 'Fewer pages')).toBeDisabled();
    await button(sheet, 'More pages').click();
    await filled(sheet);
    await expect(sheet.getByRole('listitem')).toHaveCount(2 * counts.A5);
    await button(sheet, 'Fewer pages').click();
    await filled(sheet);
    await expect(sheet.getByRole('listitem')).toHaveCount(counts.A5);
  });

  test('12.5: stops at 10 pages', async ({ game }) => {
    const sheet = await openSheet(game);
    for (let pages = 1; pages < 10; pages++) await button(sheet, 'More pages').click();
    await expect(button(sheet, 'More pages')).toBeDisabled();
    await expect(sheet.getByRole('status')).toHaveText(/ on 10 pages$/, { timeout: 60_000 });
  });

  test('12.4, 12.5: is only as many as match, when there are too few', async ({ game }) => {
    const sheet = await openSheet(game);
    // Only 2 levels match these.
    for (const [name, value] of [['cones', 0], ['trucks', 5], ['cars', 2]] as const) {
      await sheet.getByRole('slider', { name: `Most ${name}` }).fill(String(value));
      await sheet.getByRole('slider', { name: `Fewest ${name}` }).fill(String(value));
    }
    await sheet.getByRole('slider', { name: 'Lowest difficulty' }).fill('1');
    await sheet.getByRole('slider', { name: 'Highest difficulty' }).fill('1');
    await expect(sheet.getByRole('listitem')).toHaveCount(2);
    await filled(sheet);
    const pair = await levelsOn(sheet);
    expect(pair[0].id).not.toBe(pair[1].id);

    // The level on the board can be one of them as well, but it is still there only once.
    await button(sheet, 'Close').click();
    await game.page.goto(`#${pair[0].id}`);
    await expect(game.difficulty).toHaveText('Difficulty: 1 of 10');
    for (const [name, value] of [['cones', 0], ['trucks', 5], ['cars', 2]] as const) {
      await game.filter(`Most ${name}`, value);
      await game.filter(`Fewest ${name}`, value);
    }
    await game.filter('Lowest difficulty', 1);
    await game.filter('Highest difficulty', 1);
    await openSheet(game);
    expect((await levelsOn(sheet)).map(({ id }) => id).sort()).toEqual(pair.map(({ id }) => id).sort());
  });

  test('12.5, 12.11: can be none, and then there is nothing to print', async ({ game }) => {
    const sheet = await openSheet(game);
    await sheet.getByRole('slider', { name: 'Most trucks' }).fill('7');
    await sheet.getByRole('slider', { name: 'Fewest trucks' }).fill('7');
    await sheet.getByRole('slider', { name: 'Most cars' }).fill('15');
    await sheet.getByRole('slider', { name: 'Fewest cars' }).fill('15');
    await expect(sheet.getByRole('status')).toHaveText('No levels match these filters.');
    await expect(sheet.getByRole('listitem')).toHaveCount(0);
    await expect(button(sheet, 'Print')).toBeDisabled();
  });
});

for (const [locale, paper] of [['en-US', 'Letter'], ['en-GB', 'A4']] as const) {
  test.describe(`in ${locale}`, () => {
    test.use({ locale });

    test(`12.6: the paper starts as ${paper}, and any other choice is remembered`, async ({ game }) => {
      const sheet = await openSheet(game);
      await expect(sheet.getByLabel('Paper')).toHaveValue(paper);
      await sheet.getByLabel('Paper').selectOption('A5');
      await game.page.reload();
      await openSheet(game);
      await expect(sheet.getByLabel('Paper')).toHaveValue('A5');
    });
  });
}

test('12.8: the sheet starts with the filters of the game, and leaves them as they were', async ({ game }) => {
  await game.filter('Highest difficulty', 6);
  await game.page.keyboard.press('Escape');
  const sheet = await openSheet(game);
  await expect(sheet.getByRole('slider', { name: 'Highest difficulty' })).toHaveValue('6');
  await limit(sheet, DIFFICULTY, [2, 3]);
  for (const { difficulty } of await levelsOn(sheet)) expect([2, 3]).toContain(difficulty);
  await button(sheet, 'Close').click();
  await game.openFilters();
  await expect(game.slider('Lowest difficulty')).toHaveValue('4');
  await expect(game.slider('Highest difficulty')).toHaveValue('6');
});

test('12.9, 12.10: the level on the board is on the sheet until the filters leave it out, or others are picked', async ({ game }) => {
  const has = async (id: string) => (await levelsOn(sheet)).some(level => level.id === id);
  // It has a difficulty of 1, which the filters do not allow.
  const sheet = await openSheet(game);
  expect(await levelsOn(sheet)).toContainEqual({ id: EASY, moves: 2, difficulty: 1 });
  const before = await levelsOn(sheet);
  for (const [lowest, stays] of [[1, true], [2, false], [1, false]] as const) {
    await sheet.getByRole('slider', { name: 'Lowest difficulty' }).fill(String(lowest));
    await filled(sheet);
    expect(await has(EASY)).toBe(stays);
  }

  await button(sheet, 'Close').click();
  await openSheet(game);
  expect(await has(EASY)).toBe(true);
  await button(sheet, 'Pick others').click();
  await filled(sheet);
  expect(await has(EASY)).toBe(false);
  const after = new Set((await levelsOn(sheet)).map(({ id }) => id));
  expect(before.filter(({ id }) => after.has(id))).toEqual([]);
});

test.describe('on paper', () => {
  /** Counts the pages that a browser would print. */
  const pagesOf = async (game: GamePage, format: string, landscape = false) => {
    const margin = { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' };
    const file = await game.page.pdf({ format, landscape, margin });
    return file.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)!.length;
  };

  test('12.5, 12.7: the maps fill exactly the pages that were asked for', async ({ game }, { project }) => {
    test.skip(project.name !== 'desktop', 'Only Chromium can print to a file, and paper is the same size for every device');
    const sheet = await openSheet(game);
    for (const paper of ['A4', 'Letter', 'A5', 'A3']) {
      await sheet.getByLabel('Paper').selectOption(paper);
      await filled(sheet);
      expect(await pagesOf(game, paper), paper).toBe(1);
    }
    await sheet.getByLabel('Paper').selectOption('A5');
    await button(sheet, 'More pages').click();
    await button(sheet, 'More pages').click();
    await filled(sheet);
    expect(await pagesOf(game, 'A5')).toBe(3);
  });

  test('12.7: the maps flow to fit other paper than they were picked for, and none is split', async ({ game }, { project }) => {
    test.skip(project.name !== 'desktop', 'Only Chromium can print to a file, and paper is the same size for every device');
    const sheet = await openSheet(game);
    await sheet.getByLabel('Paper').selectOption('A3');
    await filled(sheet);
    const count = await sheet.getByRole('listitem').count();
    await game.page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    await game.page.emulateMedia({ media: 'print' });
    for (const [format, landscape, width, height] of [['A5', false, 148, 210], ['A5', true, 210, 148], ['A4', true, 297, 210]] as const) {
      const MM = 96 / 25.4;
      await game.page.setViewportSize({ width: Math.floor((width - 24) * MM), height: 800 });
      const { columns, row } = await game.page.locator('#printed .maps').evaluate(maps => {
        const tops = [...maps.children].map(map => map.getBoundingClientRect().top);
        const inFirst = tops.filter(top => top === tops[0]).length;
        return { columns: inFirst, row: tops[inFirst] - tops[0] };
      });
      const rowsEach = Math.floor((height - 24) * MM / row);
      expect(await pagesOf(game, format, landscape), `${format}, ${landscape ? 'landscape' : 'portrait'}`).toBe(Math.ceil(Math.ceil(count / columns) / rowsEach));
    }
  });

  test('12.11: only the maps are printed', async ({ game }) => {
    await game.page.evaluate(() => { window.print = () => { document.body.dataset.printed = 'yes'; dispatchEvent(new Event('beforeprint')); }; });
    const sheet = await openSheet(game);
    const count = await sheet.getByRole('listitem').count();
    await button(sheet, 'Print').click();
    await expect(game.page.locator('body')).toHaveAttribute('data-printed', 'yes');
    await game.page.emulateMedia({ media: 'print' });
    await expect(sheet).toBeHidden();
    await expect(game.button('Random')).toBeHidden();
    await expect(game.board).toBeHidden();
    await expect(game.page.getByRole('listitem')).toHaveCount(count);
    await expect(game.page.getByRole('img').first()).toBeVisible();
    // Without the sheet, the browser prints the page as it is.
    await game.page.emulateMedia({ media: null });
    await button(sheet, 'Close').click();
    await game.page.emulateMedia({ media: 'print' });
    await expect(game.button('Random')).toBeVisible();
  });
});

test('12.7: the maps share as many rows as the window has room for', async ({ game }) => {
  await game.page.setViewportSize({ width: 1400, height: 800 });
  const sheet = await openSheet(game);
  const inFirstRow = () => sheet.getByRole('listitem').evaluateAll(items => items.filter(item => item.getBoundingClientRect().top === items[0].getBoundingClientRect().top).length);
  const counts: number[] = [];
  for (const width of [320, 700, 1000, 1400]) {
    await game.page.setViewportSize({ width, height: 800 });
    counts.push(await inFirstRow());
  }
  expect(counts[0]).toBeGreaterThanOrEqual(2);
  expect(counts).toEqual(counts.toSorted((a, b) => a - b));
  expect(counts[3]).toBeGreaterThan(counts[2]);
});

test('8.7, 12.1: the whole sheet can be reached on every size of screen', async ({ game }) => {
  const sheet = await openSheet(game);
  for (const [width, height] of [[320, 480], [390, 664], [568, 320], [844, 390], [768, 1024], [1280, 720]]) {
    await game.page.setViewportSize({ width, height });
    for (const part of [button(sheet, 'Close'), button(sheet, 'More pages'), sheet.getByLabel('Paper'), button(sheet, 'Print'), sheet.getByRole('listitem').last()]) {
      await part.scrollIntoViewIfNeeded();
      const { x, y, width: across, height: down } = (await part.boundingBox())!;
      expect(Math.min(x, y, width - x - across, height - y - down), `at ${width} × ${height}`).toBeGreaterThanOrEqual(-1);
    }
    // Nothing is wider than the window.
    expect(await sheet.evaluate(dialog => [dialog, ...dialog.children].every(part => part.scrollWidth <= part.clientWidth)), `at ${width} × ${height}`).toBe(true);
  }
});

test('9.12, 12.11: a screen reader hears how many levels there are, and Print waits for all of them', async ({ game }) => {
  const held = Promise.withResolvers<null>();
  await game.page.route('**/data/**/?-*.bin', async route => { await held.promise; await route.continue(); });
  await game.button('Print').click();
  const sheet = sheetOf(game);
  await expect(sheet.getByRole('status')).toHaveText(/^Finding \d+ levels…$/);
  await expect(button(sheet, 'Print')).toBeDisabled();
  held.resolve(null);
  await filled(sheet);
  await expect(sheet.getByRole('status')).toHaveText(/^\d+ levels on 1 page$/);
});

test.describe('without some of the files', () => {
  test.use({ expectedErrors: /Failed to load resource|The level library failed/ });

  test('12.12: the sheet says that its levels could not be loaded, and Pick others tries again', async ({ game }) => {
    await expect(game.count).toHaveText(DEFAULT_COUNT);
    await game.page.route('**/data/**', route => route.abort());
    await game.button('Print').click();
    const sheet = sheetOf(game);
    await expect(sheet.getByRole('status')).toHaveText('Some of the levels could not be loaded. Check your connection, and then pick others.');
    await expect(button(sheet, 'Print')).toBeDisabled();
    await game.page.unroute('**/data/**');
    await button(sheet, 'Pick others').click();
    await filled(sheet);
  });

  test('10.3: there is no Print until the list of levels has loaded', async ({ game }) => {
    await game.page.route('**/data/**', route => route.abort());
    await game.page.reload();
    await expect(game.button('Try again')).toBeVisible();
    await expect(game.button('Print')).toBeDisabled();
    await game.page.unroute('**/data/**');
    await game.button('Try again').click();
    await expect(game.button('Print')).toBeEnabled();
  });
});

test('12.13: the sheet closes in 2 ways, which leave the game as it was and give back the focus', async ({ game }) => {
  await game.solve();
  await game.win.getByRole('button', { name: 'Undo' }).click();
  const url = game.page.url();
  const sheet = sheetOf(game);
  for (const close of [() => button(sheet, 'Close').click(), () => game.page.keyboard.press('Escape')]) {
    // Not every browser gives the focus to a button that is clicked, so use the keyboard.
    await game.button('Print').press('Enter');
    await expect(sheet).toBeVisible();
    await close();
    await expect(sheet).toBeHidden();
    await expect(game.button('Print')).toBeFocused();
    expect(game.page.url()).toBe(url);
    await expect(game.moves).toHaveText('1 move');
  }
});

test('12.13: going back to another level closes the sheet', async ({ game }) => {
  await game.page.goto(`#${EASIER}`);
  await expect(game.best).toHaveText('Best possible: 1');
  const sheet = await openSheet(game);
  await game.page.goBack();
  await expect(sheet).toBeHidden();
  await expect(game.best).toHaveText('Best possible: 2');
});

test('12.9, 12.11: a sheet waits for the difficulty of the level on the board', async ({ game }) => {
  await holdRatings(game.page);
  await game.page.goto(`#${EASIER}`);
  await expect(game.best).toHaveText('Best possible: 1');
  await game.button('Print').click();
  const sheet = sheetOf(game);
  await expect(sheet.getByRole('listitem').filter({ hasText: EASIER })).toHaveText(/1 move\s*Difficulty …$/);
  await expect(button(sheet, 'Print')).toBeDisabled();
  await release(game.page);
  await filled(sheet);
  expect(await levelsOn(sheet)).toContainEqual({ id: EASIER, moves: 1, difficulty: 1 });
});
