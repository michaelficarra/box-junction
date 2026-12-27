import { describe, expect, test } from 'vitest';
import { parseBoard } from '../src/engine/board.ts';
import { solve } from '../src/engine/solver.ts';
import { readLink, replay, writeMoves } from '../src/game/link.ts';
import { Play } from '../src/game/play.ts';
import { rows } from './fixtures.ts';

//   o o o o o o
//   o o o B o o
//   A A o B o o
//   o o o o o o
//   o o o o o o
//   C C o o o o
const start = parseBoard('oooooooooBooAAoBooooooooooooooCCoooo');
const [cabrio, car, other] = [0, 1, 2];

/** Plays some slides from the start. */
function after(...slides: readonly (readonly [vehicle: number, to: number])[]): Play {
  const play = new Play(start);
  for (const [vehicle, to] of slides) play.slide(vehicle, to);
  return play;
}

/** Everything that someone can tell about a game: where the vehicles are now, and after taking back each move. */
function story(play: Play): (readonly number[])[] {
  const seen = [play.board.positions];
  while (play.moves) {
    play.undo();
    seen.push(play.board.positions);
  }
  return seen;
}

describe('the moves in a link', () => {
  test('7.3, 7.8: mean the same as they always have', () => {
    // The cabrio can slide to 1, the car to 0, 2, 3, and 4, and the other one to 1, 2, 3, and 4.
    const first = [[cabrio, 1], [car, 0], [car, 2], [car, 3], [car, 4], [other, 1], [other, 2], [other, 3], [other, 4]] as const;
    expect(first.map(slide => writeMoves(after(slide))).join('')).toBe('012345678');
    expect(writeMoves(after([other, 4], [car, 3], [cabrio, 4]))).toBe('833');
  });

  test('7.8: are left out at the start of a level', () => {
    expect(writeMoves(new Play(start))).toBe('');
    expect(writeMoves(after([car, 3], [car, 1]))).toBe('');
  });

  test('7.8: take up 1 character each, however many slides a move is made of', () => {
    const moves = writeMoves(after([car, 2], [car, 3], [other, 1], [other, 4]));
    expect(moves).toHaveLength(2);
    expect(moves).toBe(writeMoves(after([car, 3], [other, 4])));
  });

  test('7.8: bring back where the vehicles are, and every move that Undo can take back', () => {
    const slides = [[other, 4], [car, 0], [other, 2], [car, 3], [cabrio, 4]] as const;
    const back = replay(start, writeMoves(after(...slides)))!;
    expect(back.moves).toBe(5);
    expect(back.solved).toBe(true);
    expect(story(back)).toEqual(story(after(...slides)));
  });

  test.each(rows)('7.8: can hold the whole solution of $text', ({ moves, text }) => {
    const play = new Play(parseBoard(text));
    for (const { vehicle, to } of solve(play.start)!) play.slide(vehicle, to);
    const back = replay(play.start, writeMoves(play))!;
    expect(back.moves).toBe(moves);
    expect(story(back)).toEqual(story(play));
  });

  test.each([
    ['9', 'a slide beyond the last one that is possible'],
    ['08!', 'something other than letters and digits'],
    ['430', 'a move after the level is solved'],
  ])('7.9: cannot be "%s", because that has %s', moves => {
    expect(replay(start, moves)).toBeNull();
  });
});

test.each([
  ['V8V182V', { id: 'V8V182V', moves: '' }],
  ['V8V182V-', { id: 'V8V182V', moves: '' }],
  ['V8V182V-83A', { id: 'V8V182V', moves: '83A' }],
  ['', { id: '', moves: '' }],
])('7.1, 7.8: "%s" is an ID and the moves after it', (link, parts) => {
  expect(readLink(link)).toEqual(parts);
});
