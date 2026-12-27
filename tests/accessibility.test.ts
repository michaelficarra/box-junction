import { describe, expect, test } from 'vitest';
import { parseBoard } from '../src/engine/board.ts';
import { describeChoice, describeMove } from '../src/game/words.ts';
import { dress } from '../src/render/appearance.ts';

//   o o o o o o
//   o o o B o o
//   A A o B o o
//   o o o o o o
//   o o o o o o
//   C C o o o o
const { vehicles } = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
const [cabrio, car, other] = vehicles;

test('9.1: every vehicle has a name of its own, even in the most crowded levels', () => {
  const crowded = parseBoard('BBCCDDEEFFGGAAooooHHIIJJKKLLMMNNOOPP');
  // The second number stands for the level, because each one can name its vehicles differently.
  for (let level = 0; level < 12; level++) {
    const names = dress(crowded, level).map(({ name }) => name);
    expect(names).toHaveLength(16);
    expect(new Set(names).size).toBe(16);
  }
});

describe('announcements', () => {
  test.each([
    [car, 1, 4, 'Lemon estate moved down 3.'],
    [car, 4, 0, 'Lemon estate moved up 4.'],
    [other, 0, 1, 'Lemon estate moved right 1.'],
    [other, 4, 2, 'Lemon estate moved left 2.'],
  ])('9.3: a move, with its direction and distance (%#)', (vehicle, from, to, text) => {
    expect(describeMove('Lemon estate', vehicle, from, to, 0)).toBe(text);
  });

  // The board turns anticlockwise, so what was on its right goes to the top first.
  test.each([
    [1, 'moved right 3.', 'moved up 1.'],
    [2, 'moved up 3.', 'moved left 1.'],
    [3, 'moved left 3.', 'moved down 1.'],
  ])('9.9: directions on the screen, once the board has turned by %i quarters', (quarters, down, right) => {
    expect(describeMove('Lemon estate', car, 1, 4, quarters)).toBe(`Lemon estate ${down}`);
    expect(describeMove('Lemon estate', other, 0, 1, quarters)).toBe(`Lemon estate ${right}`);
  });

  test.each([
    [cabrio, 0, [0, 1], 'Gold cabrio, row 3, columns 1 to 2. It can move right 1.'],
    [car, 1, [0, 4], 'Gold cabrio, column 4, rows 2 to 3. It can move up 1 or down 3.'],
    [other, 0, [0, 0], 'Gold cabrio, row 6, columns 1 to 2. It cannot move.'],
  ] as const)('9.4: a chosen vehicle, with its place and where it can go (%#)', (vehicle, position, range, text) => {
    expect(describeChoice('Gold cabrio', vehicle, position, range, 0)).toBe(text);
  });

  test('9.9: where a chosen vehicle can go on the screen, once the board has turned', () => {
    expect(describeChoice('Gold cabrio', car, 1, [0, 4], 1)).toBe('Gold cabrio, column 4, rows 2 to 3. It can move left 1 or right 3.');
  });
});
