import type { Board } from '../engine/board.ts';
import { turnCone, type Look } from '../render/appearance.ts';
import { cellSize, MAX_TILT, type Area } from '../render/camera.ts';
import { Stage, type Pointer, type View } from '../render/stage.ts';
import { find, reducedMotion } from './dom.ts';

/** Gives the focus to the board, for when whatever had it is about to go. Only someone at the keyboard needs to see that. */
export function focusBoard(byKey: boolean): void {
  const board = find('#board');
  board.focus({ preventScroll: true });
  board.classList.toggle('pointed', !byKey);
}

/** What can be marked on the board, apart from the vehicle that was chosen from the keyboard. */
type Marks = Pick<View, 'chosen' | 'landing' | 'lifted' | 'hatched'>;
const NO_MARKS: Marks = { chosen: null, landing: null, lifted: null, hatched: new Set() };

/**
 * The board as it appears on the page, including anything that is on the move. It draws only when something changes. The road
 * fills all of the canvas, and the board itself fits within another element, which the page keeps clear of its controls.
 */
export class BoardView {
  readonly canvas: HTMLCanvasElement;
  readonly #clear: HTMLElement;
  readonly #stage: Stage;
  #vehicles: Board['vehicles'] = [];
  #positions: readonly number[] = [];
  #marks = NO_MARKS;
  #chosen: number | null = null;
  #tilt = 0;
  #turn = 0;
  /** Counts the changes of position, so that a glide can tell when something else has taken over. */
  #changes = 0;
  /** Called after each drawing, for whatever the page keeps in line with the board. */
  drawn: (() => void) | null = null;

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

  /** Shows a board, given how each vehicle looks. Which way each cone faces follows from the board, unless that is given too. */
  show(board: Board, looks: readonly Look[], turns = board.cones.map(cell => turnCone(board, cell))): void {
    this.#stage.show(board, looks, turns);
    this.#vehicles = board.vehicles;
    this.#chosen = null;
    this.place(board.positions);
  }

  /** Puts the vehicles somewhere at once. Any marks stay until something else moves a vehicle. */
  place(positions: readonly number[], marks: Partial<Marks> = {}): void {
    this.#changes++;
    this.#positions = positions;
    this.#marks = { ...NO_MARKS, ...marks };
    this.#draw();
  }

  /** Puts 1 vehicle somewhere at once, and lights up the cells where it would land. */
  drag(vehicle: number, position: number, landing: number): void {
    this.place(this.#positions.with(vehicle, position), { landing: { part: vehicle, spot: { ...this.#vehicles[vehicle], position: landing } } });
  }

  /** Changes the marks, and leaves the vehicles where they are. */
  mark(marks: Partial<Marks>): void { this.place(this.#positions, marks); }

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
  partAt(pointer: Pointer): number | null { return this.#stage.partAt(pointer); }
  placeAt(pointer: Pointer): { x: number; z: number } | null { return this.#stage.placeAt(pointer); }
  roadAt(pointer: Pointer): { x: number; z: number } | null { return this.#stage.roadAt(pointer); }
  /** Finds where a place on the road is on the canvas, in pixels from its top left corner. */
  onCanvas(x: number, z: number): { x: number; y: number } { return this.#stage.onCanvas(x, z); }
  /** How many pixels wide a cell is from overhead. */
  get cell(): number { return cellSize(this.clear); }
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
    const chosen = this.#chosen === null ? this.#marks.chosen : { ...this.#vehicles[this.#chosen], position: this.#positions[this.#chosen] };
    this.#stage.draw({ ...this.#marks, positions: this.#positions, chosen, clear: this.clear, tilt: this.#tilt, turn: this.#turn });
    this.drawn?.();
  }
}
