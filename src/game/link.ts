import { slideRange, type Board } from '../engine/board.ts';
import { DIGITS } from '../engine/id.ts';
import type { Move } from '../engine/solver.ts';
import { Play } from './play.ts';

// A link ends in everything that it takes to bring back a game: the level's ID, and then each move so far.
//
//   V8V182V        a level that has not been touched
//   V8V182V-83A    the same level after 3 moves
//
// A move is written as 1 digit: its place in the list of every slide that is possible just before it. No list is longer than
// the 62 digits. A line of 6 cells allows 4 slides at the most, which makes 48 for the 12 rows and columns.

const SEPARATOR = '-';

/** What the end of a link to the level editor begins with, in place of an ID. The ID of whatever is on its board comes next. */
const EDITOR = 'edit';

export const writeDraftLink = (id: string) => EDITOR + SEPARATOR + id;

/** Returns the ID from the end of a link to the level editor, without checking it, or `null` if it is another kind of link. */
export function readDraftLink(link: string): string | null {
  const start = EDITOR + SEPARATOR;
  return link.startsWith(start) ? link.slice(start.length) : null;
}

/** Lists every slide that is possible. Links depend on the order, which goes by vehicle, and then by where the slide ends. */
function slides(board: Board): Move[] {
  return board.vehicles.flatMap((_, vehicle) => {
    const [low, high] = slideRange(board, vehicle);
    const ends = Array.from({ length: high - low + 1 }, (_, i) => low + i);
    return ends.filter(to => to !== board.positions[vehicle]).map(to => ({ vehicle, to }));
  });
}

/** Writes the end of the link to a game. */
export function writeLink(id: string, play: Play): string {
  return play.moves ? `${id}${SEPARATOR}${writeMoves(play)}` : id;
}

/** Splits the end of a link into its 2 parts, without checking either of them. */
export function readLink(link: string): { id: string; moves: string } {
  const [id, ...moves] = link.split(SEPARATOR);
  return { id, moves: moves.join(SEPARATOR) };
}

export function writeMoves(play: Play): string {
  return play.history.map(({ vehicle, to, before }) => DIGITS[slides(before).findIndex(slide => slide.vehicle === vehicle && slide.to === to)]).join('');
}

/** Makes the moves from a link, or returns `null` if any of them is not possible. */
export function replay(start: Board, moves: string): Play | null {
  const play = new Play(start);
  for (const digit of moves) {
    const place = DIGITS.indexOf(digit);
    const possible = play.solved ? [] : slides(play.board);
    if (place < 0 || place >= possible.length) return null;
    const slide = possible[place];
    play.slide(slide.vehicle, slide.to);
  }
  return play;
}
