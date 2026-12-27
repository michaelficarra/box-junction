import { describe, expect, test } from 'vitest';
import { parseBoard } from '../../src/engine/board.ts';
import { describeChoice, describeMove, describeWin, movesText } from '../../src/game/words.ts';

//   o o o o o o
//   o o o B o o
//   A A o B o o
//   o o o o o o
//   o o o o o o
//   C C o o o o
const { vehicles } = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
const [cabrio, car, other] = vehicles;

describe('numbers of moves', () => {
  test.each([[0, '0 moves'], [1, '1 move'], [2, '2 moves']])('%i is "%s"', (count, text) => {
    expect(movesText(count)).toBe(text);
  });
});

describe('a win is described by how close it came to the fewest possible moves', () => {
  test.each([
    [8, 8, 'A perfect run!', 'You did it in 8 moves, the fewest possible.'],
    [9, 8, 'You made it out!', 'You did it in 9 moves. The fewest possible is 8.'],
    [1, 1, 'A perfect run!', 'You did it in 1 move, the fewest possible.'],
  ])('%i moves out of %i', (moves, fewest, title, detail) => {
    expect(describeWin(moves, fewest)).toEqual({ perfect: moves === fewest, title, detail });
  });
});

describe('a move is described by its direction and distance', () => {
  test.each([
    [car, 1, 4, 'Lagoon saloon moved down 3.'],
    [car, 4, 0, 'Lagoon saloon moved up 4.'],
    [other, 0, 1, 'Lagoon saloon moved right 1.'],
    [other, 4, 2, 'Lagoon saloon moved left 2.'],
  ])('%#', (vehicle, from, to, text) => {
    expect(describeMove('Lagoon saloon', vehicle, from, to)).toBe(text);
  });
});

describe('a chosen vehicle is described by its place and where it can go', () => {
  test.each([
    [cabrio, 0, [0, 1], 'Gold cabrio, row 3, columns 1 to 2. It can move right 1.'],
    [car, 1, [0, 4], 'Gold cabrio, column 4, rows 2 to 3. It can move up 1 or down 3.'],
    [other, 0, [0, 0], 'Gold cabrio, row 6, columns 1 to 2. It cannot move.'],
  ] as const)('%#', (vehicle, position, range, text) => {
    expect(describeChoice('Gold cabrio', vehicle, position, range)).toBe(text);
  });
});
