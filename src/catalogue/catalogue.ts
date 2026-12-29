import type { Board } from '../engine/board.ts';
import { Numbering } from '../engine/numbering.ts';
import { CatalogueError, decodeGroup, decodeIndex, groupPath, INDEX_PATH, unseal } from './format.ts';
import type { Bucket } from './search.ts';

/** Fetches a catalogue file, given its path within the catalogue. */
export type ReadFile = (path: string) => Promise<Uint8Array<ArrayBuffer>>;

/** How many groups to keep. None takes long to load again, but together they could fill a phone's memory. */
const KEPT = 6;

/** Every level that the game knows, loaded a group at a time. */
export class Catalogue {
  readonly buckets: readonly Bucket[];
  readonly #group: (path: string) => Promise<Float64Array[]>;

  private constructor(buckets: readonly Bucket[], read: ReadFile) {
    this.buckets = buckets;
    this.#group = keepRecent(async path => {
      const counts = this.#inGroup(path).map(bucket => bucket.count);
      return decodeGroup(await unseal(await read(path)), counts);
    });
  }

  static async open(read: ReadFile): Promise<Catalogue> {
    return new Catalogue(decodeIndex(await unseal(await read(INDEX_PATH))), read);
  }

  /** Returns the lowest arrangement of a level, given its bucket and its place there. Exploring that finds the level's start. */
  async lowestBoard(bucket: Bucket, offset: number): Promise<Board> {
    const path = groupPath(bucket.cones, bucket.moves);
    const numbers = (await this.#group(path))[this.#inGroup(path).indexOf(bucket)];
    const numbering = new Numbering(bucket);
    const number = numbers[offset];
    if (!(number < numbering.total)) throw new CatalogueError('The catalogue has no such level');
    return numbering.board(number);
  }

  /** Returns the buckets that share a file, in the order that they are stored there. */
  #inGroup(path: string): Bucket[] {
    return this.buckets.filter(bucket => groupPath(bucket.cones, bucket.moves) === path);
  }
}

/** Wraps a slow function so that it keeps its most recently used results. A promise that fails is not kept. */
function keepRecent<Result>(make: (key: string) => Promise<Result>): (key: string) => Promise<Result> {
  const kept = new Map<string, Promise<Result>>();
  return key => {
    const result = kept.get(key) ?? make(key);
    // A map lists its keys in the order they were added, so adding this one again makes it the most recent.
    kept.delete(key);
    kept.set(key, result);
    if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
    result.catch(() => { if (kept.get(key) === result) kept.delete(key); });
    return result;
  };
}
