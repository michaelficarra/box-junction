import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { VISIBLE } from '../../src/render/camera.ts';
import { SITE } from './site.ts';

/** A place on the board, in cells from its top left corner. */
type Place = readonly [x: number, z: number];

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

/** A level that takes 60 moves, which is long enough to do things while its solution plays. */
export const LONG = boardId(parseBoard('IBBxooIooLDDJAALooJoKEEMFFKooMGGHHHM'));

/** The page, with shorthand for playing on it. */
export class GamePage {
  readonly page: Page;
  readonly board: Locator;
  readonly moves: Locator;
  readonly best: Locator;
  readonly message: Locator;
  /** How far the playback of a solution has got. */
  readonly step: Locator;
  /** What a screen reader was last told. */
  readonly announced: Locator;

  constructor(page: Page) {
    this.page = page;
    this.board = page.getByRole('application', { name: 'Puzzle board' });
    this.moves = page.locator('#moves');
    this.best = page.locator('#best');
    this.message = page.locator('#message');
    this.step = page.locator('#step');
    this.announced = page.locator('#announce');
  }

  /** Opens a level, and waits until it can be played. */
  async open(id = EASY): Promise<void> {
    await this.page.goto(`#${id}`);
    await expect(this.moves).toHaveText('0 moves');
  }

  button(name: string): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  /** Moves the pointer to a place on the board. This is only accurate while the view is straight down. */
  async point([x, z]: Place, steps = 1): Promise<void> {
    const box = (await this.board.boundingBox())!;
    await this.page.mouse.move(
      box.x + (x - VISIBLE.left) / (VISIBLE.right - VISIBLE.left) * box.width,
      box.y + (z - VISIBLE.top) / (VISIBLE.bottom - VISIBLE.top) * box.height,
      { steps },
    );
  }

  /** Drags from 1 place to another. */
  async drag(from: Place, to: Place): Promise<void> {
    await this.board.scrollIntoViewIfNeeded();
    await this.point(from);
    await this.page.mouse.down();
    await this.point(to, 8);
    await this.page.mouse.up();
  }

  /** Takes a picture of the board once it has stopped moving. */
  async picture(): Promise<Buffer> {
    let last = await this.board.screenshot();
    await expect(async () => {
      const next = await this.board.screenshot();
      const same = next.equals(last);
      last = next;
      expect(same).toBe(true);
    }).toPass();
    return last;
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
