import { CATALOGUE_PATH } from '../catalogue/format.ts';
import type { Bucket } from '../catalogue/search.ts';
import type { Level, LinkProblem } from './library.ts';
import type { Call, Reply, Request } from './worker.ts';

const NOT_STARTED = 'The level library could not start';

/** Asks a `Library` in a worker for levels. A promise is rejected if the level or the list of levels cannot be loaded. */
export class LevelClient {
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

  buckets(): Promise<readonly Bucket[]> { return this.#ask({ ask: 'buckets' }); }
  pick(bucket: Bucket, offset: number): Promise<Level> { return this.#ask({ ask: 'pick', bucket, offset }); }
  open(id: string): Promise<Level | LinkProblem> { return this.#ask({ ask: 'open', id }); }

  #ask<Result>(request: Request): Promise<Result> {
    if (this.#broken) return Promise.reject(new Error(NOT_STARTED));
    const waiting = Promise.withResolvers<unknown>();
    const number = this.#calls++;
    this.#waiting.set(number, waiting);
    this.#worker.postMessage({ number, request, catalogue: this.#catalogue } satisfies Call);
    return waiting.promise as Promise<Result>;
  }
}
