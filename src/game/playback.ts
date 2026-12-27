import { moveVehicle, type Board } from '../engine/board.ts';
import type { Move } from '../engine/solver.ts';

/** A solution, along with how much of it has been shown. It is separate from `Play`, so watching it leaves the player's own progress alone. */
export class Playback {
  /** The board before the first move, and after each one. */
  readonly #boards: Board[];
  #step = 0;

  constructor(start: Board, solution: readonly Move[]) {
    this.#boards = [start];
    for (const { vehicle, to } of solution) this.#boards.push(moveVehicle(this.#boards.at(-1)!, vehicle, to));
  }

  get step(): number { return this.#step; }
  get length(): number { return this.#boards.length - 1; }
  get board(): Board { return this.#boards[this.#step]; }
  get finished(): boolean { return this.#step === this.length; }

  seek(step: number): void {
    this.#step = Math.max(0, Math.min(this.length, step));
  }
}
