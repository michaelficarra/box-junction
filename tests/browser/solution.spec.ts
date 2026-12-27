import { CAR, expect, LONG, OTHER, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test('5.1, 5.6: the solution plays from the start to the exit, and then gives everything back as it was', async ({ game }) => {
  const start = await game.picture();
  await game.drag(OTHER, [3, 5.5]);
  const before = await game.picture();
  await game.button('Show solution').click();
  await expect(game.step).toHaveText('2 of 2');
  await expect(game.button('Replay')).toBeVisible();
  await game.slider('Position in the solution').fill('0');
  expect(await game.alike(await game.picture(), start)).toBe(true);
  await game.button('Close').click();
  await expect(game.moves).toHaveText('1 move');
  await expect(game.button('Show solution')).toBeFocused();
  expect(await game.alike(await game.picture(), before)).toBe(true);
});

test('5.3, 5.8: the solution can be stepped through both ways, and scrubbed, and the page counts its moves', async ({ game }) => {
  await game.open(LONG);
  await game.button('Show solution').click();
  await game.button('Pause').click();
  const scrubber = game.slider('Position in the solution');
  await scrubber.fill('0');
  await expect(game.step).toHaveText('0 of 60');
  await expect(game.button('Previous move')).toBeDisabled();
  await game.button('Next move').click();
  await expect(game.step).toHaveText('1 of 60');
  await expect(game.moves).toHaveText('1 move');
  await scrubber.fill('60');
  await expect(game.button('Next move')).toBeDisabled();
  await game.button('Previous move').click();
  await expect(game.step).toHaveText('59 of 60');
  await expect(game.moves).toHaveText('59 moves');
});

test.describe('playing', () => {
  // Without any sliding, only the time between moves is left. That is quick to run through, even where every picture of a
  // slide would take a second to draw.
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('5.2: the solution can be paused, carried on, and replayed', async ({ game }) => {
    await game.stopClock();
    await game.button('Show solution').click();
    await expect(game.step).toHaveText('0 of 2');
    // By now, the first move has been made, and the second is still to come.
    await game.page.clock.runFor(400);
    await expect(game.step).toHaveText('1 of 2');
    await game.button('Pause').click();
    await game.page.clock.runFor(5000);
    await expect(game.step).toHaveText('1 of 2');
    await game.button('Play').click();
    await game.page.clock.runFor(5000);
    await expect(game.step).toHaveText('2 of 2');

    await game.button('Replay').click();
    await expect(game.step).toHaveText('0 of 2');
    await game.page.clock.runFor(5000);
    await expect(game.step).toHaveText('2 of 2');
  });

  test('5.4: the solution can play at normal, double, or half speed', async ({ game }) => {
    await game.open(LONG);
    await game.stopClock();
    const speed = game.page.locator('#speed');
    await game.button('Show solution').click();
    await game.button('Pause').click();
    const steps: number[] = [];
    for (const label of ['1×', '2×', '0.5×']) {
      await expect(speed).toHaveText(label);
      await game.slider('Position in the solution').fill('0');
      await game.button('Play').click();
      // This is long enough to tell the speeds apart. Without a graphics card, every extra move takes a while to draw.
      await game.page.clock.runFor(5000);
      await game.button('Pause').click();
      steps.push(parseInt(await game.step.innerText()));
      await speed.click();
    }
    await expect(speed).toHaveText('1×');
    const [normal, double, half] = steps;
    expect(double / normal).toBeCloseTo(2, 0);
    expect(half / normal).toBeCloseTo(0.5, 0);
    expect(half).toBeLessThan(normal);
  });
});

test('5.5: the vehicles cannot be moved while the solution is open', async ({ game }) => {
  await game.button('Show solution').click();
  await expect(game.button('Replay')).toBeVisible();
  await game.slider('Position in the solution').fill('0');
  const start = await game.picture();
  // Every drag is for the view while the solution is open, so this turns the board and then puts it straight again.
  await game.drag(CAR, [3.5, 5]);
  await game.drag([3.5, 5], CAR);
  // Space would choose a vehicle and mark it. Without one, the arrow keys turn the board and then put it straight again.
  await game.board.press('Space');
  await game.board.press('ArrowRight');
  await game.board.press('ArrowLeft');
  await game.board.blur();
  expect(await game.alike(await game.picture(), start)).toBe(true);
  await game.button('Close').click();
  await expect(game.moves).toHaveText('0 moves');
});

test('5.7: watching the solution does not count as solving the level, but closing it brings back a message that was there before', async ({ game }) => {
  await game.button('Show solution').click();
  await expect(game.button('Replay')).toBeVisible();
  await expect(game.win).toBeHidden();
  await game.button('Close').click();
  await expect(game.win).toBeHidden();
  await game.solve();
  await expect(game.win).toBeVisible();
  await game.button('Show solution').click();
  await expect(game.win).toBeHidden();
  await game.button('Close').click();
  await expect(game.win).toBeVisible();
});
