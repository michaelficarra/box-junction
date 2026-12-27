import { movesText } from '../game/words.ts';
import { find } from './dom.ts';

// The corner of the page that counts the moves.

/** Fills in part of the status, with its number in an element of its own so that it can stand out. */
function fill(selector: string, text: string): void {
  const figure = document.createElement('b');
  const [before, number, after] = text.split(/(\d+)/);
  figure.textContent = number;
  find(selector).replaceChildren(before, figure, after);
}

/** Shows how many moves there have been, either in the player's own game or in a solution. */
export const showMoves = (moves: number) => { fill('#moves', movesText(moves)); };

/** Shows the fewest moves that the level can be solved in. */
export const showBest = (moves: number) => { fill('#best', `Best possible: ${moves}`); };
