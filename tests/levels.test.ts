import { describe, expect, test } from 'vitest';
import type { ReadFile } from '../src/catalogue/catalogue.ts';
import { CATALOGUE_PATH, decodeGroup, groupPath, unseal } from '../src/catalogue/format.ts';
import type { Bucket } from '../src/catalogue/search.ts';
import { formatBoard, GOAL, moveVehicle, parseBoard, slideRange, type Board } from '../src/engine/board.ts';
import { difficulty } from '../src/engine/difficulty.ts';
import { boardId } from '../src/engine/id.ts';
import { Numbering, partsOf } from '../src/engine/numbering.ts';
import { Explorer, solve } from '../src/engine/solver.ts';
import { Library, type Level } from '../src/levels/library.ts';
import { field, fixtures, readPublic, rows } from './fixtures.ts';

// These use the catalogue that is published with the game.
const read: ReadFile = path => readPublic(`${CATALOGUE_PATH}/${path}`);
const library = new Library(read);
const buckets = await library.buckets();

/** Finds where the catalogue keeps a level: in which bucket, and at which place there. */
async function locate(start: Board, moves: number): Promise<[bucket: Bucket, offset: number]> {
  const { lowest, network } = new Explorer().explore(start);
  const rating = difficulty(network);
  const { cones, trucks, cars } = partsOf(start);
  const group = buckets.filter(bucket => bucket.cones === cones && bucket.moves === moves);
  const place = group.findIndex(bucket => bucket.difficulty === rating && bucket.trucks === trucks && bucket.cars === cars);
  const numbers = decodeGroup(await unseal(await read(groupPath(cones, moves))), group.map(bucket => bucket.count))[place];
  return [group[place], numbers.indexOf(new Numbering({ cones, trucks, cars }).number(lowest))];
}

/** Opens a board from its link alone. */
const open = (board: string) => new Library(() => Promise.reject(new Error('Offline'))).open(boardId(parseBoard(board)));

describe('the levels in the game', () => {
  test('1.1: there are as many as in the database, for each number of cones', () => {
    const count = (cones: number) => buckets.reduce((sum, bucket) => sum + (bucket.cones === cones ? bucket.count : 0), 0);
    expect([0, 1, 2].map(count)).toEqual([476_118, 1_109_498, 991_796]);
  });

  test.each(rows)('1.1, 1.3, 1.4, 7.1: $text from the database starts in the same place, needs $moves moves, and has a difficulty and a link', async ({ moves, text }) => {
    const board = parseBoard(text);
    const level = await library.pick(...await locate(board, moves));
    expect(formatBoard(level.start)).toBe(formatBoard(board));
    expect(level.solution).toHaveLength(moves);
    expect(level.id).toMatch(/^[0-9A-Za-z]{7}$/);
    // A link leads to the same level, but its difficulty has to be worked out again.
    expect(library.open(level.id)).toEqual({ ...level, difficulty: null });
    expect(library.rate(level.id)).toBe(level.difficulty);
  });

  // These are the levels whose vehicles can reach the fewest arrangements, which makes them quick to solve over and over.
  test.each(rows.slice(0, 3))('1.2: nothing within reach of $text needs more than $moves moves', ({ moves, text }) => {
    let board = parseBoard(text);
    let seed = 1;
    const random = (below: number) => (seed = seed * 48271 % 2147483647) % below;
    for (let i = 0; i < 400; i++) {
      const vehicle = random(board.vehicles.length);
      const [low, high] = slideRange(board, vehicle);
      board = moveVehicle(board, vehicle, low + random(high - low + 1));
      if (i % 8 === 0) expect(solve(board)!.length).toBeLessThanOrEqual(moves);
    }
  });
});

for (const fixture of fixtures('solutions')) {
  test(fixture.description, () => {
    const { start, solution } = open(fixture.board) as Level;
    expect(solution).toHaveLength(Number(field(fixture, 'moves')));
    // Making a move that is against the rules would throw.
    const end = solution.reduce((board, { vehicle, to }) => moveVehicle(board, vehicle, to), start);
    expect(end.positions[0]).toBe(GOAL);
  });
}

describe('links', () => {
  test('7.3: lead to the same levels as they always have', () => {
    expect(rows.slice(0, 3).map(({ text }) => boardId(parseBoard(text)))).toEqual(['V8V182V', 'X7L0XqG', '0g8pKaC']);
  });

  test.each([
    ['', 'nothing'],
    ['V8V182', 'too little'],
    ['V8V182VV', 'too much'],
    ['V8V-82V', 'something other than letters and digits'],
    ['zzzzzzz', 'an ID that is beyond the last board'],
    [boardId(parseBoard('ooooooooooooooooAAoooooooooooooooooo')), 'a board that is solved already'],
  ])('7.7: "%s" is not a level, because it is %s', id => {
    expect(library.open(id)).toBe('unknown');
  });

  for (const { description, board } of fixtures('unsolvable')) test(description, () => expect(open(board)).toBe('unsolvable'));
});
