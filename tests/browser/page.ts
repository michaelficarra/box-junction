import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { Vector3 } from 'three';
import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { BoardCamera, MAX_TILT } from '../../src/render/camera.ts';
import { SITE } from './site.ts';

/** A place on the board, in cells from its top left corner. */
export type Place = readonly [x: number, z: number];

/**
 * A level that takes 2 moves. The car in the fourth column can go up by 1 cell or down by up to 3.
 *
 * ```text
 * o o o o o o
 * o o o B o o
 * A A o B o o
 * o o o o o o
 * o o o o o o
 * C C o o o o
 * ```
 */
export const EASY = boardId(parseBoard('oooooooooBooAAoBooooooooooooooCCoooo'));
/** The middle of each vehicle in `EASY`. */
export const CABRIO: Place = [1, 2.5];
export const CAR: Place = [3.5, 2];
export const OTHER: Place = [1, 5.5];
/** Somewhere in `EASY` with no vehicle on it. */
export const ROAD: Place = [4.7, 4.5];

/** Somewhere on the road outside the barriers. */
export const OUTSIDE: Place = [7, 4.4];

/** The same as `EASY`, except that the car starts 1 cell further up, out of the cabrio's way. It takes 1 move. */
export const EASIER = boardId(parseBoard('oooBoooooBooAAooooooooooooooooCCoooo'));

/** A level that takes 60 moves, which is long enough to do things while its solution plays. */
export const LONG = boardId(parseBoard('IBBxooIooLDDJAALooJoKEEMFFKooMGGHHHM'));

/** How many levels match the filters that someone starts with. */
export const DEFAULT_COUNT = '1,680,108';

/** Keeps the page from working out any difficulties until `release` is called on it. */
export const holdRatings = (page: Page) => page.evaluate(() => {
  const held: (() => void)[] = [];
  window.Worker = class extends Worker {
    override postMessage(call: { request: { ask: string } }) {
      if (call.request.ask === 'rate') held.push(() => { super.postMessage(call); }); else super.postMessage(call);
    }
  };
  addEventListener('release', () => { for (const go of held.splice(0)) go(); });
});
export const release = (page: Page) => page.evaluate(() => dispatchEvent(new Event('release')));

/** The page, with shorthand for playing on it. */
export class GamePage {
  readonly page: Page;
  readonly board: Locator;
  /** The part of the window that the board is in, with none of the page's controls. */
  readonly clear: Locator;
  readonly moves: Locator;
  readonly best: Locator;
  readonly difficulty: Locator;
  readonly message: Locator;
  /** How many levels match the filters. */
  readonly count: Locator;
  /** The message over the board once the level is solved. */
  readonly win: Locator;
  /** How far the playback of a solution has got. */
  readonly step: Locator;
  /** What a screen reader was last told. */
  readonly announced: Locator;
  /** Whether the level in the editor can be solved. */
  readonly verdict: Locator;
  /** How far the view is tilted, in radians. */
  #tilt = 0;
  /** How far the board is turned, in quarter turns. */
  #turn = 0;

  constructor(page: Page) {
    this.page = page;
    this.board = page.getByRole('application', { name: 'Puzzle board' });
    this.clear = page.locator('.board');
    this.moves = page.locator('#moves');
    this.best = page.locator('#best');
    this.difficulty = page.locator('#difficulty');
    this.message = page.locator('#message');
    this.count = page.locator('#count');
    this.win = page.locator('#win');
    this.step = page.locator('#step');
    this.announced = page.locator('#announce');
    this.verdict = page.getByRole('group', { name: 'Whether the level can be solved' });
  }

  /** Opens a level, and waits until it can be played and its difficulty is known. */
  async open(id = EASY): Promise<void> {
    await this.page.goto(`#${id}`);
    await expect(this.moves).toHaveText('0 moves');
    // On a slow computer, this can come after the first move, and be added to what is announced about that.
    await expect(this.difficulty).not.toHaveText('Difficulty: …');
    // The first board fades in, which would make a picture of it depend on when it was taken.
    await expect(this.board).toHaveCSS('opacity', '1');
  }

  /** Opens a level in the editor by way of the game, and waits until it has been checked. */
  async edit(id = EASY): Promise<void> {
    await this.open(id);
    await this.button('Edit level').click();
    await expect(this.verdict).toHaveText(/^\d+ moves?Difficulty: \d+ of 10$/);
  }

  button(name: string): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  slider(name: string): Locator {
    return this.page.getByRole('slider', { name, exact: true });
  }

  /** Finds where a place on the board is in the window. */
  async inWindow([x, z]: Place): Promise<{ x: number; y: number }> {
    const [canvas, clear] = [(await this.board.boundingBox())!, (await this.clear.boundingBox())!];
    const view = new BoardCamera();
    view.frame({ left: clear.x - canvas.x, top: clear.y - canvas.y, width: clear.width, height: clear.height }, canvas, this.#tilt, this.#turn);
    const { x: across, y: up } = new Vector3(x, 0, z).project(view.camera);
    return { x: canvas.x + (1 + across) / 2 * canvas.width, y: canvas.y + (1 - up) / 2 * canvas.height };
  }

  /** Opens the filters, if they are not open already. */
  async openFilters(): Promise<void> {
    if (!await this.count.isVisible()) await this.button('Filters').click();
    await expect(this.count).toBeVisible();
  }

  /** Changes 1 end of a filter, such as "Most trucks". */
  async filter(name: string, value: number): Promise<void> {
    await this.openFilters();
    await this.slider(name).fill(String(value));
  }

  /** Tilts the view as far as it goes. */
  async tilt(): Promise<void> {
    await this.page.keyboard.down('Shift');
    await this.drag(ROAD, [4.7, -0.5]);
    await this.page.keyboard.up('Shift');
    this.#tilt = MAX_TILT;
  }

  /** Turns the board anticlockwise by a quarter, which puts the exit at the top. */
  async turn(): Promise<void> {
    await this.board.focus();
    for (let i = 0; i < 6; i++) await this.board.press('ArrowRight');
    this.#turn = 1;
  }

  /** Tilts the view as far as it goes by scrolling, and waits until it is there. */
  async scrollUp(): Promise<void> {
    await this.page.mouse.wheel(0, -2000);
    await expect(async () => {
      const before = await this.clear.screenshot();
      await this.page.waitForTimeout(100);
      expect(await this.alike(await this.clear.screenshot(), before)).toBe(true);
    }).toPass();
    this.#tilt = MAX_TILT;
  }

  /**
   * Turns the board by dragging a place outside it around its middle, by a number of quarters anticlockwise. Something else
   * can happen halfway.
   */
  async dragAround(place: Place, quarters: number, halfway?: () => Promise<void>): Promise<void> {
    await this.point(place);
    await this.page.mouse.down();
    const [from, steps] = [this.#turn, Math.ceil(Math.abs(quarters) * 6)];
    for (let i = 1; i <= steps; i++) {
      this.#turn = from + quarters * i / steps;
      await this.point(place);
      if (i === Math.ceil(steps / 2)) await halfway?.();
    }
    await this.page.mouse.up();
  }

  /** Stops the page's clock, so that nothing moves by itself until the clock does. */
  async stopClock(): Promise<void> {
    await this.page.clock.install();
    // The clock can only stop at a time that is still to come, and a slow computer can take several seconds to get this far.
    await this.page.clock.pauseAt(Date.now() + 60_000);
  }

  /** Moves the mouse to a place on the board. */
  async point(place: Place, steps = 1): Promise<void> {
    const { x, y } = await this.inWindow(place);
    await this.page.mouse.move(x, y, { steps });
  }

  /** Presses and lets go without moving. */
  async tap(place: Place): Promise<void> {
    await this.point(place);
    await this.page.mouse.down();
    await this.page.mouse.up();
  }

  /** Drags from 1 place to another. */
  async drag(from: Place, to: Place): Promise<void> {
    await this.point(from);
    await this.page.mouse.down();
    await this.point(to, 8);
    await this.page.mouse.up();
  }

  /** Solves `EASY` in the fewest possible moves. */
  async solve(): Promise<void> {
    await this.drag(CAR, [3.5, 5]);
    await this.drag(CABRIO, [5, 2.5]);
  }

  /** Drags with a finger, which the browser could take for scrolling instead. */
  async swipe(from: Place, to: Place): Promise<void> {
    await this.touch([from], [to]);
  }

  /** Moves fingers from one step to the next, and then lifts them. Each step has a place for every finger, and can add more of them. */
  async touch(...steps: readonly (readonly Place[])[]): Promise<void> {
    const browser = await this.page.context().newCDPSession(this.page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: readonly { x: number; y: number }[]) => (
      browser.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, id) => ({ ...point, id })) })
    );
    let last: { x: number; y: number }[] = [];
    for (const step of steps) {
      const next = await Promise.all(step.map(place => this.inWindow(place)));
      for (let i = 1; last.length && i <= 8; i++) {
        const along = (a: number, b: number) => a + (b - a) * i / 8;
        await send('touchMove', last.map(({ x, y }, finger) => ({ x: along(x, next[finger].x), y: along(y, next[finger].y) })));
      }
      if (next.length > last.length) await send('touchStart', next);
      last = next;
    }
    await send('touchEnd', []);
  }

  /** Takes a picture of the board once it has stopped moving. */
  async picture(): Promise<Buffer> {
    let last = await this.clear.screenshot();
    await expect(async () => {
      const next = await this.clear.screenshot();
      const same = await this.alike(next, last);
      last = next;
      expect(same).toBe(true);
    }).toPass();
    return last;
  }

  /** Measures the average colour of a small patch of the board, with each part of it from 0 to 255. */
  async colour(place: Place): Promise<{ red: number; green: number; blue: number }> {
    const { x, y } = await this.inWindow(place);
    const patch = await this.page.screenshot({ clip: { x: x - 2, y: y - 2, width: 4, height: 4 } });
    const [pixels] = await this.#read([patch]);
    const average = (part: number) => pixels.reduce((sum, value, i) => sum + (i % 4 === part ? value : 0), 0) / (pixels.length / 4);
    return { red: average(0), green: average(1), blue: average(2) };
  }

  /** Measures how bright a small patch of the board is, from 0 to 255. */
  async brightness(place: Place): Promise<number> {
    const { red, green, blue } = await this.colour(place);
    return (red + green + blue) / 3;
  }

  /**
   * Whether 2 pictures look the same. Rounding can change any value by 1 step out of 255, and a few of them by a little more
   * where there is fine detail, such as the worn paint on the road. Nobody could see that. Turning the board by a tenth of a
   * degree already changes far more of them.
   */
  async alike(one: Buffer, other: Buffer): Promise<boolean> {
    if (one.equals(other)) return true;
    const [a, b] = await this.#read([one, other]);
    const changes = a.map((value, i) => Math.abs(value - b[i]));
    return a.length === b.length && changes.every(change => change <= 10) && changes.filter(change => change > 2).length <= a.length / 20_000;
  }

  /** Returns the red, green, blue, and opacity of every pixel in each picture, from 0 to 255. */
  async #read(pictures: readonly Buffer[]): Promise<Buffer[]> {
    const pixels = await this.page.evaluate(pictures => Promise.all(pictures.map(async picture => {
      const image = new Image();
      image.src = `data:image/png;base64,${picture}`;
      await image.decode();
      const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      // Text crosses from the page to the test far more quickly than a list of numbers.
      let text = '';
      for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode(...data.subarray(i, i + 0x8000));
      return btoa(text);
    })), pictures.map(picture => picture.toString('base64')));
    return pixels.map(text => Buffer.from(text, 'base64'));
  }
}

/** Every test checks that nothing went wrong on the page, and that it asked for nothing beyond the site's own files. */
export const test = base.extend<{ game: GamePage; expectedErrors: RegExp | null }>({
  expectedErrors: [null, { option: true }],
  game: async ({ page, expectedErrors }, use) => {
    const problems: string[] = [];
    page.on('pageerror', error => problems.push(error.message));
    page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
    page.on('request', request => {
      const url = request.url();
      if (!url.startsWith(SITE) && !url.startsWith('blob:') && !url.startsWith('data:')) problems.push(`Asked for ${url}`);
    });
    await use(new GamePage(page));
    expect(problems.filter(problem => !expectedErrors?.test(problem))).toEqual([]);
  },
});
export { expect };
