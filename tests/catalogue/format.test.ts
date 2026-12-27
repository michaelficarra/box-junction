import { describe, expect, test } from 'vitest';
import { CatalogueError, decodeGroup, decodeIndex, encodeGroup, encodeIndex, seal, unseal } from '../../src/catalogue/format.ts';
import type { Bucket } from '../../src/catalogue/search.ts';

/** Returns `count` increasing numbers below `total`, the same ones every time. */
function spread(count: number, total: number): number[] {
  let seed = 1;
  const numbers = new Set<number>();
  while (numbers.size < count) {
    seed = seed * 48271 % 2147483647;
    numbers.add(Math.floor(seed / 2147483647 * total));
  }
  return [...numbers].sort((a, b) => a - b);
}

describe('groups', () => {
  test.each<[string, number[][]]>([
    ['no buckets', []],
    ['a bucket with 1 level', [[7]]],
    ['the first number', [[0]]],
    ['neighbouring numbers', [[0, 1, 2, 3]]],
    ['the largest number that a class of boards can need', [[2 ** 31, 2 ** 32 - 1]]],
    ['buckets of very different densities', [[5], [0, 1, 2, 4], [3, 1_000_000_000]]],
    ['a large bucket', [spread(50_000, 1_500_000_000)]],
  ])('%s', (_, buckets) => {
    const decoded = decodeGroup(encodeGroup(buckets), buckets.map(bucket => bucket.length));
    expect(decoded.map(bucket => [...bucket])).toEqual(buckets);
  });

  test('take about as much space as the numbers need', () => {
    // Choosing 50,000 of 1.5 billion numbers carries 16.3 bits of information for each one.
    expect(encodeGroup([spread(50_000, 1_500_000_000)]).length * 8 / 50_000).toBeLessThan(16.5);
  });

  test.each([['repeated', [4, 4]], ['out of order', [4, 3]]])('%s numbers are refused', (_, numbers) => {
    expect(() => encodeGroup([numbers])).toThrow(RangeError);
  });

  test('a group that ends too early is refused', () => {
    const bytes = encodeGroup([spread(100, 1_000_000)]);
    expect(() => decodeGroup(bytes.slice(0, -4), [100])).toThrow(CatalogueError);
  });

  test('a group that holds more than the index says is refused', () => {
    const bytes = encodeGroup([spread(100, 1_000_000)]);
    expect(() => decodeGroup(bytes, [90])).toThrow(CatalogueError);
  });
});

describe('the index', () => {
  const buckets: Bucket[] = [
    { cones: 0, moves: 1, trucks: 0, cars: 0, count: 1 },
    { cones: 0, moves: 60, trucks: 7, cars: 15, count: 130_696 },
    { cones: 1, moves: 7, trucks: 2, cars: 9, count: 127 },
    { cones: 1, moves: 7, trucks: 2, cars: 10, count: 128 },
    { cones: 2, moves: 60, trucks: 7, cars: 15, count: 300 },
  ];

  test('comes back in the order that groups are stored in', () => {
    expect(decodeIndex(encodeIndex(buckets.toReversed()))).toEqual(buckets);
  });

  test('can be empty', () => {
    expect(decodeIndex(encodeIndex([]))).toEqual([]);
  });

  test('is refused when it ends too early or too late', () => {
    const bytes = encodeIndex(buckets);
    expect(() => decodeIndex(bytes.slice(0, -1))).toThrow(CatalogueError);
    expect(() => decodeIndex(new Uint8Array([...bytes, 0]))).toThrow(CatalogueError);
  });
});

describe('sealed files', () => {
  const contents = encodeGroup([spread(1000, 1_000_000)]);

  test('open to what was sealed', async () => {
    expect(await unseal(await seal(contents))).toEqual(contents);
    expect(await unseal(await seal(new Uint8Array()))).toEqual(new Uint8Array());
  });

  test('are refused when they have been cut short', async () => {
    const file = await seal(contents);
    for (const length of [0, 3, 100, file.length - 1]) await expect(unseal(file.slice(0, length))).rejects.toThrow(CatalogueError);
  });

  test('are refused when any part has been changed', async () => {
    const file = await seal(contents);
    for (let i = 0; i < file.length; i += 97) {
      const changed = file.slice();
      changed[i] ^= 4;
      await expect(unseal(changed)).rejects.toThrow(CatalogueError);
    }
  });

  test('are refused when they are something else, such as an error page', async () => {
    await expect(unseal(new TextEncoder().encode('<!DOCTYPE html><title>Not found</title>'))).rejects.toThrow(CatalogueError);
  });
});
