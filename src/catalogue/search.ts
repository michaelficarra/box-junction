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

export type Filter = 'difficulty' | 'moves' | 'trucks' | 'cars' | 'cones';

/** The lowest and highest value allowed for each filter, both included. */
export type Filters = Readonly<Record<Filter, readonly [low: number, high: number]>>;

/** The full range of each filter across the whole catalogue. */
export const FILTER_LIMITS: Filters = { difficulty: [1, HARDEST], moves: [1, 60], trucks: [0, 7], cars: [0, 15], cones: [0, 2] };
/** The ranges that a search starts with, the first time. */
export const DEFAULT_FILTERS: Filters = { ...FILTER_LIMITS, difficulty: [4, 8], trucks: [0, 4], cars: [0, 11] };

const FILTERS = Object.keys(FILTER_LIMITS) as Filter[];
const matches = (bucket: Bucket, filters: Filters, except?: Filter) =>
  FILTERS.every(name => name === except || (bucket[name] >= filters[name][0] && bucket[name] <= filters[name][1]));

/** Reads filters that were saved as JSON. Anything that does not make sense counts as if nothing had been saved. */
export function readFilters(saved: string | null): Filters {
  const usable = (range: unknown, [min, max]: readonly [number, number]) => (
    Array.isArray(range) && range.length === 2 && range.every(Number.isInteger) && min <= range[0] && range[0] <= range[1] && range[1] <= max
  );
  try {
    // Filters that were saved before there was one for the difficulty go on matching the same levels.
    const { difficulty = FILTER_LIMITS.difficulty, moves, trucks, cars, cones } = JSON.parse(saved ?? '') as Partial<Filters>;
    const filters = { difficulty, moves, trucks, cars, cones } as Filters;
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

/** Picks 1 of the matching levels, all with the same chance, as a group and a place within it. `random` returns a number from 0 up to 1. */
export function pickLevel(buckets: readonly Bucket[], filters: Filters, random: () => number): { bucket: Bucket; offset: number } | null {
  let offset = Math.floor(random() * countMatches(buckets, filters));
  for (const bucket of buckets) {
    if (!matches(bucket, filters)) continue;
    if (offset < bucket.count) return { bucket, offset };
    offset -= bucket.count;
  }
  return null;
}
