import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { formatBoard, GOAL, moveVehicle, parseBoard, type Board } from '../../src/engine/board.ts';
import { Explorer, solve, type Move } from '../../src/engine/solver.ts';
import { field, fixtures } from '../fixtures.ts';

/** Plays a solution on the board, which throws if any of its moves is against the rules. */
const replay = (board: Board, moves: readonly Move[]) => moves.reduce((current, { vehicle, to }) => moveVehicle(current, vehicle, to), board);

describe('solutions', () => {
  test.each(fixtures('solutions'))('$name: $description', fixture => {
    const board = parseBoard(fixture.board);
    const solution = solve(board);
    expect(solution === null ? 'none' : String(solution.length)).toBe(field(fixture, 'moves'));
    if (solution) expect(replay(board, solution).positions[0]).toBe(GOAL);
  });
});

describe('clusters', () => {
  test.each(fixtures('clusters'))('$name: $description', fixture => {
    const { size, moves, start, lowest } = new Explorer().explore(parseBoard(fixture.board));
    const actual = [`size: ${size}`, `moves: ${moves ?? 'none'}`, ...start ? [`start: ${formatBoard(start)}`] : [], `lowest: ${formatBoard(lowest)}`];
    expect(actual).toEqual(fixture.expected);
  });
});

describe('database rows', () => {
  const rows = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8').trim().split('\n').map(row => row.split(' '));
  // 1 explorer handles every row, because the packer reuses its buffers in the same way.
  const explorer = new Explorer();

  test.each(rows)('%s moves from %s', (moves, text, size) => {
    const board = parseBoard(text);
    const cluster = explorer.explore(board);
    expect(cluster.size).toBe(Number(size));
    expect(cluster.moves).toBe(Number(moves));
    expect(formatBoard(cluster.start!)).toBe(formatBoard(board));

    // The catalogue stores only the lowest arrangement, so the start has to be recoverable from it alone.
    const recovered = explorer.explore(cluster.lowest);
    expect(formatBoard(recovered.start!)).toBe(formatBoard(board));
    expect(formatBoard(recovered.lowest)).toBe(formatBoard(cluster.lowest));

    const solution = solve(board)!;
    expect(solution).toHaveLength(Number(moves));
    expect(replay(board, solution).positions[0]).toBe(GOAL);
  });
});
