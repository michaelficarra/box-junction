import { CABRIO, CAR, EASIER, EASY, expect, LONG, OTHER, ROAD, test } from './page.ts';

test.beforeEach(({ game }) => game.open());

test('a drag slides a vehicle, and counts as 1 move however far it goes', async ({ game }) => {
  await game.drag(CAR, [3.5, 5]);
  await expect(game.moves).toHaveText('1 move');
  await expect(game.announced).toHaveText(/moved down 3\.$/);
});

test('a finger can slide vehicles and tilt the view, without scrolling the page', async ({ game, hasTouch, browserName }) => {
  test.skip(!hasTouch || browserName !== 'chromium', 'Only Chromium can imitate a finger that moves');
  await game.swipe(CAR, [3.5, 5]);
  await expect(game.announced).toHaveText(/moved down 3\.$/);
  const overhead = await game.picture();
  await game.swipe(ROAD, [4.7, 2]);
  expect(await game.alike(await game.picture(), overhead)).toBe(false);
  await expect(game.moves).toHaveText('1 move');
  expect(await game.page.evaluate(() => scrollY)).toBe(0);
});

test('a vehicle stops at whatever is in its way', async ({ game }) => {
  await game.drag(CABRIO, [5.5, 2.5]);
  await expect(game.announced).toHaveText('Gold cabrio moved right 1.');
});

test('a vehicle only slides along its own length', async ({ game }) => {
  await game.drag(OTHER, [1, 3.5]);
  await expect(game.moves).toHaveText('0 moves');
});

test('getting the cabrio to the exit solves the level, and it drives out by itself', async ({ game }) => {
  await expect(game.best).toHaveText('Best possible: 2');
  await game.drag(CAR, [3.5, 5]);
  await game.drag(CABRIO, [5, 2.5]);
  await expect(game.moves).toHaveText('Solved in 2 moves');
  await expect(game.announced).toHaveText(/Solved in 2 moves\.$/);
});

test('undo takes back 1 move, and reset takes back all of them', async ({ game }) => {
  await expect(game.button('Undo')).toBeDisabled();
  await game.drag(CAR, [3.5, 5]);
  await game.drag(OTHER, [3, 5.5]);
  await game.drag(CABRIO, [2, 2.5]);
  await expect(game.moves).toHaveText('3 moves');
  await game.button('Undo').click();
  await expect(game.moves).toHaveText('2 moves');
  await expect(game.announced).toHaveText('Took back a move. 2 moves so far.');
  await game.button('Reset').click();
  await expect(game.moves).toHaveText('0 moves');
  await expect(game.button('Undo')).toBeDisabled();
});

test('the whole game can be played from the keyboard', async ({ game }) => {
  await game.board.focus();
  await game.board.press('Space');
  await expect(game.announced).toHaveText('Gold cabrio, row 3, columns 1 to 2. It can move right 1.');
  await game.board.press('Space');
  await expect(game.announced).toHaveText(/column 4, rows 2 to 3\. It can move up 1 or down 3\.$/);
  for (let i = 0; i < 2; i++) await game.board.press('ArrowDown');
  await expect(game.moves).toHaveText('1 move');
  // The car cannot go sideways, so this does nothing.
  await game.board.press('ArrowRight');
  await expect(game.moves).toHaveText('1 move');
  await game.board.press('Shift+Space');
  for (let i = 0; i < 4; i++) await game.board.press('ArrowRight');
  await expect(game.moves).toHaveText('Solved in 2 moves');
});

test('a drag lights up the cells where the vehicle would land, until it is let go', async ({ game }) => {
  // The keyboard takes the car to the same place without lighting anything up.
  await game.board.press('Space');
  await game.board.press('Space');
  for (let i = 0; i < 3; i++) await game.board.press('ArrowDown');
  await expect(game.moves).toHaveText('1 move');
  await game.board.press('Escape');
  // The mark around the board that has the keyboard's focus shows at its corners.
  await game.board.blur();
  const unlit = await game.picture();
  await game.button('Reset').click();
  await game.picture();

  const [above, below] = [[3.5, 3.2], [3.5, 5.8]] as const;
  await game.point(CAR);
  await game.page.mouse.down();
  // The car is just short of halfway between 2 cells, and then just past it.
  await game.point([3.5, 4.4]);
  const short = { above: await game.brightness(above), below: await game.brightness(below) };
  await game.point([3.5, 4.6]);
  const past = { above: await game.brightness(above), below: await game.brightness(below) };
  expect(short.above).toBeGreaterThan(past.above + 20);
  expect(past.below).toBeGreaterThan(short.below + 20);

  await game.page.mouse.up();
  expect(await game.alike(await game.picture(), unlit)).toBe(true);
});

test('a drag that would solve the level lights up the way out', async ({ game }) => {
  const outside = [7.3, 2.88] as const;
  await game.drag(CAR, [3.5, 5]);
  await game.point(CABRIO);
  await game.page.mouse.down();
  await game.point([4.4, 2.5]);
  const short = await game.brightness(outside);
  await game.point([4.6, 2.5]);
  expect(await game.brightness(outside)).toBeGreaterThan(short + 20);
});

test('a vehicle that is still settling goes to its cells when another one is grabbed', async ({ game }) => {
  await game.drag(CAR, [3.5, 5]);
  await game.point(OTHER);
  await game.page.mouse.down();
  const settled = await game.picture();
  await game.page.mouse.up();
  await game.button('Reset').click();
  await game.picture();

  // With the clock stopped, the car is let go between 2 cells and stays there until something else moves it.
  await game.page.clock.install();
  await game.page.clock.pauseAt(Date.now() + 1000);
  await game.drag(CAR, [3.5, 4.7]);
  await game.point(OTHER);
  await game.page.mouse.down();
  expect(await game.alike(await game.board.screenshot(), settled)).toBe(true);
});

test('a drag ends if another level opens in the middle of it', async ({ game }) => {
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

test('the board comes back after the browser takes its graphics memory away', async ({ game }) => {
  const before = await game.picture();
  await game.board.evaluate(async (canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    const restored = new Promise(resolve => { canvas.addEventListener('webglcontextrestored', resolve); });
    extension.loseContext();
    await new Promise(resolve => { setTimeout(resolve, 100); });
    extension.restoreContext();
    await restored;
  });
  expect(await game.alike(await game.picture(), before)).toBe(true);
});

test('dragging the road up tilts the view, and dragging it down returns to overhead', async ({ game }) => {
  const overhead = await game.picture();
  await game.drag(ROAD, [4.7, 2]);
  const tilted = await game.picture();
  expect(await game.alike(tilted, overhead)).toBe(false);
  await game.drag([4.7, 0.5], [4.7, 6]);
  expect(await game.alike(await game.picture(), overhead)).toBe(true);
  await expect(game.moves).toHaveText('0 moves');
});

test('the up and down arrow keys tilt the view when no vehicle is chosen', async ({ game }) => {
  await game.board.focus();
  const overhead = await game.picture();
  await game.board.press('ArrowUp');
  expect(await game.alike(await game.picture(), overhead)).toBe(false);
  await game.board.press('ArrowDown');
  expect(await game.alike(await game.picture(), overhead)).toBe(true);
});

test.describe('solution playback', () => {
  test('runs from the start to the exit, and then gives the board back as it was', async ({ game }) => {
    await game.drag(OTHER, [3, 5.5]);
    const before = await game.picture();
    await game.button('Show solution').click();
    await expect(game.moves).toHaveText('Solution');
    await expect(game.step).toHaveText('2 of 2');
    await expect(game.button('Replay')).toBeVisible();
    await game.button('Close').click();
    await expect(game.moves).toHaveText('1 move');
    await expect(game.button('Show solution')).toBeFocused();
    // The focus ring is outside the board, so the picture only changes if the board does.
    expect(await game.alike(await game.picture(), before)).toBe(true);
  });

  test('can be paused, stepped, and scrubbed', async ({ game }) => {
    await game.open(LONG);
    await game.button('Show solution').click();
    await game.button('Pause').click();
    await expect(game.button('Play')).toBeVisible();
    const scrubber = game.page.getByRole('slider', { name: 'Position in the solution' });
    await scrubber.fill('0');
    await expect(game.step).toHaveText('0 of 60');
    await expect(game.button('Previous move')).toBeDisabled();
    await game.button('Next move').click();
    await expect(game.step).toHaveText('1 of 60');
    await expect(game.announced).toHaveText(/^Move 1 of 60\. .+ moved (up|down|left|right) \d\.$/);
    await scrubber.fill('60');
    await expect(game.button('Next move')).toBeDisabled();
  });

  test('has 3 speeds', async ({ game }) => {
    await game.button('Show solution').click();
    const speed = game.page.locator('#speed');
    for (const label of ['1×', '2×', '0.5×', '1×']) {
      await expect(speed).toHaveText(label);
      await speed.click();
    }
  });

  test('vehicles cannot be moved while it is open', async ({ game }) => {
    await game.button('Show solution').click();
    await expect(game.button('Replay')).toBeVisible();
    await game.drag(OTHER, [3, 5.5]);
    await game.button('Close').click();
    await expect(game.moves).toHaveText('0 moves');
  });
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('playback jumps from move to move, without sliding', async ({ game }) => {
    await game.button('Show solution').click();
    await expect(game.button('Replay')).toBeVisible();
    await game.page.getByRole('slider', { name: 'Position in the solution' }).fill('0');
    const steps = await game.page.evaluate(async () => {
      // Every frame of a slide would ask for the next one.
      let frames = 0;
      const request = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => { frames++; return request(callback); };
      document.querySelector<HTMLButtonElement>('#forward')!.click();
      await new Promise(resolve => setTimeout(resolve, 400));
      return frames;
    });
    expect(steps).toBeLessThan(3);
    await expect(game.step).toHaveText('1 of 2');
  });
});

test('the link can be copied', async ({ game }) => {
  // Reading the real clipboard needs a permission that only some browsers can grant to a test.
  await game.page.evaluate(() => {
    navigator.clipboard.writeText = text => { document.body.dataset.copied = text; return Promise.resolve(); };
  });
  await game.button('Copy link').click();
  await expect(game.page.getByRole('button', { name: 'Link copied' })).toBeVisible();
  await expect(game.page.locator('body')).toHaveAttribute('data-copied', `${game.page.url().split('#')[0]}#${EASY}`);
});

test('a link that cannot be copied says where else to find it', async ({ game }) => {
  await game.page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('Not allowed')); });
  await game.button('Copy link').click();
  await expect(game.message).toHaveText('The link could not be copied, but it is also in the address bar.');
});
