import { formatBoard, type Board } from '../../src/engine/board.ts';
import { difficulty } from '../../src/engine/difficulty.ts';
import { Numbering } from '../../src/engine/numbering.ts';
import { Explorer } from '../../src/engine/solver.ts';
import { parseRow } from './source.ts';

/**
 * A record holds what the catalogue needs to know about a level in 1 number: that of its cluster's lowest arrangement,
 * among all legal boards, and then its number of moves and its difficulty. That stays within a double's 53 exact bits.
 *
 * ```text
 * Bit offsets, least significant bit first.
 *
 * 0            4       10                              51
 * ┌────────────┬───────┬───────────────────────────────┐
 * │ difficulty │ moves │ number                        │
 * └────────────┴───────┴───────────────────────────────┘
 * ```
 */
const DIFFICULTY_LIMIT = 16;
const MOVE_LIMIT = 64;

export const splitRecord = (record: number) => ({
  number: Math.floor(record / (MOVE_LIMIT * DIFFICULTY_LIMIT)), moves: Math.floor(record / DIFFICULTY_LIMIT) % MOVE_LIMIT, difficulty: record % DIFFICULTY_LIMIT,
});

let explorer: Explorer | undefined;
let numbering: Numbering | undefined;

/**
 * Reduces rows of the source database to records, by exploring each level's cluster and rating it. It also works each row out again
 * from scratch, and throws if anything differs, because the game relies on finding exactly the same start boards.
 */
export function reduceRows(rows: readonly string[]): Float64Array {
  explorer ??= new Explorer();
  numbering ??= new Numbering();
  return Float64Array.from(rows, row => {
    const { moves, board, size } = parseRow(row);
    const cluster = explorer!.explore(board);
    if (cluster.size !== size || cluster.moves !== moves || !sameBoard(cluster.start, board)) throw new Error(`The solver does not match the row "${row}"`);
    return (numbering!.number(cluster.lowest) * MOVE_LIMIT + moves) * DIFFICULTY_LIMIT + difficulty(cluster.network);
  });
}

const sameBoard = (a: Board | null, b: Board) => a !== null && formatBoard(a) === formatBoard(b);
