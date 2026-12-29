import { encodeGroup, encodeIndex, groupPath, INDEX_PATH, seal } from '../../src/catalogue/format.ts';
import type { Bucket } from '../../src/catalogue/search.ts';
import { Numbering, partsOf } from '../../src/engine/numbering.ts';
import { splitRecord } from './reduce.ts';

/** A bucket along with its levels' numbers, which are among the pushed-in boards that have the bucket's parts. */
interface FullBucket extends Bucket {
  numbers: number[];
}

/** Builds every file of the catalogue from the records of its levels, and returns them by path. */
export async function buildCatalogue(records: Float64Array): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const buckets = fillBuckets(records);
  const files = new Map([[INDEX_PATH, await seal(encodeIndex(buckets))]]);
  for (const [path, group] of Map.groupBy(buckets, ({ cones, moves }) => groupPath(cones, moves))) {
    files.set(path, await seal(encodeGroup(group.map(bucket => bucket.numbers))));
  }
  return files;
}

/** Sorts levels into buckets, in the order that the catalogue stores them. */
function fillBuckets(records: Float64Array): FullBucket[] {
  // Each combination of parts has a numbering of its own. Taking 1 combination at a time means that only 1 of those,
  // which are large, is in memory at once.
  const everything = new Numbering();
  const byParts = Map.groupBy(records.keys(), i => {
    const { cones, trucks, cars } = partsOf(everything.board(splitRecord(records[i]).number));
    return `${cones} ${trucks} ${cars}`;
  });
  const buckets: FullBucket[] = [];
  for (const [key, members] of byParts) {
    const [cones, trucks, cars] = key.split(' ').map(Number);
    const numbering = new Numbering({ cones, trucks, cars });
    const byMoves = Map.groupBy(members, i => {
      const { moves, difficulty } = splitRecord(records[i]);
      return `${moves} ${difficulty}`;
    });
    for (const [key, sharing] of byMoves) {
      const [moves, difficulty] = key.split(' ').map(Number);
      const numbers = sharing.map(i => numbering.number(everything.board(splitRecord(records[i]).number))).sort((a, b) => a - b);
      if (numbers.some((number, i) => number === numbers[i - 1])) throw new Error('The source repeats a level');
      buckets.push({ cones, moves, difficulty, trucks, cars, count: numbers.length, numbers });
    }
  }
  return buckets.sort((a, b) => a.cones - b.cones || a.moves - b.moves || a.difficulty - b.difficulty || a.trucks - b.trucks || a.cars - b.cars);
}
