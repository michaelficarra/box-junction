import { readBoardId } from '../../src/engine/id.ts';
import { partsOf } from '../../src/engine/numbering.ts';
import { CAR, DEFAULT_COUNT, EASIER, expect, test } from './page.ts';

test.beforeEach(async ({ game }) => {
  await game.open();
  await expect(game.count).toHaveText(DEFAULT_COUNT);
});

test.describe('filters', () => {
  test('6.14: open with the Filters button, and close in 3 ways', async ({ game }) => {
    const filters = game.page.getByRole('dialog', { name: 'Filters' });
    await expect(filters).toBeHidden();
    for (const close of [
      () => game.button('Filters').click(),
      () => game.page.keyboard.press('Escape'),
      () => game.page.mouse.click(8, 200),
    ]) {
      await game.button('Filters').click();
      await expect(filters).toBeVisible();
      await close();
      await expect(filters).toBeHidden();
    }
  });

  test('1.1, 6.3, 6.5: start with a few limits, which can be removed and put back', async ({ game }) => {
    await game.openFilters();
    await expect(game.slider('Lowest difficulty')).toHaveValue('4');
    await expect(game.slider('Highest difficulty')).toHaveValue('8');
    await expect(game.slider('Most trucks')).toHaveValue('4');
    await expect(game.slider('Most cars')).toHaveValue('11');
    await game.button('Clear filters').click();
    await expect(game.count).toHaveText('2,577,412');
    await expect(game.slider('Lowest difficulty')).toHaveValue('1');
    await expect(game.slider('Highest difficulty')).toHaveValue('10');
    await expect(game.slider('Most trucks')).toHaveValue('7');
    await game.button('Default').click();
    await expect(game.count).toHaveText(DEFAULT_COUNT);
    await expect(game.slider('Most trucks')).toHaveValue('4');
  });

  test('6.15: are the same after the page is opened again, however they were changed', async ({ game }) => {
    for (const [change, difficulty, trucks] of [
      [() => game.filter('Lowest difficulty', 6), '6', '4'],
      [() => game.button('Clear filters').click(), '1', '7'],
      [() => game.button('Default').click(), '4', '4'],
    ] as const) {
      await game.openFilters();
      await change();
      const count = await game.count.textContent();
      await game.page.reload();
      await expect(game.count).toHaveText(count!);
      await game.openFilters();
      await expect(game.slider('Lowest difficulty')).toHaveValue(difficulty);
      await expect(game.slider('Most trucks')).toHaveValue(trucks);
    }
  });

  test('6.15: still work when the browser does not let the game store anything', async ({ game }) => {
    await game.page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('Not allowed', 'SecurityError'); } }));
    await game.page.reload();
    await expect(game.count).toHaveText(DEFAULT_COUNT);
    await game.openFilters();
    await game.button('Clear filters').click();
    await expect(game.count).toHaveText('2,577,412');
  });

  test('6.2: have a lowest and a highest value that can meet, but not cross', async ({ game }) => {
    await game.filter('Fewest cones', 1);
    await game.filter('Most cones', 1);
    await expect(game.slider('Most cones')).toHaveValue('1');
    await game.filter('Most cones', 0);
    await expect(game.slider('Most cones')).toHaveValue('1');
    await game.filter('Fewest cones', 2);
    await expect(game.slider('Fewest cones')).toHaveValue('1');
  });

  // These have the fewest values and the most, so their bars are the widest and the narrowest.
  for (const [name, most] of [['cones', 2], ['cars', 15]] as const) {
    test(`6.13: have handles on either side of the only number of ${name} that is left`, async ({ game }) => {
      await game.openFilters();
      const [low, high] = [game.slider(`Fewest ${name}`), game.slider(`Most ${name}`)];
      const least = Number(await low.getAttribute('min'));
      const filter = game.page.getByRole('group', { name: new RegExp(`^${name}`, 'i') });
      const { mouse } = game.page;
      for (const value of [least, least + 1, most]) {
        await low.fill(String(least));
        await high.fill(String(value));
        await low.fill(String(value));
        const [bar, track] = [(await filter.locator('.bars i').nth(value - least).boundingBox())!, (await low.boundingBox())!];
        const y = track.y + track.height / 2;
        /** Drags the middle of a handle, and returns the values that this leaves. */
        const drag = async (from: number, by: number) => {
          await mouse.move(from, y);
          await mouse.down();
          await mouse.move(from + by, y, { steps: 5 });
          await mouse.up();
          return [Number(await low.inputValue()), Number(await high.inputValue())];
        };
        if (value > least) {
          const [fewest, unmoved] = await drag(bar.x - 11, -bar.width * 1.2);
          expect(fewest).toBeLessThan(value);
          expect(unmoved).toBe(value);
          await low.fill(String(value));
        }
        if (value < most) {
          const [unmoved, highest] = await drag(bar.x + bar.width + 11, bar.width * 1.2);
          expect(highest).toBeGreaterThan(value);
          expect(unmoved).toBe(value);
        }
      }
    });
  }
});

test.describe('Random', () => {
  test('1.5, 6.1, 6.6: opens a level of a difficulty that the filters allow', async ({ game }) => {
    await game.filter('Highest difficulty', 9);
    await game.filter('Lowest difficulty', 9);
    await game.button('Random').click();
    await expect(game.difficulty).toHaveText('Difficulty: 9 of 10');
  });

  test('6.6: opens a level that matches the filters', async ({ game }) => {
    await game.openFilters();
    await game.button('Clear filters').click();
    await game.filter('Fewest trucks', 6);
    await game.filter('Most cones', 0);
    const before = game.page.url();
    await game.button('Random').click();
    await expect(game.page).not.toHaveURL(before);
    const { trucks, cones } = partsOf(readBoardId(new URL(game.page.url()).hash.slice(1))!);
    expect(trucks).toBeGreaterThanOrEqual(6);
    expect(cones).toBe(0);
  });

  test('6.8: never picks the same level twice in a row', async ({ game }) => {
    await game.openFilters();
    await game.button('Clear filters').click();
    // Only 2 levels match these.
    for (const [name, value] of [['cones', 0], ['trucks', 5], ['cars', 2]] as const) {
      await game.filter(`Most ${name}`, value);
      await game.filter(`Fewest ${name}`, value);
    }
    await game.filter('Highest difficulty', 1);
    await expect(game.count).toHaveText('2');
    for (let i = 0; i < 6; i++) {
      const before = game.page.url();
      await game.button('Random').click();
      await expect(game.page).not.toHaveURL(before);
    }
  });

  test('6.9: is off when no level matches', async ({ game }) => {
    await game.openFilters();
    await game.button('Clear filters').click();
    await game.filter('Fewest trucks', 7);
    await game.filter('Fewest cars', 15);
    await expect(game.count).toHaveText('0');
    await expect(game.button('Random')).toBeDisabled();
  });
});

test('6.10, 6.11: the page says when a level is slow to load, and only the last level that was asked for opens', async ({ game }) => {
  const held = Promise.withResolvers<null>();
  // The levels without cones are in files of their own.
  await game.page.route('**/0-*.bin', async route => { await held.promise; await route.continue(); });
  /** Asks for a level with a number of cones and a difficulty, without waiting for the last one. */
  const ask = async (cones: number, difficulty: number) => {
    for (const end of ['Most', 'Fewest', 'Most']) await game.filter(`${end} cones`, cones);
    for (const end of ['Highest', 'Lowest', 'Highest']) await game.filter(`${end} difficulty`, difficulty);
    await game.button('Random').click();
  };
  await ask(0, 9);
  await expect(game.message).toHaveText('Loading a level…');
  await ask(2, 2);
  await expect(game.difficulty).toHaveText('Difficulty: 2 of 10');
  await expect(game.message).toBeEmpty();
  held.resolve(null);
  await game.page.waitForTimeout(300);
  await expect(game.difficulty).toHaveText('Difficulty: 2 of 10');
});

test('6.12: a level that opens in the middle of a drag is untouched', async ({ game }) => {
  await game.point(CAR);
  await game.page.mouse.down();
  await game.point([3.5, 3]);
  await game.page.evaluate(id => { location.hash = id; }, EASIER);
  await expect(game.best).toHaveText('Best possible: 1');
  const untouched = await game.picture();
  await game.point([3.5, 5], 4);
  await game.page.mouse.up();
  await expect(game.moves).toHaveText('0 moves');
  expect(await game.alike(await game.picture(), untouched)).toBe(true);
});
