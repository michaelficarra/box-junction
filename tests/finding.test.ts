import { describe, expect, test } from 'vitest';
import { CATALOGUE_PATH } from '../src/catalogue/format.ts';
import { countMatches, DEFAULT_FILTERS, FILTER_LIMITS, histogram, pickLevel, readFilters, type Bucket, type Filters } from '../src/catalogue/search.ts';
import { partsOf } from '../src/engine/numbering.ts';
import { Library } from '../src/levels/library.ts';
import { readPublic } from './fixtures.ts';

const buckets: Bucket[] = [
  { cones: 0, moves: 1, difficulty: 1, trucks: 0, cars: 3, count: 5 },
  { cones: 0, moves: 9, difficulty: 4, trucks: 2, cars: 7, count: 40 },
  { cones: 1, moves: 9, difficulty: 3, trucks: 4, cars: 11, count: 300 },
  { cones: 1, moves: 30, difficulty: 8, trucks: 5, cars: 2, count: 2000 },
  { cones: 2, moves: 60, difficulty: 10, trucks: 7, cars: 0, count: 1 },
];
const only = (change: Partial<Filters>): Filters => ({ ...FILTER_LIMITS, ...change });

describe('filters', () => {
  test.each<[string, Partial<Filters>, number]>([
    ['no limits', {}, 2346],
    ['a difficulty, with levels at both ends of the range', { difficulty: [4, 8] }, 2040],
    ['a number of trucks', { trucks: [2, 4] }, 340],
    ['a number of cars', { cars: [3, 7] }, 45],
    ['a single number of cones', { cones: [1, 1] }, 2300],
    ['several limits at once', { difficulty: [2, 10], trucks: [2, 5], cars: [3, 11] }, 340],
    ['limits that no level is within', { trucks: [7, 7], cars: [5, 15] }, 0],
  ])('6.1: %s', (_, change, count) => {
    expect(countMatches(buckets, only(change))).toBe(count);
  });
});

describe('filters that were saved', () => {
  test('6.15: are the same when they are read back', () => {
    const filters: Filters = { difficulty: [2, 9], trucks: [0, 7], cars: [3, 3], cones: [1, 2] };
    expect(readFilters(JSON.stringify(filters))).toEqual(filters);
  });

  test('6.15: go on allowing every difficulty if they are from before there was a filter for it', () => {
    const filters = { trucks: [0, 7], cars: [3, 3], cones: [1, 2] };
    expect(readFilters(JSON.stringify(filters))).toEqual({ ...filters, difficulty: [1, 10] });
  });

  test('6.15: are the same, apart from any that the game no longer has', () => {
    const filters: Filters = { difficulty: [2, 9], trucks: [0, 7], cars: [3, 3], cones: [1, 2] };
    expect(readFilters(JSON.stringify({ ...filters, moves: [12, 40] }))).toEqual(filters);
  });

  const good = { difficulty: [1, 10], trucks: [0, 7], cars: [0, 15], cones: [0, 2] };
  test.each([
    ['nothing', null],
    ['an empty text', ''],
    ['something other than JSON', '{"trucks":'],
    ['something other than filters', 'null'],
    ['too few filters', JSON.stringify({ ...good, cones: undefined })],
    ['a difficulty that is too high', JSON.stringify({ ...good, difficulty: [1, 11] })],
    ['a filter with 1 end', JSON.stringify({ ...good, cars: [4] })],
    ['a filter with ends that cross', JSON.stringify({ ...good, cars: [5, 4] })],
    ['a value that is too low', JSON.stringify({ ...good, difficulty: [0, 10] })],
    ['a value that is too high', JSON.stringify({ ...good, trucks: [0, 8] })],
    ['a value between 2 whole numbers', JSON.stringify({ ...good, trucks: [0, 2.5] })],
    ['a value that is not a number', JSON.stringify({ ...good, trucks: ['0', '4'] })],
  ])('6.15: start as they do the first time if there is only %s', (_, saved) => {
    expect(readFilters(saved)).toEqual(DEFAULT_FILTERS);
  });
});

describe('charts', () => {
  test('6.4: count the levels for each value of a filter, among those that match the others', () => {
    expect(histogram(buckets, only({ difficulty: [2, 10] }), 'cones')).toEqual([40, 2300, 1]);
    expect(histogram(buckets, only({ cars: [2, 11] }), 'difficulty')).toEqual([5, 0, 300, 40, 0, 0, 0, 2000, 0, 0]);
    expect(histogram(buckets, FILTER_LIMITS, 'trucks')).toEqual([5, 0, 40, 0, 300, 2000, 0, 1]);
  });

  test('6.4: still count the levels that their own filter leaves out', () => {
    expect(histogram(buckets, only({ cones: [0, 0] }), 'cones')).toEqual([45, 2300, 1]);
  });
});

describe('Random', () => {
  test('6.6: levels from all over the catalogue have the difficulty and the parts that they were picked for, and need as many moves', async () => {
    const library = new Library(path => readPublic(`${CATALOGUE_PATH}/${path}`));
    const all = await library.buckets();
    for (let i = 0; i < 6; i++) {
      const { bucket, offset } = pickLevel(all, FILTER_LIMITS, () => (i + 0.5) / 6)!;
      const { id, start, solution, difficulty } = await library.pick(bucket, offset);
      expect({ ...partsOf(start), difficulty, moves: solution.length, count: bucket.count }).toEqual(bucket);
      expect(library.rate(id)).toBe(difficulty);
    }
  });

  test('6.7: gives every level that matches the same chance, and no others', () => {
    const picks = Array.from({ length: 340 }, (_, i) => pickLevel(buckets, only({ trucks: [2, 4] }), () => (i + 0.5) / 340)!);
    const places = picks.map(({ bucket, offset }) => `${buckets.indexOf(bucket)}, ${offset}`);
    const matching = [1, 2].flatMap(i => Array.from({ length: buckets[i].count }, (_, offset) => `${i}, ${offset}`));
    expect(places.sort()).toEqual(matching.sort());
  });
});
