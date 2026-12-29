import { HARDEST } from '../engine/difficulty.ts';

/** A group of levels with the same difficulty, and the same number of moves and of each part. */
export interface Bucket {
  cones: number;
  moves: number;
  difficulty: number;
  trucks: number;
  /** Cars other than the cabrio. */
  cars: number;
  /** How many levels the group has. */
  count: number;
}

export type Filter = 'difficulty' | 'trucks' | 'cars' | 'cones';

/** The lowest and highest value allowed for each filter, both included. */
export type Filters = Readonly<Record<Filter, readonly [low: number, high: number]>>;

/** The full range of each filter across the whole catalogue. */
export const FILTER_LIMITS: Filters = { difficulty: [1, HARDEST], trucks: [0, 7], cars: [0, 15], cones: [0, 2] };
/** The ranges that a search starts with, the first time. */
export const DEFAULT_FILTERS: Filters = { ...FILTER_LIMITS, difficulty: [4, 8], trucks: [0, 4], cars: [0, 11] };

const FILTERS = Object.keys(FILTER_LIMITS) as Filter[];
/** Whether a level is within the filters, given what it has of each thing that they limit. 1 of the filters can be left out. */
export const matches = (level: Readonly<Record<Filter, number>>, filters: Filters, except?: Filter) =>
  FILTERS.every(name => name === except || (level[name] >= filters[name][0] && level[name] <= filters[name][1]));

/** Reads filters that were saved as JSON. Anything that does not make sense counts as if nothing had been saved. */
export function readFilters(saved: string | null): Filters {
  const usable = (range: unknown, [min, max]: readonly [number, number]) => (
    Array.isArray(range) && range.length === 2 && range.every(Number.isInteger) && min <= range[0] && range[0] <= range[1] && range[1] <= max
  );
  try {
    // Filters that were saved before there was one for the difficulty go on matching the same levels.
    const { difficulty = FILTER_LIMITS.difficulty, trucks, cars, cones } = JSON.parse(saved ?? '') as Partial<Filters>;
    const filters = { difficulty, trucks, cars, cones } as Filters;
    return FILTERS.every(name => usable(filters[name], FILTER_LIMITS[name])) ? filters : DEFAULT_FILTERS;
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function countMatches(buckets: readonly Bucket[], filters: Filters): number {
  return buckets.reduce((sum, bucket) => sum + (matches(bucket, filters) ? bucket.count : 0), 0);
}

/** Counts the levels for each value of 1 filter, within the ranges of the other filters but not of its own. */
export function histogram(buckets: readonly Bucket[], filters: Filters, name: Filter): number[] {
  const [low, high] = FILTER_LIMITS[name];
  const bars = Array<number>(high - low + 1).fill(0);
  for (const bucket of buckets) if (matches(bucket, filters, name)) bars[bucket[name] - low] += bucket.count;
  return bars;
}

/** Where a level is in the catalogue: a group, and how far into it the level is. */
export interface Place {
  bucket: Bucket;
  offset: number;
}

/**
 * Goes through the matching levels in a random order, until there are none left. Each one is equally likely to be next.
 * `random` returns a number from 0 up to 1.
 */
export function* shuffleLevels(buckets: readonly Bucket[], filters: Filters, random: () => number): Generator<Place, undefined> {
  const matching = buckets.filter(bucket => matches(bucket, filters));
  // This shuffles the numbers of all the levels, but only notes the ones that have moved, because few levels are ever asked for.
  const moved = new Map<number, number>();
  for (let left = countMatches(matching, filters); left > 0; left--) {
    const at = Math.floor(random() * left);
    let offset = moved.get(at) ?? at;
    moved.set(at, moved.get(left - 1) ?? left - 1);
    const bucket = matching.find(({ count }) => {
      if (offset < count) return true;
      offset -= count;
      return false;
    })!;
    yield { bucket, offset };
  }
}

/** Picks 1 of the matching levels, all with the same chance, or returns `null` if there are none. */
export function pickLevel(buckets: readonly Bucket[], filters: Filters, random: () => number): Place | null {
  return shuffleLevels(buckets, filters, random).next().value ?? null;
}
