import type { Board } from './board.ts';
import { Numbering } from './numbering.ts';

/** The digits of a number in a link, in order. */
export const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const LENGTH = 7;

// The numbering takes a moment to set up, so that waits until an ID is first needed.
let numbering: Numbering | undefined;
const boards = () => (numbering ??= new Numbering());

/**
 * Returns a board's ID: its number among all legal boards, as 7 base-62 digits. The ID holds the whole board, so a link
 * keeps working without looking anything up.
 */
export function boardId(board: Board): string {
  let number = boards().number(board);
  let id = '';
  for (let i = 0; i < LENGTH; i++) {
    id = DIGITS[number % DIGITS.length] + id;
    number = Math.floor(number / DIGITS.length);
  }
  return id;
}

/** Returns the board that an ID stands for, or `null` if the text is not an ID. */
export function readBoardId(text: string): Board | null {
  if (!/^[0-9A-Za-z]{7}$/.test(text)) return null;
  const number = [...text].reduce((sum, digit) => sum * DIGITS.length + DIGITS.indexOf(digit), 0);
  return number < boards().total ? boards().board(number) : null;
}
