import { CATALOGUE_PATH } from '../catalogue/format.ts';
import type { Bucket } from '../catalogue/search.ts';
import type { Level, LinkProblem } from './library.ts';
import type { Call, Reply, Request } from './worker.ts';

const NOT_STARTED = 'The level library could not start';

/** Asks libraries in workers about levels. A promise is rejected if the level or the list of levels cannot be loaded. */
export class LevelClient {
  readonly #finder = new Assistant();
  /** Works out a difficulty, if one is still wanted. */
  #rater: Assistant | null = null;
  /** Every difficulty that is known so far, by the level's ID. */
  readonly #difficulties = new Map<string, number>();

  buckets(): Promise<readonly Bucket[]> { return this.#finder.ask({ ask: 'buckets' }); }

  async pick(bucket: Bucket, offset: number): Promise<Level> {
    const level = await this.#finder.ask<Level>({ ask: 'pick', bucket, offset });
    this.#difficulties.set(level.id, bucket.difficulty);
    return level;
  }

  async open(id: string): Promise<Level | LinkProblem> {
    const level = await this.#finder.ask<Level | LinkProblem>({ ask: 'open', id });
    return typeof level === 'string' ? level : { ...level, difficulty: this.#difficulties.get(id) ?? null };
  }

  /**
   * Works out how difficult a level is. This gives up on any other level that it was still busy with, whose promise is then
   * never settled. A large level can take several seconds and 100 MB or more, so each one gets a worker that ends with it.
   */
  async rate(id: string): Promise<number> {
    this.#rater?.end();
    const rater = this.#rater = new Assistant();
    try {
      const difficulty = await rater.ask<number>({ ask: 'rate', id });
      this.#difficulties.set(id, difficulty);
      return difficulty;
    } finally {
      rater.end();
    }
  }
}

/** A worker with a library in it, along with the questions that it has yet to answer. */
class Assistant {
  readonly #worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  readonly #catalogue = new URL(`${import.meta.env.BASE_URL}${CATALOGUE_PATH}/`, document.baseURI).href;
  readonly #waiting = new Map<number, PromiseWithResolvers<unknown>>();
  #calls = 0;
  #broken = false;

  constructor() {
    this.#worker.addEventListener('message', ({ data: { number, result, failed } }: MessageEvent<Reply>) => {
      const waiting = this.#waiting.get(number)!;
      this.#waiting.delete(number);
      if (failed) waiting.reject(new Error('The level library could not answer')); else waiting.resolve(result);
    });
    // The worker reports its own problems in replies, so this only happens if it could not start at all.
    this.#worker.addEventListener('error', () => {
      this.#broken = true;
      for (const { reject } of this.#waiting.values()) reject(new Error(NOT_STARTED));
      this.#waiting.clear();
    });
  }

  ask<Result>(request: Request): Promise<Result> {
    if (this.#broken) return Promise.reject(new Error(NOT_STARTED));
    const waiting = Promise.withResolvers<unknown>();
    const number = this.#calls++;
    this.#waiting.set(number, waiting);
    this.#worker.postMessage({ number, request, catalogue: this.#catalogue } satisfies Call);
    return waiting.promise as Promise<Result>;
  }

  end(): void { this.#worker.terminate(); }
}
