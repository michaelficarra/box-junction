import { describe, expect, test } from 'vitest';
import { formatBoard, GOAL, parseBoard } from '../../src/engine/board.ts';
import { solve } from '../../src/engine/solver.ts';
import { Play, shownPositions } from '../../src/game/play.ts';

// The car has to leave the lane before the cabrio can drive out.
//   o o o o o o
//   o o o B o o
//   A A o B o o
//   o o o o o o
//   o o o o o o
//   C C o o o o
const start = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
const [cabrio, car, other] = [0, 1, 2];

describe('counting moves', () => {
  test('a slide of any distance is 1 move', () => {
    const play = new Play(start);
    play.slide(car, 4);
    expect(play.moves).toBe(1);
    expect(play.board.positions[car]).toBe(4);
  });

  test('sliding the same vehicle again extends the move', () => {
    const play = new Play(start);
    play.slide(car, 2);
    play.slide(car, 4);
    expect(play.moves).toBe(1);
  });

  test('sliding a vehicle back to where its move began cancels the move', () => {
    const play = new Play(start);
    play.slide(car, 4);
    play.slide(car, 1);
    expect(play.moves).toBe(0);
  });

  test('sliding a vehicle again after another one is a new move', () => {
    const play = new Play(start);
    play.slide(car, 4);
    play.slide(other, 1);
    play.slide(car, 3);
    expect(play.moves).toBe(3);
  });

  test('sliding a vehicle to where it already is changes nothing', () => {
    const play = new Play(start);
    play.slide(car, 1);
    expect(play.moves).toBe(0);
  });
});

describe('letting go of a vehicle', () => {
  test('between 2 cells takes it to the nearer one', () => {
    const play = new Play(start);
    expect(play.landing(car, 2.4)).toBe(2);
    expect(play.landing(car, 2.6)).toBe(3);
  });

  test('past the end of its range takes it to the last place that it can reach', () => {
    const play = new Play(start);
    expect(play.landing(cabrio, 5.7)).toBe(1);
    expect(play.landing(car, -0.6)).toBe(0);
    play.slide(car, 4);
    expect(play.landing(cabrio, 5.7)).toBe(GOAL);
  });
});

describe('limits', () => {
  test('a vehicle cannot slide past an obstacle', () => {
    const play = new Play(start);
    expect(play.range(cabrio)).toEqual([0, 1]);
    expect(() => play.slide(cabrio, 2)).toThrow(RangeError);
    expect(play.moves).toBe(0);
  });
});

describe('undo and reset', () => {
  test('undo takes back 1 whole move at a time', () => {
    const play = new Play(start);
    play.slide(car, 2);
    play.slide(car, 4);
    play.slide(other, 1);
    play.undo();
    expect(play.board.positions).toEqual([0, 4, 0]);
    play.undo();
    expect(formatBoard(play.board)).toBe(formatBoard(start));
    expect(play.moves).toBe(0);
  });

  test('undo with nothing to take back does nothing', () => {
    const play = new Play(start);
    play.undo();
    expect(formatBoard(play.board)).toBe(formatBoard(start));
  });

  test('reset returns to the start', () => {
    const play = new Play(start);
    play.slide(car, 4);
    play.slide(cabrio, 1);
    play.reset();
    expect(formatBoard(play.board)).toBe(formatBoard(start));
    expect(play.moves).toBe(0);
  });
});

describe('solving', () => {
  const solved = () => {
    const play = new Play(start);
    for (const { vehicle, to } of solve(start)!) play.slide(vehicle, to);
    return play;
  };

  test('the level is solved once the cabrio reaches the exit', () => {
    expect(new Play(start).solved).toBe(false);
    expect(solved().solved).toBe(true);
    expect(solved().moves).toBe(2);
  });

  test('the other vehicles stay where they are once the level is solved', () => {
    const play = solved();
    expect(play.range(other)).toEqual([0, 0]);
    expect(play.range(cabrio)).toEqual([0, 4]);
  });

  test('undo and pulling the cabrio back both carry on with the level', () => {
    const undone = solved();
    undone.undo();
    expect(undone.solved).toBe(false);
    const pulled = solved();
    pulled.slide(cabrio, 1);
    expect(pulled.solved).toBe(false);
    expect(pulled.range(other)).toEqual([0, 4]);
  });
});

describe('driving out', () => {
  test('the cabrio is shown all the way through the exit once the level is solved, and in its own cells until then', () => {
    const play = new Play(start);
    expect(shownPositions(play.board)).toEqual([0, 1, 0]);
    for (const { vehicle, to } of solve(start)!) play.slide(vehicle, to);
    expect(shownPositions(play.board)).toEqual(play.board.positions.with(cabrio, 6));
    expect(play.moves).toBe(2);
  });
});
