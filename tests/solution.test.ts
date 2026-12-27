import { expect, test } from 'vitest';
import { formatBoard, GOAL, parseBoard } from '../src/engine/board.ts';
import { solve } from '../src/engine/solver.ts';
import { Playback } from '../src/game/playback.ts';

const start = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
const playback = () => new Playback(start, solve(start)!);

test('5.1: the solution goes from the start of the level to the exit', () => {
  const solution = playback();
  expect(formatBoard(solution.board)).toBe(formatBoard(start));
  solution.seek(solution.length);
  expect(solution.board.positions[0]).toBe(GOAL);
});

test('5.3: the solution can go to any point, in either direction', () => {
  const solution = playback();
  const boards = [0, 1, 2].map(step => {
    solution.seek(step);
    return formatBoard(solution.board);
  });
  expect(new Set(boards).size).toBe(3);
  for (const step of [1, 0, 2]) {
    solution.seek(step);
    expect(formatBoard(solution.board)).toBe(boards[step]);
  }
});
