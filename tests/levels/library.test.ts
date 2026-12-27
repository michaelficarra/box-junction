import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { ReadFile } from '../../src/catalogue/catalogue.ts';
import { formatBoard, parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { Library } from '../../src/levels/library.ts';
import { buildCatalogue } from '../../tools/pack/build.ts';
import { reduceRows } from '../../tools/pack/reduce.ts';

const rows = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8').trimEnd().split('\n').slice(0, 3);
const files = await buildCatalogue(reduceRows(rows));
const read: ReadFile = path => Promise.resolve(files.get(path)!);
const offline: ReadFile = () => Promise.reject(new Error('offline'));

describe('levels from the catalogue', () => {
  test('come with their start board, a shortest solution, and an ID that leads back to them', async () => {
    const library = new Library(read);
    const buckets = await library.buckets();
    const level = await library.pick(buckets[0], 0);
    expect(level.solution).toHaveLength(3);
    expect(formatBoard(level.start)).toBe(formatBoard(parseBoard('ooooBBoooooDAAoooDooooCCoooooooooooo')));
    expect(library.open(level.id)).toEqual(level);
  });

  test('can be asked for again after the index failed to load', async () => {
    let online = false;
    const library = new Library(path => (online ? read(path) : offline(path)));
    await expect(library.buckets()).rejects.toThrow('offline');
    online = true;
    await expect(library.buckets()).resolves.toHaveLength(3);
  });
});

describe('levels from a link', () => {
  test('open without the catalogue', () => {
    const board = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
    const level = new Library(offline).open(boardId(board));
    expect(level).toMatchObject({ start: board, solution: [{ vehicle: 1 }, { vehicle: 0, to: 4 }] });
  });

  test.each([
    ['', 'empty'],
    ['V8V18', 'too short'],
    ['V8V182V!', 'too long'],
    ['zzzzzzz', 'past the last board'],
  ])('"%s" is not a level: %s', id => {
    expect(new Library(offline).open(id)).toBe('unknown');
  });

  test('a board that is already solved is not a level', () => {
    expect(new Library(offline).open(boardId(parseBoard('ooooooooooooooooAAoooooooooooooooooo')))).toBe('unknown');
  });

  test('a board that cannot be solved says so', () => {
    // A cone and a truck keep the car across the lane.
    expect(new Library(offline).open(boardId(parseBoard('oooooxoooooBAAoooBoooooxoooooooooooo')))).toBe('unsolvable');
  });
});
