import { CatalogueError } from '../catalogue/format.ts';
import type { Bucket } from '../catalogue/search.ts';
import type { Board } from '../engine/board.ts';
import { Library } from './library.ts';

/** Something to ask the worker for. */
export type Request =
  | { ask: 'buckets' }
  | { ask: 'pick'; bucket: Bucket; offset: number }
  | { ask: 'open'; id: string }
  | { ask: 'rate'; id: string }
  | { ask: 'judge'; board: Board }
  | { ask: 'suggest'; board: Board };

/** A request as it is sent, with a number that its reply repeats, and with the address of the catalogue. */
export interface Call {
  number: number;
  request: Request;
  catalogue: string;
}

export interface Reply {
  number: number;
  /** The result, unless the request failed. */
  result?: unknown;
  failed: boolean;
}

let library: Library | undefined;

function openLibrary(catalogue: string): Library {
  return new Library(async path => {
    const response = await fetch(new URL(path, catalogue));
    if (!response.ok) throw new CatalogueError(`${path} could not be fetched: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  });
}

function answer(library: Library, request: Request): unknown {
  switch (request.ask) {
    case 'buckets': return library.buckets();
    case 'pick': return library.pick(request.bucket, request.offset);
    case 'open': return library.open(request.id);
    case 'rate': return library.rate(request.id);
    case 'judge': return library.judge(request.board);
    case 'suggest': return library.suggest(request.board);
  }
}

async function reply({ number, request, catalogue }: Call): Promise<void> {
  library ??= openLibrary(catalogue);
  try {
    postMessage({ number, result: await answer(library, request), failed: false } satisfies Reply);
  } catch (error) {
    console.error('The level library failed.', error);
    postMessage({ number, failed: true } satisfies Reply);
  }
}

addEventListener('message', ({ data }: MessageEvent<Call>) => void reply(data));
