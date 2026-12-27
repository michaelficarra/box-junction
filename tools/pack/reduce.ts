import { formatBoard, type Board } from '../../src/engine/board.ts';
import { Numbering } from '../../src/engine/numbering.ts';
import { Explorer } from '../../src/engine/solver.ts';
import { parseRow } from './source.ts';

/** Move counts fit below this, so a record is `number * MOVE_LIMIT + moves`. That stays well within a double's 53 exact bits. */
const MOVE_LIMIT = 64;

/** Splits a record into the number of its cluster's lowest arrangement, among all legal boards, and its number of moves. */
export const splitRecord = (record: number) => ({ number: Math.floor(record / MOVE_LIMIT), moves: record % MOVE_LIMIT });

let explorer: Explorer | undefined;
let numbering: Numbering | undefined;

/**
 * Reduces rows of the source database to records, by exploring each level's cluster. It also works each row out again
 * from scratch, and throws if anything differs, because the game relies on finding exactly the same start boards.
 */
export function reduceRows(rows: readonly string[]): Float64Array {
  explorer ??= new Explorer();
  numbering ??= new Numbering();
  return Float64Array.from(rows, row => {
    const { moves, board, size } = parseRow(row);
    const cluster = explorer!.explore(board);
    if (cluster.size !== size || cluster.moves !== moves || !sameBoard(cluster.start, board)) throw new Error(`The solver does not match the row "${row}"`);
    return numbering!.number(cluster.lowest) * MOVE_LIMIT + moves;
  });
}

const sameBoard = (a: Board | null, b: Board) => a !== null && formatBoard(a) === formatBoard(b);
