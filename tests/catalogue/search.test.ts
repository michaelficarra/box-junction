import { describe, expect, test } from 'vitest';
import { countMatches, DEFAULT_FILTERS, FILTER_LIMITS, histogram, pickLevel, type Bucket, type Filters } from '../../src/catalogue/search.ts';

const buckets: Bucket[] = [
  { cones: 0, moves: 1, trucks: 0, cars: 3, count: 5 },
  { cones: 0, moves: 9, trucks: 2, cars: 7, count: 40 },
  { cones: 1, moves: 9, trucks: 4, cars: 11, count: 300 },
  { cones: 1, moves: 30, trucks: 5, cars: 2, count: 2000 },
  { cones: 2, moves: 60, trucks: 7, cars: 0, count: 1 },
];
const only = (change: Partial<Filters>): Filters => ({ ...FILTER_LIMITS, ...change });

/** Counts matches in the plainest way possible, 1 level at a time. */
const bruteForce = (filters: Filters) => buckets.flatMap(bucket => Array<Bucket>(bucket.count).fill(bucket))
  .filter(level => (['cones', 'moves', 'trucks', 'cars'] as const).every(name => level[name] >= filters[name][0] && level[name] <= filters[name][1])).length;

describe('counting', () => {
  test.each<[string, Filters]>([
    ['no limits', FILTER_LIMITS],
    ['the default limits', DEFAULT_FILTERS],
    ['both ends of a range are included', only({ moves: [9, 30] })],
    ['a range of 1 value', only({ cones: [1, 1] })],
    ['several limits at once', only({ moves: [5, 60], trucks: [2, 5], cars: [2, 11] })],
    ['nothing matches', only({ trucks: [7, 7], cars: [5, 15] })],
  ])('%s', (_, filters) => {
    expect(countMatches(buckets, filters)).toBe(bruteForce(filters));
  });

  test('the default limits match what they are described as: up to 4 trucks and 11 cars', () => {
    expect(DEFAULT_FILTERS).toEqual({ ...FILTER_LIMITS, trucks: [0, 4], cars: [0, 11] });
  });
});

describe('histograms', () => {
  test('count the levels for each value of 1 part, within the limits on the others', () => {
    expect(histogram(buckets, only({ moves: [9, 60] }), 'cones')).toEqual([40, 2300, 1]);
  });

  test('ignore the limits on their own part, to show what widening them would add', () => {
    expect(histogram(buckets, only({ cones: [0, 0] }), 'cones')).toEqual([45, 2300, 1]);
  });

  test('begin at the lowest possible value', () => {
    const bars = histogram(buckets, FILTER_LIMITS, 'moves');
    expect(bars).toHaveLength(60);
    expect([bars[0], bars[8], bars[59]]).toEqual([5, 340, 1]);
  });
});

describe('random picks', () => {
  test('reach the first and the last matching level, and nothing outside the limits', () => {
    const filters = only({ moves: [9, 30] });
    expect(pickLevel(buckets, filters, () => 0)).toEqual({ bucket: buckets[1], offset: 0 });
    expect(pickLevel(buckets, filters, () => 1 - Number.EPSILON)).toEqual({ bucket: buckets[3], offset: 1999 });
  });

  test('give every matching level the same chance', () => {
    const filters = only({ trucks: [2, 4] });
    const seen = new Set<string>();
    for (let i = 0; i < 340; i++) {
      const { bucket, offset } = pickLevel(buckets, filters, () => (i + 0.5) / 340)!;
      seen.add(`${bucket.cones} ${offset}`);
    }
    expect(seen.size).toBe(340);
  });

  test('return nothing when no level matches', () => {
    expect(pickLevel(buckets, only({ cars: [15, 15] }), Math.random)).toBeNull();
  });
});
