import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { formatBoard, parseBoard } from '../../src/engine/board.ts';
import { Numbering } from '../../src/engine/numbering.ts';
import { Explorer } from '../../src/engine/solver.ts';

const rows = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8').trim().split('\n').map(row => parseBoard(row.split(' ')[1]));

/** Numbers spread evenly across a range, including both of its ends. */
const spread = (total: number, count: number) => Array.from({ length: count }, (_, i) => Math.round((total - 1) * i / (count - 1)));

describe('every board', () => {
  const numbering = new Numbering();

  test('there are as many as an independent count found', () => {
    expect(numbering.total).toBe(2_099_479_528_859);
  });

  test('numbers from first to last lead to a legal board and back', () => {
    for (const number of spread(numbering.total, 500)) {
      const board = numbering.board(number);
      expect(numbering.number(parseBoard(formatBoard(board)))).toBe(number);
    }
  });

  test('boards from the database lead to a number and back', () => {
    for (const board of rows) expect(formatBoard(numbering.board(numbering.number(board)))).toBe(formatBoard(board));
  });

  test('numbers outside the range are refused', () => {
    for (const number of [-1, numbering.total, 0.5, NaN]) expect(() => numbering.board(number)).toThrow(RangeError);
  });
});

describe('pushed boards of 1 class', () => {
  test('every board of a small class is found once, with each vehicle against something', () => {
    // With no cones or other vehicles, the cabrio can only be against the wall.
    expect(new Numbering({ cones: 0, trucks: 0, cars: 0 }).total).toBe(1);
    // A car across can start any of the 5 other rows, or a car down any of the 6 columns. Below the cabrio, a car can also
    // hang from either of its 2 cells.
    const numbering = new Numbering({ cones: 0, trucks: 0, cars: 1 });
    expect(numbering.total).toBe(5 + 6 + 2);
    const boards = spread(numbering.total, numbering.total).map(number => formatBoard(numbering.board(number)));
    expect(new Set(boards).size).toBe(numbering.total);
  });

  test('the lowest arrangement of each database row leads to a number and back', () => {
    const explorer = new Explorer();
    for (const start of rows) {
      const board = explorer.explore(start).lowest;
      const numbering = new Numbering({
        cones: board.cones.length,
        trucks: board.vehicles.filter(v => v.kind === 'truck').length,
        cars: board.vehicles.filter(v => v.kind === 'car').length,
      });
      const number = numbering.number(board);
      expect(number).toBeLessThan(numbering.total);
      expect(formatBoard(numbering.board(number))).toBe(formatBoard(board));
    }
  });

  test('a board that is not pushed in, or is of another class, is refused', () => {
    const numbering = new Numbering({ cones: 0, trucks: 0, cars: 1 });
    expect(() => numbering.number(parseBoard('ooooooooooooAAoooooBBooooooooooooooo'))).toThrow(RangeError);
    expect(() => numbering.number(parseBoard('BBooooooooooAAooooCCoooooooooooooooo'))).toThrow(RangeError);
    expect(() => numbering.number(parseBoard('ooooooooooooAAoooooooooooooooooooooo'))).toThrow(RangeError);
  });
});
