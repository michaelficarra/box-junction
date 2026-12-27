import {
  DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping, Path, PCFShadowMap, Scene, Shape, ShapeGeometry, WebGLRenderer,
} from 'three';
import { SIZE, type Board } from '../engine/board.ts';
import { turnCone, type Look } from './appearance.ts';
import { BoardCamera } from './camera.ts';
import { buildCone, cover } from './cone.ts';
import { buildVehicle, gold } from './models.ts';
import { asphalt, barriers, concrete, markings, sheeting, sky, studio } from './scenery.ts';

/** What to draw, apart from the level itself. */
export interface View {
  /** Where each vehicle is. A vehicle that is on the move can be part of the way between 2 cells. */
  positions: readonly number[];
  /** The vehicle to mark with an outline, if any. */
  chosen: number | null;
  /** How far the view leans away from straight down, in radians. */
  tilt: number;
}

/** Draws the board onto a canvas, and finds what is under a pointer. */
export class Stage {
  readonly #canvas: HTMLCanvasElement;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #view = new BoardCamera();
  /** The cones and vehicles of the current level. */
  readonly #models = new Group();
  readonly #outlines = new Map([2, 3].map(length => [length, outline(length)]));
  #vehicles: Group[] = [];
  #board: Board | null = null;
  #positions: readonly number[] = [];

  /** Throws if the browser cannot draw in 3D. */
  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
    const renderer = this.#renderer = new WebGLRenderer({ canvas, antialias: true });
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;

    cover(sheeting());
    this.#scene.environmentIntensity = 0.62;
    this.restore();
    const sun = new DirectionalLight('#fff4e2', 2.5);
    sun.position.set(-1.5, 10, -2.5);
    sun.target.position.set(3.5, 0, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 5;
    this.#scene.add(sun, sun.target, new HemisphereLight('#eaf3ff', '#8d8a80', 0.75), barriers(concrete()), asphalt(), markings(), this.#models, ...this.#outlines.values());
  }

  /** Prepares everything that is kept in graphics memory, which the browser can take away while the page is in the background. */
  restore(): void {
    this.#scene.environment = sky(this.#renderer);
    gold.envMap = studio(this.#renderer);
  }

  /** Puts a level's cones and vehicles on the board. */
  show(board: Board, looks: readonly Look[]): void {
    this.#board = board;
    this.#models.clear();
    for (const cell of board.cones) {
      const cone = buildCone();
      cone.position.set(cell % SIZE + 0.5, 0, Math.floor(cell / SIZE) + 0.5);
      cone.rotation.y = turnCone(board, cell);
      this.#models.add(cone);
    }
    this.#vehicles = board.vehicles.map(({ kind, vertical }, i) => {
      const { variant, colour, reversed } = looks[i];
      const model = buildVehicle(kind, variant, colour);
      model.rotation.y = (vertical ? -Math.PI / 2 : 0) + (reversed ? Math.PI : 0);
      return model;
    });
    this.#models.add(...this.#vehicles);
  }

  draw({ positions, chosen, tilt }: View): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!width || !height || !this.#board) return;
    // More than 2 pixels to a point would cost a lot to draw, for a difference that is too small to see.
    const scale = Math.min(devicePixelRatio, 2);
    const [across, down] = [Math.round(width * scale), Math.round(height * scale)];
    if (this.#canvas.width !== across || this.#canvas.height !== down) this.#renderer.setSize(across, down, false);
    this.#view.frame(width / height, tilt);

    this.#positions = positions;
    this.#board.vehicles.forEach(({ vertical, line, length }, i) => {
      const [along, side] = [positions[i] + length / 2, line + 0.5];
      this.#vehicles[i].position.set(vertical ? side : along, 0, vertical ? along : side);
    });
    for (const [length, mark] of this.#outlines) {
      mark.visible = chosen !== null && this.#board.vehicles[chosen].length === length;
      if (!mark.visible) continue;
      mark.position.copy(this.#vehicles[chosen!].position);
      mark.rotation.copy(this.#vehicles[chosen!].rotation);
    }
    this.#renderer.render(this.#scene, this.#view.camera);
  }

  /** Finds the vehicle under a pointer. */
  vehicleAt(pointer: PointerEvent): number | null {
    return this.#board && this.#view.vehicleAt(this.#onScreen(pointer), this.#board.vehicles, this.#positions);
  }

  /** Finds the place on the board under a pointer. */
  placeAt(pointer: PointerEvent): { x: number; z: number } | null {
    return this.#view.placeAt(this.#onScreen(pointer));
  }

  #onScreen({ clientX, clientY }: PointerEvent): { x: number; y: number } {
    const { left, top, width, height } = this.#canvas.getBoundingClientRect();
    return { x: (clientX - left) / width * 2 - 1, y: 1 - (clientY - top) / height * 2 };
  }
}

/** A white outline on the road, which marks the vehicle that was chosen from the keyboard. */
function outline(length: number): Mesh {
  const draw = <T extends Path>(path: T, inset: number, radius: number) => {
    const [x, y] = [length / 2 - inset - radius, 0.5 - inset - radius];
    path.moveTo(-x, -y - radius);
    path.absarc(x, -y, radius, -Math.PI / 2, 0);
    path.absarc(x, y, radius, 0, Math.PI / 2);
    path.absarc(-x, y, radius, Math.PI / 2, Math.PI);
    path.absarc(-x, -y, radius, Math.PI, Math.PI * 1.5);
    return path;
  };
  const shape = draw(new Shape(), 0.01, 0.14);
  shape.holes.push(draw(new Path(), 0.06, 0.1));
  return new Mesh(new ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, 0.004, 0), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
}
