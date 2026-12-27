import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, test } from 'vitest';
import { formatBoard } from '../../src/engine/board.ts';
import { Numbering } from '../../src/engine/numbering.ts';
import { Explorer } from '../../src/engine/solver.ts';
import { reduceRows, splitRecord } from '../../tools/pack/reduce.ts';
import { parseRow, readSource } from '../../tools/pack/source.ts';

const text = readFileSync(new URL('../fixtures/database/rows.txt', import.meta.url), 'utf8');
const rows = text.trimEnd().split('\n');

describe('source file', () => {
  const directory = mkdtempSync(join(tmpdir(), 'box-junction-'));
  const path = join(directory, 'rows.txt.gz');
  const packed = gzipSync(text);
  writeFileSync(path, packed);
  afterAll(() => rmSync(directory, { recursive: true }));

  test('is read as rows when its checksum matches', () => {
    expect(readSource(path, createHash('sha256').update(packed).digest('hex'))).toEqual(rows);
  });

  test('is refused when its checksum differs', () => {
    expect(() => readSource(path, '0'.repeat(64))).toThrow(/checksum/);
  });
});

describe('rows', () => {
  test('are read as moves, a board, and a cluster size', () => {
    const { moves, board, size } = parseRow('60 BBoKMxDDDKMoIAALooIoJLEEooJFFNoGGoxN 2332');
    expect([moves, board.vehicles.length, size]).toEqual([60, 12, 2332]);
  });

  test.each([
    ['', 'an empty row'],
    ['60 BBoKMxDDDKMoIAALooIoJLEEooJFFNoGGoxN', 'a missing size'],
    ['60 BBoKMxDDDKMoIAALooIoJLEEooJFFNoGGoxN 2332 1', 'an extra column'],
    ['60  BBoKMxDDDKMoIAALooIoJLEEooJFFNoGGoxN 2332', 'an extra space'],
    ['-1 BBoKMxDDDKMoIAALooIoJLEEooJFFNoGGoxN 2332', 'a negative number'],
    ['60 BBoKMxDDDKMoIAALooIoJLEEooJFFNoGGox 2332', 'a short board'],
    ['60 BBoKMxDDDKMoIooLooIoJLEEooJFFNoGGoxN 2332', 'a board without a cabrio'],
  ])('"%s" is refused: %s', row => {
    expect(() => parseRow(row)).toThrow();
  });
});

describe('reducing rows', () => {
  test('keeps the lowest arrangement and the number of moves', () => {
    const everything = new Numbering();
    const explorer = new Explorer();
    const records = reduceRows(rows);
    expect(records).toHaveLength(rows.length);
    rows.forEach((row, i) => {
      const { number, moves } = splitRecord(records[i]);
      const source = parseRow(row);
      expect(moves).toBe(source.moves);
      expect(formatBoard(explorer.explore(everything.board(number)).start!)).toBe(formatBoard(source.board));
    });
  });

  test.each([
    ['12 ooooBBoooooDAAoooDooooCCoooooooooooo 505', 'the wrong number of moves'],
    ['3 ooooBBoooooDAAoooDooooCCoooooooooooo 506', 'the wrong cluster size'],
    ['3 oooBBooooooDAAoooDooooCCoooooooooooo 505', 'a board that is not the start of its cluster'],
  ])('refuses "%s": %s', row => {
    expect(() => reduceRows([row])).toThrow(/does not match/);
  });
});
