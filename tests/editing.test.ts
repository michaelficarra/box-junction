import { describe, expect, test } from 'vitest';
import { formatBoard, moveVehicle, parseBoard, SIZE } from '../src/engine/board.ts';
import { boardId } from '../src/engine/id.ts';
import { solve } from '../src/engine/solver.ts';
import { boardOf, cellsOf, drawPart, hatchDrawing, hatchMoving, partsOf, placesFor, problemWith, rearrange, SHAPES, type Part } from '../src/game/draft.ts';
import { describePlace, describeProblem } from '../src/game/words.ts';
import { Library } from '../src/levels/library.ts';
import { dressNext, type Look } from '../src/render/appearance.ts';
import { field, fixtures, rows } from './fixtures.ts';

// Nothing in the editor needs the catalogue.
const library = new Library(() => Promise.reject(new Error('Offline')));

/** Writes a draft as a diagram with 1 string for each row, with `+` for the last part, if it is new, and `/` for the cells that are hatched. */
function diagram(parts: readonly Part[], added: Part | null, hatched: ReadonlySet<number>): string[] {
  const cells = [...formatBoard(boardOf(parts))];
  for (const cell of hatched) {
    expect(cells[cell], 'only empty cells are hatched').toBe('o');
    cells[cell] = '/';
  }
  if (added) for (const cell of cellsOf(added)) cells[cell] = '+';
  return Array.from({ length: SIZE }, (_, row) => cells.slice(row * SIZE, (row + 1) * SIZE).join(''));
}

describe('drawing', () => {
  for (const fixture of fixtures('drawing')) {
    test(fixture.description, () => {
      const parts = partsOf(parseBoard(fixture.board));
      const [row, column, toRow, toColumn] = field(fixture, 'drag').match(/\d+/g)!.map(number => Number(number) - 1);
      const { part, problem } = drawPart({ row, column }, { row: toRow, column: toColumn }, parts);
      expect(problem ?? 'none').toBe(fixture.expected.some(line => line.startsWith('problem')) ? field(fixture, 'problem') : 'none');
      expect(diagram(parts, part, hatchDrawing({ row, column }, parts))).toEqual(fixture.expected.slice(-SIZE));
    });
  }
});

describe('moving', () => {
  for (const fixture of fixtures('moving')) {
    test(fixture.description, () => {
      const parts = partsOf(parseBoard(fixture.board));
      const moved = parts.find(part => fixture.board[cellsOf(part)[0]] === field(fixture, 'move'))!;
      const others = parts.filter(part => part !== moved);
      const hatched = hatchMoving(moved, others);
      const cells = [...fixture.board].map((mark, cell) => (hatched.has(cell) ? '/' : mark === field(fixture, 'move') ? 'o' : mark));
      expect(Array.from({ length: SIZE }, (_, at) => cells.slice(at * SIZE, (at + 1) * SIZE).join(''))).toEqual(fixture.expected.slice(-SIZE));
    });
  }

  test('13.4: a part cannot go off the board, or where there is something else', () => {
    const [cabrio, car] = partsOf(parseBoard('oooooooooBooAAoBoooooooooooooooooooo'));
    expect(problemWith({ ...car, position: 5 }, [cabrio])).toBe('outside');
    expect(problemWith({ ...car, line: -1 }, [cabrio])).toBe('outside');
    expect(problemWith({ ...car, line: 1 }, [cabrio])).toBe('taken');
    expect(problemWith({ ...car, line: 2 }, [cabrio])).toBeNull();
  });
});

test('13.1: a level comes apart and goes back together the same', () => {
  const board = parseBoard('oBooCoxBooCoAAooCoooDDooxoooooEEEooo');
  expect(boardOf(partsOf(board))).toEqual(board);
});

test('13.9: the vehicles can be told apart in another arrangement of the same board', () => {
  const parts = partsOf(parseBoard('oBBCCDoooooDAAoooooooooEoooooEoooooo')).map((part, i) => ({ ...part, name: 'ABCDE'[i] }));
  const moved = rearrange(parts.reverse(), parseBoard('BBoCCoooooooooAAoDoooooDoooooEoooooE'));
  expect(moved.map(({ name, position }) => name + position)).toEqual(['E4', 'D2', 'C3', 'B0', 'A2']);
});

describe('whether a level can be solved', () => {
  test.each(rows.slice(0, 4))('13.7, 13.9: $text needs $moves moves, and nothing within reach of it is harder', ({ moves, text }) => {
    const board = parseBoard(text);
    expect(library.judge(board)).toEqual({ moves, difficulty: library.rate(boardId(board)), harder: null });
  });

  test('13.9: a level that does not start from its hardest arrangement comes with that', () => {
    const { text, moves } = rows[0];
    const hardest = parseBoard(text);
    const [{ vehicle, to }] = solve(hardest)!;
    const board = moveVehicle(hardest, vehicle, to);
    const verdict = library.judge(board);
    expect(verdict.moves).toBe(moves - 1);
    expect(formatBoard(verdict.harder!)).toBe(formatBoard(hardest));
  });

  test.each(fixtures('unsolvable'))('13.7: there is no solution to $name', ({ board }) => {
    expect(library.judge(parseBoard(board))).toEqual({ moves: null, difficulty: null, harder: null });
  });

  test('13.7: a level with the cabrio at the exit is solved already', () => {
    expect(library.judge(parseBoard('ooooooooooooooooAAoooooooooooooooooo')).moves).toBe(0);
  });
});

describe('suggestions', () => {
  test.each([
    ['a bare road', 'ooooooooooooAAoooooooooooooooooooooo'],
    ['a road with some traffic', 'oooooooooBooAAoBooooooooooooooCCoooo'],
    ['a road with both cones', 'xoooooooooooAAoCoooooCooooDDoooooxoo'],
  ])('13.10: nothing else makes %s take more moves', (_, text) => {
    const board = parseBoard(text);
    const parts = partsOf(board);
    const suggestion = library.suggest(board)!;
    const movesWith = (part: Part) => solve(boardOf([...parts, part]))?.length ?? 0;
    const most = Math.max(...SHAPES.flatMap(shape => placesFor(shape, parts)).map(movesWith));
    expect(movesWith(suggestion)).toBe(most);
    expect(most).toBeGreaterThan(solve(board)!.length);
  });

  test('13.10: there are none if there is no room for anything', () => {
    expect(library.suggest(parseBoard('BBCCDDEEFFGGAAooooHHIIJJKKLLMMNNOOPP'))).toBeNull();
  });
});

describe('announcements', () => {
  test('9.13: the place of a vehicle or cone', () => {
    const [cabrio, car, cone] = partsOf(parseBoard('oooooooooBooAAoBooooooxooooooooooooo'));
    expect([cabrio, car, cone].map(describePlace)).toEqual(['row 3, columns 1 to 2', 'column 4, rows 2 to 3', 'row 4, column 5']);
  });

  test('13.4: why something cannot go somewhere', () => {
    expect(describeProblem('lane', 'truck')).toBe('Only the cabrio can point along that row.');
    expect(describeProblem('lane', 'cone')).toBe('A cone there would block the cabrio for good.');
    expect(describeProblem('cones', 'cone')).toBe('A level has 2 cones at the most.');
  });
});

test('13.15: each new vehicle is in a colour that nothing else has', () => {
  const others: { kind: 'car' | 'truck'; look: Look }[] = [];
  for (let i = 0; i < 15; i++) others.push({ kind: i % 4 ? 'car' : 'truck', look: dressNext(i % 4 ? 'car' : 'truck', others) });
  expect(new Set(others.map(({ look }) => look.colour)).size).toBe(15);
  const [gone] = others.splice(6, 1);
  expect(dressNext('car', others).colour).toBe(gone.look.colour);
});
