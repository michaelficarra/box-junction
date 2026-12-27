import { CAR, EASIER, expect, test } from './page.ts';

test.beforeEach(async ({ game }) => {
  await game.open();
  await expect(game.count).toHaveText('2,504,508');
});

test.describe('filters', () => {
  test('1.1, 6.3, 6.5: start with a few limits, which can be removed and put back', async ({ game }) => {
    await expect(game.slider('Most trucks')).toHaveValue('4');
    await expect(game.slider('Most cars')).toHaveValue('11');
    await game.button('Clear filters').click();
    await expect(game.count).toHaveText('2,577,412');
    await expect(game.slider('Most trucks')).toHaveValue('7');
    await game.button('Default').click();
    await expect(game.count).toHaveText('2,504,508');
    await expect(game.slider('Most trucks')).toHaveValue('4');
  });

  test('6.2: have a lowest and a highest value that can meet, but not cross', async ({ game }) => {
    await game.slider('Fewest cones').fill('1');
    await game.slider('Most cones').fill('1');
    await expect(game.slider('Most cones')).toHaveValue('1');
    await game.slider('Most cones').fill('0');
    await expect(game.slider('Most cones')).toHaveValue('1');
    await game.slider('Fewest cones').fill('2');
    await expect(game.slider('Fewest cones')).toHaveValue('1');
  });
});

test.describe('Random', () => {
  test('6.6: opens a level that matches the filters', async ({ game }) => {
    await game.slider('Fewest required moves').fill('50');
    await game.slider('Most required moves').fill('51');
    const before = game.page.url();
    await game.button('Random').click();
    await expect(game.page).not.toHaveURL(before);
    await expect(game.best).toHaveText(/^Best possible: 5[01]$/);
  });

  test('6.8: never picks the same level twice in a row', async ({ game }) => {
    // Only 2 levels match these.
    for (const [name, value] of [['cones', '0'], ['required moves', '5'], ['trucks', '5'], ['cars', '2']]) {
      await game.slider(`Most ${name}`).fill(value);
      await game.slider(`Fewest ${name}`).fill(value);
    }
    await expect(game.count).toHaveText('2');
    for (let i = 0; i < 6; i++) {
      const before = game.page.url();
      await game.button('Random').click();
      await expect(game.page).not.toHaveURL(before);
    }
  });

  test('6.9: is off when no level matches', async ({ game }) => {
    await game.button('Clear filters').click();
    await game.slider('Fewest trucks').fill('7');
    await game.slider('Fewest cars').fill('15');
    await expect(game.count).toHaveText('0');
    await expect(game.button('Random')).toBeDisabled();
  });
});

test('6.10, 6.11: the page says when a level is slow to load, and only the last level that was asked for opens', async ({ game }) => {
  const held = Promise.withResolvers<null>();
  await game.page.route('**/*-10.bin', async route => { await held.promise; await route.continue(); });
  /** Asks for a level that needs a number of moves, without waiting for the last one. */
  const ask = async (moves: string) => {
    for (const end of ['Most', 'Fewest', 'Most']) await game.slider(`${end} required moves`).fill(moves);
    await game.button('Random').click();
  };
  await ask('10');
  await expect(game.message).toHaveText('Loading a level…');
  await ask('12');
  await expect(game.best).toHaveText('Best possible: 12');
  await expect(game.message).toBeEmpty();
  held.resolve(null);
  await game.page.waitForTimeout(300);
  await expect(game.best).toHaveText('Best possible: 12');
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
