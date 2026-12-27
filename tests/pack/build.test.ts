import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { formatBoard } from '../../src/engine/board.ts';
import { Explorer } from '../../src/engine/solver.ts';
import { Catalogue } from '../../src/catalogue/catalogue.ts';
import { CatalogueError } from '../../src/catalogue/format.ts';
import { buildCatalogue } from '../../tools/pack/build.ts';
import { reduceRows } from '../../tools/pack/reduce.ts';
import { parseRow } from '../../tools/pack/source.ts';

const rows = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8').trimEnd().split('\n');
const files = await buildCatalogue(reduceRows(rows));

/** Reads built files in place of the network, and notes which ones are asked for. */
function library(from = files) {
  const asked: string[] = [];
  const read = (path: string) => {
    asked.push(path);
    const file = from.get(path);
    return file ? Promise.resolve(file) : Promise.reject(new Error(`There is no ${path}`));
  };
  return { asked, read };
}

describe('packing rows into a catalogue', () => {
  test('every level comes back with the same start and number of moves', async () => {
    const catalogue = await Catalogue.open(library().read);
    const explorer = new Explorer();
    const found: string[] = [];
    for (const bucket of catalogue.buckets) {
      for (let offset = 0; offset < bucket.count; offset++) {
        const { start, moves } = explorer.explore(await catalogue.lowestBoard(bucket, offset));
        expect(moves).toBe(bucket.moves);
        found.push(`${moves} ${formatBoard(start!)}`);
      }
    }
    const expected = rows.map(row => parseRow(row)).map(({ moves, board }) => `${moves} ${formatBoard(board)}`);
    expect(found.sort()).toEqual(expected.sort());
  });

  test('buckets count the parts of their levels', async () => {
    const { buckets } = await Catalogue.open(library().read);
    expect(buckets.reduce((sum, bucket) => sum + bucket.count, 0)).toBe(12);
    expect(buckets.find(bucket => bucket.moves === 3)).toEqual({ cones: 0, moves: 3, trucks: 0, cars: 3, count: 1 });
  });

  test('levels are filed by their cones and moves, along with 1 index', () => {
    expect([...files.keys()].sort()).toEqual([
      '0-03.bin', '0-12.bin', '0-23.bin', '0-25.bin', '0-40.bin',
      '1-12.bin', '1-25.bin', '1-40.bin', '1-60.bin',
      '2-12.bin', '2-25.bin', '2-40.bin', 'index.bin',
    ]);
  });

  test('a repeated level is refused', async () => {
    await expect(buildCatalogue(reduceRows([rows[0], rows[0]]))).rejects.toThrow(/repeat/);
  });
});

describe('reading the catalogue', () => {
  test('only fetches the group that a level is in, and only once', async () => {
    const { asked, read } = library();
    const catalogue = await Catalogue.open(read);
    expect(asked).toEqual(['index.bin']);
    await catalogue.lowestBoard(catalogue.buckets[0], 0);
    await catalogue.lowestBoard(catalogue.buckets[0], 0);
    expect(asked).toEqual(['index.bin', '0-03.bin']);
  });

  test('a group that failed to load is asked for again the next time', async () => {
    const { read } = library();
    let online = true;
    const catalogue = await Catalogue.open(path => (online ? read(path) : Promise.reject(new Error('offline'))));
    online = false;
    await expect(catalogue.lowestBoard(catalogue.buckets[0], 0)).rejects.toThrow('offline');
    online = true;
    await expect(catalogue.lowestBoard(catalogue.buckets[0], 0)).resolves.toBeDefined();
  });

  test('a group file that belongs somewhere else is refused', async () => {
    const swapped = new Map(files).set('0-03.bin', files.get('index.bin')!);
    const catalogue = await Catalogue.open(library(swapped).read);
    await expect(catalogue.lowestBoard(catalogue.buckets[0], 0)).rejects.toThrow(CatalogueError);
  });
});
