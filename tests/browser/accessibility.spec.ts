import { CABRIO, CAR, DEFAULT_COUNT, EASIER, EASY, expect, ROAD, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test.describe('a screen reader announces', () => {
  test('9.2, 9.11: each new level', async ({ game }) => {
    await expect(game.announced).toHaveText('New level. The best possible is 2 moves. Difficulty 1 of 10.');
    await game.page.evaluate(id => { location.hash = id; }, EASIER);
    await expect(game.announced).toHaveText('New level. The best possible is 1 move. Difficulty 1 of 10.');
    // A link can already have some moves in it, or all of them.
    await game.page.evaluate(id => { location.hash = `${id}-4`; }, EASY);
    await expect(game.announced).toHaveText('New level. The best possible is 2 moves. 1 move so far. Difficulty 1 of 10.');
    await game.page.evaluate(id => { location.hash = `${id}-43`; }, EASY);
    await expect(game.announced).toHaveText('New level. The best possible is 2 moves. Solved in 2 moves. Difficulty 1 of 10.');
    // The list of levels already has the difficulty of a random one.
    await game.win.getByRole('button', { name: 'Random' }).click();
    await expect(game.announced).toHaveText(/^New level\. The best possible is \d+ moves\. Difficulty [4-8] of 10\.$/);
  });

  test('9.3, 9.5: each move, whether that solves the level, and moves that are taken back', async ({ game }) => {
    await game.drag(CAR, [3.5, 5]);
    await expect(game.announced).toHaveText(/moved down 3\.$/);
    await game.drag(CABRIO, [2, 2.5]);
    await expect(game.announced).toHaveText('Gold cabrio moved right 1.');
    await game.button('Undo').click();
    await expect(game.announced).toHaveText('Took back a move. 1 move so far.');
    await game.picture();
    await game.drag(CABRIO, [5, 2.5]);
    await expect(game.announced).toHaveText('Gold cabrio moved right 4. Solved in 2 moves.');
    await game.win.getByRole('button', { name: 'Reset' }).click();
    await expect(game.announced).toHaveText('Back to the start.');
  });

  test('9.6: how many levels match, whenever the filters change', async ({ game }) => {
    await expect(game.count).toHaveText(DEFAULT_COUNT);
    await game.openFilters();
    await game.button('Clear filters').click();
    await expect(game.announced).toHaveText('2,577,412 levels match');
    await game.filter('Most cones', 0);
    await expect(game.announced).toHaveText('476,118 levels match');
  });

  test('9.7: each step that someone goes to in the solution, and its end', async ({ game }) => {
    await game.button('Show solution').click();
    await expect(game.announced).toHaveText('The solution has finished.');
    await game.button('Previous move').click();
    await expect(game.announced).toHaveText('Move 1 of 2. Gold cabrio moved left 4.');
    await game.button('Next move').click();
    await expect(game.announced).toHaveText('Move 2 of 2. Gold cabrio moved right 4.');
  });
});

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('9.8: vehicles go straight to where they belong', async ({ game }) => {
    // With the clock stopped, anything that slides stays where it began.
    await game.stopClock();
    await game.board.press('Space');
    await game.board.press('ArrowRight');
    const moved = await game.clear.screenshot();
    await game.page.clock.resume();
    await expect(game.announced).toHaveText('Gold cabrio moved right 1.');
    expect(await game.alike(await game.picture(), moved)).toBe(true);
  });
});

test('9.10: the board is outlined for the keyboard, and not for a drag with Shift held', async ({ game, browserName }) => {
  const outline = (style: string) => expect(game.board).toHaveCSS('outline-style', style);
  await game.drag(ROAD, [4.7, 4]);
  await outline('none');
  await game.page.keyboard.down('Shift');
  await game.drag(ROAD, [4.7, 4]);
  await outline('none');
  await game.page.keyboard.up('Shift');
  if (browserName === 'firefox') {
    // It only outlines something that the keyboard has moved the focus to.
    await game.page.keyboard.press('Shift+Tab');
    await game.page.keyboard.press('Tab');
    await outline('solid');
    return;
  }
  await game.page.keyboard.press('Space');
  await outline('solid');
  await game.drag(ROAD, [4.7, 4]);
  await outline('none');
  // Leaving the board and coming back begins again.
  await game.button('About').focus();
  await game.board.focus();
  await outline('solid');
});
