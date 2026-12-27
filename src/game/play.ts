import { GOAL, moveVehicle, slideRange, type Board } from '../engine/board.ts';

/** Where the cabrio is shown once it reaches the exit: 2 cells further on, with all of it through the gap. */
export const DRIVEN_OUT = GOAL + 2;

/** Returns where to show a vehicle. This only differs from where it is when the cabrio reaches the exit, because it then drives out. */
export function shownPosition(vehicle: number, position: number): number {
  return vehicle === 0 && position === GOAL ? DRIVEN_OUT : position;
}

/** Returns where to show each vehicle. */
export function shownPositions({ positions }: Board): number[] {
  return positions.map((position, vehicle) => shownPosition(vehicle, position));
}

/** A level in progress: where the vehicles are now, and how they got there. */
export class Play {
  readonly start: Board;
  #board: Board;
  /** Each move so far, as the vehicle that moved and where it moved from. */
  #history: { vehicle: number; from: number }[] = [];

  constructor(start: Board) {
    this.start = start;
    this.#board = start;
  }

  get board(): Board { return this.#board; }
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
    const from = this.#board.positions[vehicle];
    if (to === from) return;
    this.#board = moveVehicle(this.#board, vehicle, to);
    const last = this.#history.at(-1);
    if (last?.vehicle !== vehicle) this.#history.push({ vehicle, from });
    else if (last.from === to) this.#history.pop();
  }

  /** Takes back the last move. */
  undo(): void {
    const last = this.#history.pop();
    if (last) this.#board = moveVehicle(this.#board, last.vehicle, last.from);
  }

  reset(): void {
    this.#board = this.start;
    this.#history = [];
  }
}
