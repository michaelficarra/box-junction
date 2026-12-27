import { GOAL, moveVehicle, slideRange, type Board } from '../engine/board.ts';
import type { Move } from '../engine/solver.ts';

/** Where the cabrio is shown once it reaches the exit: 2 cells further on, with all of it through the gap. */
const DRIVEN_OUT = GOAL + 2;

/** Returns where to show a vehicle. This only differs from where it is when the cabrio reaches the exit, because it then drives out. */
export function shownPosition(vehicle: number, position: number): number {
  return vehicle === 0 && position === GOAL ? DRIVEN_OUT : position;
}

/** Returns where to show each vehicle. */
export function shownPositions({ positions }: Board): number[] {
  return positions.map((position, vehicle) => shownPosition(vehicle, position));
}

/** A move that was made, and the board just before it. */
export interface PastMove extends Move { before: Board }

/** A level in progress: where the vehicles are now, and how they got there. */
export class Play {
  readonly start: Board;
  #board: Board;
  #history: PastMove[] = [];

  constructor(start: Board) {
    this.start = start;
    this.#board = start;
  }

  get board(): Board { return this.#board; }
  /** Each move so far. No vehicle ever moves twice in a row, because that counts as 1 move. */
  get history(): readonly PastMove[] { return this.#history; }
  get moves(): number { return this.#history.length; }
  get solved(): boolean { return this.#board.positions[0] === GOAL; }

  /** Returns the lowest and highest positions that a vehicle can slide to. Once the level is solved, only the cabrio can move. */
  range(vehicle: number): [low: number, high: number] {
    const at = this.#board.positions[vehicle];
    return this.solved && vehicle !== 0 ? [at, at] : slideRange(this.#board, vehicle);
  }

  /** Returns where a vehicle stops if it is let go at a place that can be between 2 cells, or beyond the end of its range. */
  landing(vehicle: number, at: number): number {
    const [low, high] = this.range(vehicle);
    return Math.max(low, Math.min(high, Math.round(at)));
  }

  /** Slides a vehicle. Sliding the same vehicle again extends its last move, or cancels it by returning to where that began. */
  slide(vehicle: number, to: number): void {
    if (to === this.#board.positions[vehicle]) return;
    const board = moveVehicle(this.#board, vehicle, to);
    const before = this.#history.at(-1)?.vehicle === vehicle ? this.#history.pop()!.before : this.#board;
    if (to !== before.positions[vehicle]) this.#history.push({ vehicle, to, before });
    this.#board = board;
  }

  /** Takes back the last move. */
  undo(): void {
    this.#board = this.#history.pop()?.before ?? this.#board;
  }

  reset(): void {
    this.#board = this.start;
    this.#history = [];
  }
}
