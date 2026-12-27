import type { Catalogue } from '../../src/catalogue/catalogue.ts';
import type { Bucket } from '../../src/catalogue/search.ts';
import { formatBoard, type Board } from '../../src/engine/board.ts';
import { Explorer } from '../../src/engine/solver.ts';
import { parseRow } from './source.ts';

/** Some of the levels in a bucket, from `from` up to but not including `to`. */
export interface Span {
  bucket: Bucket;
  from: number;
  to: number;
}

/** Writes a level so that equal ones have equal text. `formatBoard` always letters the vehicles in the same way. */
const levelText = (moves: number | null, start: Board | null) => `${moves} ${start && formatBoard(start)}`;

/** Returns the text of the level in a row of the source database. */
export function rowLevel(row: string): string {
  const { moves, board } = parseRow(row);
  return levelText(moves, board);
}

let explorer: Explorer | undefined;

/** Works out the start and the number of moves of packed levels, from nothing but their packed form. */
export async function unpackLevels(catalogue: Catalogue, { bucket, from, to }: Span): Promise<string[]> {
  explorer ??= new Explorer();
  const levels: string[] = [];
  for (let offset = from; offset < to; offset++) {
    const { moves, start } = explorer.explore(await catalogue.lowestBoard(bucket, offset));
    levels.push(levelText(moves, start));
  }
  return levels;
}
