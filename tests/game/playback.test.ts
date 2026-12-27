import { describe, expect, test } from 'vitest';
import { formatBoard, GOAL, parseBoard } from '../../src/engine/board.ts';
import { solve } from '../../src/engine/solver.ts';
import { Playback } from '../../src/game/playback.ts';

const start = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
const playback = () => new Playback(start, solve(start)!);

describe('solution playback', () => {
  test('begins at the start of the level, whatever the player has done', () => {
    const { step, length, board } = playback();
    expect([step, length]).toEqual([0, 2]);
    expect(formatBoard(board)).toBe(formatBoard(start));
  });

  test('ends with the cabrio at the exit', () => {
    const player = playback();
    player.seek(player.length);
    expect(player.board.positions[0]).toBe(GOAL);
    expect(player.finished).toBe(true);
  });

  test('can go to any step, in either direction', () => {
    const player = playback();
    player.seek(2);
    player.seek(1);
    expect(player.step).toBe(1);
    expect(player.board.positions[0]).toBe(0);
    expect(player.finished).toBe(false);
  });

  test('stays within the solution', () => {
    const player = playback();
    player.seek(-1);
    expect(player.step).toBe(0);
    player.seek(99);
    expect(player.step).toBe(2);
  });
});
