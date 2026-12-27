import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { Catalogue } from '../../src/catalogue/catalogue.ts';
import { countMatches, DEFAULT_FILTERS, FILTER_LIMITS, histogram } from '../../src/catalogue/search.ts';
import { decodeGroup, groupPath, unseal } from '../../src/catalogue/format.ts';
import { Numbering, partsOf } from '../../src/engine/numbering.ts';
import { Library } from '../../src/levels/library.ts';
import { reduceRows, splitRecord } from '../../tools/pack/reduce.ts';

// Checks the catalogue that is published with the game against a fixed sample of the source. `npm run verify` checks all of it.
const read = async (path: string) => new Uint8Array(await readFile(new URL(`../../public/data/v1/${path}`, import.meta.url)));
const { buckets } = await Catalogue.open(read);

test('the catalogue has every level in the source, split by its number of cones', () => {
  expect(histogram(buckets, FILTER_LIMITS, 'cones')).toEqual([476_118, 1_109_498, 991_796]);
  expect(countMatches(buckets, DEFAULT_FILTERS)).toBe(2_504_508);
  expect(buckets).toHaveLength(4473);
});

const rows = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8').trimEnd().split('\n');
const everything = new Numbering();

test.each(rows)('it has %s', async row => {
  const { number, moves } = splitRecord(reduceRows([row])[0]);
  const lowest = everything.board(number);
  const parts = partsOf(lowest);
  const group = buckets.filter(bucket => bucket.cones === parts.cones && bucket.moves === moves);
  const numbers = decodeGroup(await unseal(await read(groupPath(parts.cones, moves))), group.map(bucket => bucket.count));
  const place = group.findIndex(bucket => bucket.trucks === parts.trucks && bucket.cars === parts.cars);
  expect(numbers[place]).toContain(new Numbering(parts).number(lowest));
});

test('levels from all over the catalogue take the number of moves that they are filed under', async () => {
  const library = new Library(read);
  for (let i = 0; i < 6; i++) {
    const bucket = buckets[Math.floor((i + 0.5) / 6 * buckets.length)];
    const { solution } = await library.pick(bucket, bucket.count - 1);
    expect(solution).toHaveLength(bucket.moves);
  }
});
