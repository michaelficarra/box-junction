/** How far a hold can go to each side of where the board is straight before the board starts to turn, in quarter turns. */
const HOLD = 0.06;
/** How far it has to go for the board to have caught up with it. */
const CAUGHT_UP = 0.13;

/** Works out how far the board turns, once a hold on it has gone around by some number of quarters. */
function turnFor(around: number): number {
  const straight = Math.round(around);
  const past = Math.abs(around - straight);
  if (past >= CAUGHT_UP) return around;
  return straight + Math.sign(around - straight) * Math.max(0, past - HOLD) * CAUGHT_UP / (CAUGHT_UP - HOLD);
}

/** Works out how far a hold would have gone around for the board to have turned this far. */
function aroundFor(turn: number): number {
  const straight = Math.round(turn);
  const past = Math.abs(turn - straight);
  if (past === 0 || past >= CAUGHT_UP) return turn;
  return straight + Math.sign(turn - straight) * (HOLD + past * (CAUGHT_UP - HOLD) / CAUGHT_UP);
}

/**
 * A hold on the board, which turns it so that the point that was grabbed stays in line with the pointer. The board rests
 * wherever it is straight, so that it is easy to stop there, and then catches up. Everything is in quarter turns anticlockwise.
 */
export class Grip {
  #angle: number;
  #around: number;

  /** Takes hold of a board that is turned by `turn`, at an angle around its middle as it is on the screen. */
  constructor(turn: number, angle: number) {
    this.#angle = angle;
    this.#around = aroundFor(turn);
  }

  /** Returns how far the board is turned once the pointer is at another angle, having gone there by the shorter way around. */
  follow(angle: number): number {
    const moved = angle - this.#angle;
    this.#around += moved - 4 * Math.round(moved / 4);
    this.#angle = angle;
    return turnFor(this.#around);
  }
}
