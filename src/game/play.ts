import { GOAL, moveVehicle, slideRange, type Board } from '../engine/board.ts';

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
