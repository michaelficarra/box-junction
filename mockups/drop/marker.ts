import { Color, Group, Scene, SRGBColorSpace, type Object3D } from 'three';
import type { Board } from '../../src/engine/board.ts';
import type { Look } from '../../src/render/appearance.ts';
import { shades } from '../../src/render/colours.ts';
import { buildVehicle, putOnBoard } from '../../src/render/models.ts';
import { buildMark, buildWireframe, type Option } from './marks.ts';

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

/** Shows a drag of 1 vehicle at a time in the way that an option describes: a mark where it would land, and maybe a wireframe. */
export class Marker {
  readonly #option: Option;
  readonly #scene: Scene;
  readonly #made = new Map<number, { mark: Object3D; wireframe: Object3D | null }>();
  readonly #shown = new Group();
  #board!: Board;
  #looks!: readonly Look[];
  /** The model of the vehicle that a wireframe has taken the place of. */
  #hidden: Object3D | null = null;

  constructor(option: Option, scene: Scene) {
    this.#option = option;
    this.#scene = scene;
  }

  show(board: Board, looks: readonly Look[]): void {
    this.hide();
    this.#made.clear();
    [this.#board, this.#looks] = [board, looks];
  }

  hide(): void {
    this.#shown.clear();
    this.#shown.removeFromParent();
    if (this.#hidden) this.#hidden.visible = true;
    this.#hidden = null;
  }

  /** Shows a vehicle that has been dragged to `position`, and would land at `landing`. */
  place(index: number, position: number, landing: number): void {
    const vehicle = this.#board.vehicles[index];
    const { variant, colour } = this.#looks[index];
    let made = this.#made.get(index);
    if (!made) {
      const base = colour === null ? '#ebba30' : shades(colour).base;
      const paints = { base, bright: brighten(base) };
      made = { mark: buildMark(this.#option.shape, vehicle.length, paints), wireframe: this.#option.wire ? buildWireframe(buildVehicle(vehicle.kind, variant, colour), paints) : null };
      this.#made.set(index, made);
    }
    this.hide();
    const { mark, wireframe } = made;
    const model = vehiclesIn(this.#scene, this.#board)[index];
    this.#scene.add(this.#shown.add(mark));
    putOnBoard(mark, vehicle, landing);
    mark.rotation.copy(model.rotation);
    if (!wireframe) return;
    this.#shown.add(wireframe);
    putOnBoard(wireframe, vehicle, position);
    wireframe.rotation.copy(model.rotation);
    this.#hidden = model;
    model.visible = false;
  }
}
