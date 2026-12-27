import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseBoard, type Board } from '../../src/engine/board.ts';

/** The checksum of `rush.txt.gz`, as downloaded from https://www.michaelfogleman.com/static/rush/rush.txt.gz in December 2026. */
export const SOURCE_SHA256 = '844e00940a9dc8f8a68a332f447d1cccbbc239cf42e04ea49cbda4bb2e5fdf44';

/** 1 level in the source database. */
export interface Row {
  moves: number;
  board: Board;
  /** How many arrangements the level's cluster has. */
  size: number;
}

/** Reads the source database as lines of text, after checking that it is the file that the packer was written for. */
export function readSource(path: string, sha256 = SOURCE_SHA256): string[] {
  const packed = readFileSync(path);
  const actual = createHash('sha256').update(packed).digest('hex');
  if (actual !== sha256) throw new Error(`${path} has the checksum ${actual}, instead of ${sha256}`);
  return gunzipSync(packed).toString('latin1').trimEnd().split('\n');
}

/** Reads a line of the source database: the number of moves, the start board, and the size of its cluster. */
export function parseRow(line: string): Row {
  const match = /^(\d+) (\S+) (\d+)$/.exec(line);
  if (!match) throw new Error(`Not a row of the database: "${line}"`);
  return { moves: Number(match[1]), board: parseBoard(match[2]), size: Number(match[3]) };
}
