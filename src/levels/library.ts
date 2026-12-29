import { Catalogue, type ReadFile } from '../catalogue/catalogue.ts';
import type { Bucket } from '../catalogue/search.ts';
import type { Board } from '../engine/board.ts';
import { difficulty } from '../engine/difficulty.ts';
import { boardId, readBoardId } from '../engine/id.ts';
import { Explorer, type Move } from '../engine/solver.ts';

/** A level that is ready to play. */
export interface Level {
  id: string;
  start: Board;
  /** A solution with the fewest possible moves. */
  solution: Move[];
  /** How difficult the level is, or `null` if that is still to be worked out. That can take much longer than everything else. */
  difficulty: number | null;
}

/** Why a link does not lead to a level: it is not the ID of an unsolved board, or its board has no solution. */
export type LinkProblem = 'unknown' | 'unsolvable';

/** Finds levels, either in the catalogue or from the ID in a link. Finding 1 can take a while, so it runs in a worker. */
export class Library {
  readonly #read: ReadFile;
  readonly #explorer = new Explorer();
  #catalogue: Promise<Catalogue> | null = null;

  constructor(read: ReadFile) {
    this.#read = read;
  }

  async buckets(): Promise<readonly Bucket[]> {
    return (await this.#open()).buckets;
  }

  /** Returns 1 level of a bucket. */
  async pick(bucket: Bucket, offset: number): Promise<Level> {
    const catalogue = await this.#open();
    const { cones, moves, difficulty, trucks, cars } = bucket;
    // A bucket that came from another thread is a copy, so this finds the original.
    const own = catalogue.buckets.find(b => b.cones === cones && b.moves === moves && b.difficulty === difficulty && b.trucks === trucks && b.cars === cars)!;
    const { start } = this.#explorer.explore(await catalogue.lowestBoard(own, offset));
    return { id: boardId(start!), start: start!, solution: this.#explorer.solve(start!)!, difficulty };
  }

  /** Returns the level that an ID stands for. This needs nothing from the catalogue. */
  open(id: string): Level | LinkProblem {
    const start = readBoardId(id);
    if (!start) return 'unknown';
    const solution = this.#explorer.solve(start);
    if (!solution) return 'unsolvable';
    return solution.length ? { id, start, solution, difficulty: null } : 'unknown';
  }

  /** Works out how difficult a level is from its ID, which has to be one that `open` returns a level for. */
  rate(id: string): number {
    return difficulty(this.#explorer.explore(readBoardId(id)!).network);
  }

  /** Opens the catalogue, or tries again if that failed before. */
  #open(): Promise<Catalogue> {
    this.#catalogue ??= Catalogue.open(this.#read).catch((error: unknown) => {
      this.#catalogue = null;
      throw error;
    });
    return this.#catalogue;
  }
}
