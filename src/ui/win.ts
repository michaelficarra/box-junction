import { describeWin } from '../game/words.ts';
import { find } from './dom.ts';

/** The message that covers the board once a level is solved. Its Random button belongs to `SearchPanel`. */
export class WinMessage {
  readonly #board: HTMLElement;
  readonly #root = find('#win');
  readonly #reset = find<HTMLButtonElement>('#win-reset');
  readonly #random = find<HTMLButtonElement>('#win-random');

  constructor(board: HTMLElement, undo: () => void, reset: () => void) {
    this.#board = board;
    find('#win-undo').addEventListener('click', undo);
    this.#reset.addEventListener('click', reset);
  }

  show(moves: number, fewest: number): void {
    const { perfect, title, detail } = describeWin(moves, fewest);
    this.#root.classList.toggle('perfect', perfect);
    find('#win-title').textContent = title;
    find('#win-detail').textContent = detail;
    this.#root.hidden = false;
    // The board cannot be used while it is covered, so if it has the focus, that moves to the message.
    const focused = document.activeElement === this.#board;
    this.#board.inert = true;
    if (focused) (this.#random.disabled ? this.#reset : this.#random).focus({ preventScroll: true });
  }

  hide(): void {
    const focused = this.#root.contains(document.activeElement);
    this.#root.hidden = true;
    this.#board.inert = false;
    if (focused) this.#board.focus({ preventScroll: true });
  }
}
