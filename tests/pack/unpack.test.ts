import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Catalogue } from '../../src/catalogue/catalogue.ts';
import { buildCatalogue } from '../../tools/pack/build.ts';
import { reduceRows } from '../../tools/pack/reduce.ts';
import { rowLevel, unpackLevels } from '../../tools/pack/unpack.ts';

const rows = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8').trimEnd().split('\n');

test('packed levels come back as the moves and start boards that they were made from', async () => {
  const files = await buildCatalogue(reduceRows(rows));
  const catalogue = await Catalogue.open(path => Promise.resolve(files.get(path)!));
  const levels: string[] = [];
  for (const bucket of catalogue.buckets) levels.push(...await unpackLevels(catalogue, { bucket, from: 0, to: bucket.count }));
  expect(levels.sort()).toEqual(rows.map(rowLevel).sort());
});

test('levels are compared by their boards, whatever letters the vehicles have', () => {
  expect(rowLevel('03 ooooCCoooooBAAoooBooooDDoooooooooooo 505')).toBe(rowLevel(rows[2]));
});
