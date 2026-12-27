import type { Board } from '../engine/board.ts';
import type { Look } from '../render/appearance.ts';
import { MAX_TILT } from '../render/camera.ts';
import { Stage } from '../render/stage.ts';
import { reducedMotion } from './dom.ts';

/** The board as it appears on the page, including anything that is on the move. It draws only when something changes. */
export class BoardView {
  readonly canvas: HTMLCanvasElement;
  readonly #stage: Stage;
  #positions: readonly number[] = [];
  #chosen: number | null = null;
  #tilt = 0;
  /** Counts the changes of position, so that a glide can tell when something else has taken over. */
  #changes = 0;

  /** Throws if the browser cannot draw in 3D. */
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.#stage = new Stage(canvas);
    new ResizeObserver(() => this.#draw()).observe(canvas);
    canvas.addEventListener('webglcontextrestored', () => {
      this.#stage.restore();
      this.#draw();
    });
  }

  get tilt(): number { return this.#tilt; }
  set tilt(tilt: number) {
    this.#tilt = Math.max(0, Math.min(MAX_TILT, tilt));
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
  place(positions: readonly number[]): void {
    this.#changes++;
    this.#positions = positions;
    this.#draw();
  }

  /** Puts 1 vehicle somewhere at once. */
  placeVehicle(vehicle: number, position: number): void {
    this.place(this.#positions.with(vehicle, position));
  }

  /** Slides the vehicles to new positions. Resolves to whether they got there, or were interrupted by another change. */
  async glide(to: readonly number[], duration: number): Promise<boolean> {
    if (reducedMotion()) {
      this.place(to);
      return true;
    }
    const change = ++this.#changes;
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

  vehicleAt(pointer: PointerEvent): number | null { return this.#stage.vehicleAt(pointer); }
  placeAt(pointer: PointerEvent): { x: number; z: number } | null { return this.#stage.placeAt(pointer); }

  #draw(): void {
    this.#stage.draw({ positions: this.#positions, chosen: this.#chosen, tilt: this.#tilt });
  }
}
