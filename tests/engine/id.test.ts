import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { formatBoard, parseBoard } from '../../src/engine/board.ts';
import { boardId, readBoardId } from '../../src/engine/id.ts';

const rows = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8').trim().split('\n').map(row => parseBoard(row.split(' ')[1]));

describe('level IDs', () => {
  test('are always 7 letters and digits, and lead back to the same board', () => {
    for (const board of rows) {
      const id = boardId(board);
      expect(id).toMatch(/^[0-9A-Za-z]{7}$/);
      expect(formatBoard(readBoardId(id)!)).toBe(formatBoard(board));
    }
  });

  test('never change, because people keep links to them', () => {
    expect(rows.slice(0, 3).map(boardId)).toMatchInlineSnapshot(`
      [
        "V8V182V",
        "X7L0XqG",
        "0g8pKaC",
      ]
    `);
  });

  test('the first ID is a board, and the last one possible is beyond the range', () => {
    expect(boardId(readBoardId('0000000')!)).toBe('0000000');
    expect(readBoardId('zzzzzzz')).toBeNull();
  });

  test.each(['', '000000', '00000000', '000 000', '00000-0', '00000é0', '#000000'])('"%s" is not an ID', text => {
    expect(readBoardId(text)).toBeNull();
  });
});
