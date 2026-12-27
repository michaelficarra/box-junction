import { describe, expect, test } from 'vitest';
import { BoardError, formatBoard, moveVehicle, parseBoard, slideRange } from '../../src/engine/board.ts';
import { field, fixtures } from '../fixtures.ts';

describe('slide ranges', () => {
  test.each(fixtures('slides'))('$name: $description', ({ board: text, expected }) => {
    const board = parseBoard(text);
    const ranges = board.vehicles.map((_, i) => `${String.fromCharCode(65 + i)} ${slideRange(board, i).join('-')}`);
    expect(ranges).toEqual(expected);
  });
});

describe('rejected boards', () => {
  test.each(fixtures('rejected'))('$name: $description', fixture => {
    const attempt = () => parseBoard(fixture.board);
    expect(attempt).toThrow(BoardError);
    expect(attempt).toThrow(expect.objectContaining({ reason: field(fixture, 'error') }));
  });
});

describe('reading and writing', () => {
  const text = 'ooBCCCooBDooAAoDooEEEooooooFooooxFoo';

  test('a board survives a round trip', () => {
    expect(formatBoard(parseBoard(text))).toBe(text);
  });

  test('vehicles are lettered in reading order, whatever letters they arrive with', () => {
    expect(formatBoard(parseBoard(text.replaceAll('B', 'Z').replaceAll('C', 'Q')))).toBe(text);
  });

  test('the cabrio comes first, followed by the others in reading order', () => {
    expect(parseBoard(text).vehicles.map(v => v.kind)).toEqual(['cabrio', 'car', 'truck', 'car', 'truck', 'car']);
  });

  test('a cone behind the cabrio is allowed', () => {
    expect(parseBoard('ooooooooooooxoAAoooooooooooooooooooo').cones).toEqual([12]);
  });
});

describe('moving', () => {
  const board = parseBoard('ooooooooooooAAoBoooooBoooooooooooooo');

  test('moves 1 vehicle and leaves the original board alone', () => {
    expect(formatBoard(moveVehicle(board, 1, 4))).toBe('ooooooooooooAAoooooooooooooBoooooBoo');
    expect(board.positions).toEqual([0, 2]);
  });

  test('refuses to move a vehicle past an obstacle or off the board', () => {
    expect(() => moveVehicle(board, 0, 2)).toThrow(RangeError);
    expect(() => moveVehicle(board, 1, 5)).toThrow(RangeError);
  });
});
