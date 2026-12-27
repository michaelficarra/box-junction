import { Color, Scene, SRGBColorSpace, type Object3D } from 'three';
import type { Board } from '../../src/engine/board.ts';
import type { Look } from '../../src/render/appearance.ts';
import { shades } from '../../src/render/colours.ts';
import { buildVehicle, putOnBoard } from '../../src/render/models.ts';
import type { Mark, Option } from './marks.ts';

/** Finds the scene that something draws, which the game keeps to itself. It is the last one that anything was added to. */
export function capture<Made>(make: () => Made): { made: Made; scene: Scene } {
  let scene: Scene | null = null;
  const { add } = Scene.prototype;
  Scene.prototype.add = function (...things) {
    scene = this;
    return add.apply(this, things);
  };
  const made = make();
  delete (Scene.prototype as Partial<Scene>).add;
  return { made, scene: scene! };
}

/** Finds the models of the vehicles, in the order of the board. They follow the cones, and are the only ones whose parts have names. */
export function vehiclesIn(scene: Scene, { cones, vehicles }: Board): Object3D[] {
  const isLevel = ({ children }: Object3D) => children.length === cones.length + vehicles.length && children.at(-1)!.children.some(({ name }) => name);
  return scene.children.find(isLevel)!.children.slice(cones.length);
}

/** Makes a colour light enough to stand out on the road, and a little stronger, because a thin line looks duller than a vehicle. */
function brighten(hex: string): string {
  const { h, s, l } = new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
  return `#${new Color().setHSL(h, Math.min(1, s * 1.6), Math.max(l, 0.74), SRGBColorSpace).getHexString()}`;
}

/** Marks where 1 vehicle at a time would land, in the way that an option describes. */
export class Marker {
  readonly #option: Option;
  readonly #scene: Scene;
  readonly #marks = new Map<number, Mark | undefined>();
  #board!: Board;
  #looks!: readonly Look[];
  #shown: Object3D | null = null;
  /** The vehicle that is out of sight, if the option hides it. */
  #hidden: Object3D | null = null;

  constructor(option: Option, scene: Scene) {
    this.#option = option;
    this.#scene = scene;
  }

  show(board: Board, looks: readonly Look[]): void {
    this.hide();
    this.#marks.clear();
    [this.#board, this.#looks] = [board, looks];
  }

  hide(): void {
    this.#shown?.removeFromParent();
    this.#shown = null;
    if (this.#hidden) this.#hidden.visible = true;
    this.#hidden = null;
  }

  /** Puts the mark where a vehicle would land, given where the pointer has dragged it and how far it can go. */
  place(vehicle: number, position: number, landing: number, [low, high]: readonly [number, number], time: number): void {
    const { kind, variant, colour, reversed } = { ...this.#board.vehicles[vehicle], ...this.#looks[vehicle] };
    if (!this.#marks.has(vehicle)) {
      const paint = colour === null ? { base: '#ebba30', light: '#ffe08a' } : shades(colour);
      this.#marks.set(vehicle, this.#option.make?.({ length: this.#board.vehicles[vehicle].length, ...paint, bright: brighten(paint.base), model: () => buildVehicle(kind, variant, colour) }));
    }
    const mark = this.#marks.get(vehicle);
    if (mark?.object !== this.#shown) this.hide();
    if (!mark) return;
    if (this.#option.shows === 'nothing') {
      this.#hidden = vehiclesIn(this.#scene, this.#board)[vehicle];
      this.#hidden.visible = false;
    }
    this.#shown = mark.object;
    if (mark.object.parent !== this.#scene) this.#scene.add(mark.object);
    putOnBoard(mark.object, this.#board.vehicles[vehicle], landing);
    mark.object.rotation.y = (this.#board.vehicles[vehicle].vertical ? -Math.PI / 2 : 0) + (reversed ? Math.PI : 0);
    // The mark faces the same way as the vehicle, so everything is the other way around for one that faces backwards.
    const [from, to] = reversed ? [landing - high, landing - low] : [low - landing, high - landing];
    mark.update?.({ time, vehicle: (position - landing) * (reversed ? -1 : 1), low: from, high: to });
  }
}

/** Moves a vehicle that jumps from cell to cell. It takes a moment to get there, so that the eye can follow it. */
export const jump = (from: number, to: number, seconds: number) => to + (from - to) * Math.exp(-seconds / 0.04);
