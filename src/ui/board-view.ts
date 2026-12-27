import type { Board } from '../engine/board.ts';
import type { Look } from '../render/appearance.ts';
import { MAX_TILT, type Area } from '../render/camera.ts';
import { Stage, type Pointer, type View } from '../render/stage.ts';
import { reducedMotion } from './dom.ts';

/**
 * The board as it appears on the page, including anything that is on the move. It draws only when something changes. The road
 * fills all of the canvas, and the board itself fits within another element, which the page keeps clear of its controls.
 */
export class BoardView {
  readonly canvas: HTMLCanvasElement;
  readonly #clear: HTMLElement;
  readonly #stage: Stage;
  #positions: readonly number[] = [];
  #landing: View['landing'] = null;
  #chosen: number | null = null;
  #tilt = 0;
  #turn = 0;
  /** Counts the changes of position, so that a glide can tell when something else has taken over. */
  #changes = 0;

  /** Throws if the browser cannot draw in 3D. */
  constructor(canvas: HTMLCanvasElement, clear: HTMLElement) {
    this.canvas = canvas;
    this.#clear = clear;
    this.#stage = new Stage(canvas);
    const resized = new ResizeObserver(() => this.#draw());
    resized.observe(canvas);
    resized.observe(clear);
    canvas.addEventListener('webglcontextrestored', () => {
      this.#stage.restore();
      this.#draw();
    });
  }

  /** The part of the canvas that the board fits in. */
  get clear(): Area {
    const [canvas, { left, top, width, height }] = [this.canvas.getBoundingClientRect(), this.#clear.getBoundingClientRect()];
    return { left: left - canvas.left, top: top - canvas.top, width, height };
  }

  /** How far the view leans away from straight down, in radians. */
  get tilt(): number { return this.#tilt; }
  /** How far the board is turned anticlockwise, in quarter turns. Going all the way around adds 4. */
  get turn(): number { return this.#turn; }
  /** The nearest number of whole quarter turns to where the board is, from 0 to 3. */
  get quarters(): number { return (Math.round(this.#turn) % 4 + 4) % 4; }

  /** Looks at the board from somewhere else. The tilt stops at its limits, while the turn has none. */
  look(tilt: number, turn: number): void {
    this.#tilt = Math.max(0, Math.min(MAX_TILT, tilt));
    this.#turn = turn;
    this.#draw();
  }

  /** The vehicle that was chosen from the keyboard. */
  get chosen(): number | null { return this.#chosen; }
  set chosen(vehicle: number | null) {
    this.#chosen = vehicle;
    this.#draw();
  }

  show(board: Board, looks: readonly Look[]): void {
    this.#stage.show(board, looks);
    this.#chosen = null;
    this.place(board.positions);
  }

  /** Puts the vehicles somewhere at once. */
  place(positions: readonly number[], landing: View['landing'] = null): void {
    this.#changes++;
    this.#positions = positions;
    this.#landing = landing;
    this.#draw();
  }

  /** Puts 1 vehicle somewhere at once, and lights up the cells where it would land. They stay lit until anything else moves a vehicle. */
  drag(vehicle: number, position: number, landing: number): void {
    this.place(this.#positions.with(vehicle, position), { vehicle, position: landing });
  }

  /** Slides the vehicles to new positions. Resolves to whether they got there, or were interrupted by another change. */
  async glide(to: readonly number[], duration: number): Promise<boolean> {
    if (reducedMotion()) {
      this.place(to);
      return true;
    }
    // This also puts out any lit cells, even if the vehicles are already where they should be.
    this.place(this.#positions);
    const change = this.#changes;
    const from = this.#positions;
    if (from.every((position, i) => position === to[i])) return true;
    const begun = performance.now();
    for (let progress = 0; progress < 1;) {
      const now = await new Promise(requestAnimationFrame);
      if (change !== this.#changes) return false;
      progress = Math.max(0, Math.min(1, (now - begun) / duration));
      const eased = progress ** 2 * (3 - 2 * progress);
      this.#positions = from.map((position, i) => position + (to[i] - position) * eased);
      this.#draw();
    }
    return true;
  }

  vehicleAt(pointer: Pointer): number | null { return this.#stage.vehicleAt(pointer); }
  placeAt(pointer: Pointer): { x: number; z: number } | null { return this.#stage.placeAt(pointer); }
  /** Whether a pointer is on the barriers around the board, or outside them. */
  isOutside(pointer: Pointer): boolean { return this.#stage.isOutside(pointer); }
  /**
   * Finds how far around the middle of the board a pointer is, in quarter turns anticlockwise from the right as they are on the
   * screen. Returns `null` at the very middle, which is in no direction.
   */
  angleAt(pointer: Pointer): number | null {
    const angle = this.#stage.angleAt(pointer);
    return angle === null ? null : angle + this.#turn;
  }

  #draw(): void {
    this.#stage.draw({ positions: this.#positions, chosen: this.#chosen, landing: this.#landing, clear: this.clear, tilt: this.#tilt, turn: this.#turn });
  }
}
