import { describe, expect, test } from 'vitest';
import { formatBoard, GOAL, parseBoard, slideRange } from '../src/engine/board.ts';
import { Play } from '../src/game/play.ts';
import { fixtures } from './fixtures.ts';

for (const { description, board: text, expected } of fixtures('slides')) {
  test(description, () => {
    const board = parseBoard(text);
    const ranges = board.vehicles.map((_, i) => `${String.fromCharCode(65 + i)} ${slideRange(board, i).join('-')}`);
    expect(ranges).toEqual(expected);
  });
}

// The car has to leave the lane before the cabrio can drive out.
//   o o o o o o
//   o o o B o o
//   A A o B o o
//   o o o o o o
//   o o o o o o
//   C C o o o o
const start = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
const [cabrio, car, other] = [0, 1, 2];

describe('letting go of a vehicle', () => {
  test('2.8: between 2 cells takes it to the nearer one', () => {
    const play = new Play(start);
    expect(play.landing(car, 2.4)).toBe(2);
    expect(play.landing(car, 2.6)).toBe(3);
  });

  test('2.8: beyond whatever is in its way takes it to the last place that it can reach', () => {
    const play = new Play(start);
    expect(play.landing(cabrio, 5.7)).toBe(1);
    expect(play.landing(car, -0.6)).toBe(0);
    play.slide(car, 4);
    expect(play.landing(cabrio, 5.7)).toBe(GOAL);
  });
});

describe('counting moves', () => {
  test('3.1: a slide counts as 1 move, however far it goes', () => {
    for (const to of [2, 4]) {
      const play = new Play(start);
      play.slide(car, to);
      expect(play.moves).toBe(1);
    }
  });

  test('3.2: sliding the same vehicle again is part of the same move, until another one moves', () => {
    const play = new Play(start);
    play.slide(car, 2);
    play.slide(car, 4);
    expect(play.moves).toBe(1);
    play.slide(other, 1);
    play.slide(car, 3);
    expect(play.moves).toBe(3);
  });

  test('3.3: sliding a vehicle back to where its move began takes the move away', () => {
    const play = new Play(start);
    play.slide(other, 1);
    play.slide(car, 4);
    play.slide(car, 1);
    expect(play.moves).toBe(1);
  });
});

test('3.5: Undo takes back 1 whole move at a time', () => {
  const play = new Play(start);
  play.slide(car, 2);
  play.slide(car, 4);
  play.slide(other, 1);
  play.undo();
  expect(play.board.positions).toEqual([0, 4, 0]);
  expect(play.moves).toBe(1);
  play.undo();
  expect(formatBoard(play.board)).toBe(formatBoard(start));
  expect(play.moves).toBe(0);
});

test('3.6: Reset takes back every move', () => {
  const play = new Play(start);
  play.slide(car, 4);
  play.slide(cabrio, 1);
  play.reset();
  expect(formatBoard(play.board)).toBe(formatBoard(start));
  expect(play.moves).toBe(0);
});
