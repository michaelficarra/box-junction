import {
  type BufferGeometry, Color, DirectionalLight, Group, HemisphereLight, type Material, Mesh, MeshBasicMaterial, NeutralToneMapping, Path, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Shape, ShapeGeometry, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { CELLS, SIZE, type Board } from '../engine/board.ts';
import type { Look } from './appearance.ts';
import { BoardCamera, type Area } from './camera.ts';
import { lightFor } from './colours.ts';
import { buildCone, cover } from './cone.ts';
import { Shine } from './gold.ts';
import { buildVehicle, putOnBoard, type Spot } from './models.ts';
import { asphalt, barriers, markings, ribs, sheeting, sky, SUN } from './scenery.ts';

/** Where a pointer is in the window. */
export type Pointer = Pick<PointerEvent, 'clientX' | 'clientY'>;

/** What to draw, apart from the level itself. */
export interface View {
  /** Where each vehicle is. A vehicle that is on the move can be part of the way between 2 cells. */
  positions: readonly number[];
  /** The cells to mark with an outline, if any. */
  chosen: Spot | null;
  /** The cells to light up because something would land there, and what that is: 1 of the vehicles, or after those, of the cones. */
  landing: { part: number; spot: Spot } | null;
  /** A vehicle or cone that is held above the road, and the place that its middle is over. */
  lifted: { part: number; x: number; z: number } | null;
  /** The cells to hatch, because something cannot go there. */
  hatched: ReadonlySet<number>;
  /** The part of the canvas that the board has to fit in. */
  clear: Area;
  /** How far the view leans away from straight down, in radians. */
  tilt: number;
  /** How far the board is turned anticlockwise, in quarter turns. */
  turn: number;
}

/** How far above the road something is held, in cells. */
const LIFT = 0.35;
/** The colour of the light that marks where a cone would land. */
const CONE_LIGHT = '#ffac77';

/** Returns the cell that a cone takes up. */
const coneSpot = (cell: number): Spot => ({ vertical: false, line: Math.floor(cell / SIZE), length: 1, position: cell % SIZE });

/** Draws the board onto a canvas, and finds what is under a pointer. */
export class Stage {
  readonly #canvas: HTMLCanvasElement;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #view = new BoardCamera();
  readonly #barriers: Group;
  /** The cones and vehicles of the current level. */
  readonly #models = new Group();
  /** The marks on the road, by how many cells they cover. */
  readonly #outlines = new Map([1, 2, 3].map(length => [length, outline(length)]));
  readonly #lights = new Map([1, 2, 3].map(length => [length, landingLight(length)]));
  /** The hatching over each cell. */
  readonly #hatching = Array.from({ length: CELLS }, (_, cell) => hatching(cell));
  readonly #shine: Shine;
  /** Everything that only the player sees: the marks on the road, and the glints on the cabrio. */
  readonly #marks = new Group();
  /** Somewhere to draw the scene when only its shadows matter, and a camera for that, which has nothing in view. */
  readonly #nowhere = { target: new WebGLRenderTarget(1, 1), camera: new PerspectiveCamera(1, 1, 0.1, 1).translateY(-9) };
  /** Whether anything has moved since the shadows and reflections were drawn, which stay the same until then. */
  #moved = true;
  #vehicles: Group[] = [];
  #cones: Group[] = [];
  /** The colour of the light that marks where each vehicle would land. */
  #lightColours: string[] = [];
  #board: Board | null = null;
  #positions: readonly number[] = [];
  #lifted: View['lifted'] = null;

  /** Throws if the browser cannot draw in 3D. */
  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
    const renderer = this.#renderer = new WebGLRenderer({ canvas, antialias: true });
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.#shine = new Shine(renderer);
    this.#marks.add(...this.#outlines.values(), ...this.#lights.values(), ...this.#hatching, this.#shine.glints);

    const diamonds = sheeting();
    cover(diamonds);
    this.#barriers = barriers({ steel: ribs(), sheeting: diamonds });
    this.#scene.environmentIntensity = 0.62;
    this.restore();
    const sun = new DirectionalLight('#fff4e2', 2.5);
    sun.position.copy(SUN.from);
    sun.target.position.copy(SUN.at);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 5;
    this.#scene.add(sun, sun.target, new HemisphereLight('#eaf3ff', '#8d8a80', 0.75), this.#barriers, asphalt(), markings(), this.#models, this.#marks);
  }

  /** Prepares everything that is kept in graphics memory, which the browser can take away while the page is in the background. */
  restore(): void {
    this.#scene.environment = sky(this.#renderer);
    this.#shine.restore();
    this.#moved = true;
  }

  /** Puts cones and vehicles on the board, given how each vehicle looks, and which way each cone faces. */
  show(board: Board, looks: readonly Look[], turns: readonly number[]): void {
    this.#board = board;
    this.#models.clear();
    this.#cones = turns.map(turn => {
      const cone = buildCone();
      cone.rotation.y = turn;
      return cone;
    });
    this.#vehicles = board.vehicles.map(({ kind, vertical }, i) => {
      const { variant, colour, reversed } = looks[i];
      const model = buildVehicle(kind, variant, colour);
      model.rotation.y = (vertical ? -Math.PI / 2 : 0) + (reversed ? Math.PI : 0);
      return model;
    });
    this.#models.add(...this.#cones, ...this.#vehicles);
    this.#lightColours = looks.map(({ colour }) => lightFor(colour));
    this.#moved = true;
    // Each finish needs a program for the screen, and another for the reflections. Browsers can prepare them all at once, as
    // long as they hear about every one before the first is used.
    this.#shine.prepare(this.#scene, this.#view.camera, [this.#marks]);
    this.#renderer.compile(this.#scene, this.#view.camera);
  }

  draw({ positions, chosen, landing, lifted, hatched, clear, tilt, turn }: View): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!width || !height || !clear.width || !clear.height || !this.#board) return;
    // More than 2 pixels to a point would cost a lot to draw, for a difference that is too small to see.
    const scale = Math.min(devicePixelRatio, 2);
    const [across, down] = [Math.round(width * scale), Math.round(height * scale)];
    if (this.#canvas.width !== across || this.#canvas.height !== down) this.#renderer.setSize(across, down, false);
    this.#view.frame(clear, { width, height }, tilt, turn);

    this.#moved ||= positions.some((position, i) => position !== this.#positions[i]) || lifted?.part !== this.#lifted?.part || lifted?.x !== this.#lifted?.x || lifted?.z !== this.#lifted?.z;
    [this.#positions, this.#lifted] = [positions, lifted];
    const [models, spots] = [this.#parts, this.#spots];
    models.forEach((model, i) => putOnBoard(model, spots[i]));
    if (lifted) models[lifted.part].position.set(lifted.x, LIFT, lifted.z);
    const mark = (marks: ReadonlyMap<number, Mesh>, spot: Spot | null) => {
      for (const [length, mesh] of marks) {
        mesh.visible = spot?.length === length;
        if (!mesh.visible) continue;
        putOnBoard(mesh, spot!);
        mesh.rotation.y = spot!.vertical ? -Math.PI / 2 : 0;
      }
    };
    mark(this.#outlines, chosen);
    mark(this.#lights, landing?.spot ?? null);
    if (landing) (this.#lights.get(landing.spot.length)!.material.uniforms.colour.value as Color).set(this.#lightColours[landing.part] ?? CONE_LIGHT);
    this.#hatching.forEach((mesh, cell) => { mesh.visible = hatched.has(cell); });
    const cabrio = this.#vehicles[this.#board.vehicles.findIndex(({ kind }) => kind === 'cabrio')];
    if (this.#moved) this.#look(cabrio);
    this.#shine.twinkle(cabrio, this.#view.camera);
    this.#renderer.render(this.#scene, this.#view.camera);
  }

  /** Brings the shadows up to date, and then the cabrio's reflections, which have those shadows in them. */
  #look(cabrio: Group): void {
    // Shadows are only drawn along with the scene.
    this.#renderer.shadowMap.needsUpdate = true;
    this.#renderer.setRenderTarget(this.#nowhere.target);
    this.#renderer.render(this.#scene, this.#nowhere.camera);
    this.#renderer.setRenderTarget(null);
    this.#shine.look(this.#scene, cabrio, [this.#marks]);
    this.#moved = false;
  }

  /** The models of the vehicles, and then of the cones. */
  get #parts(): Group[] { return [...this.#vehicles, ...this.#cones]; }
  /** The cells that each of them takes up. */
  get #spots(): Spot[] {
    const { vehicles, cones } = this.#board!;
    return [...vehicles.map(({ vertical, line, length }, i) => ({ vertical, line, length, position: this.#positions[i] })), ...cones.map(coneSpot)];
  }

  /** Finds the vehicle under a pointer, whatever cones are in front of it. */
  vehicleAt(pointer: Pointer): number | null {
    return this.#board && this.#view.partAt(this.#onScreen(pointer), this.#vehicles, this.#spots.slice(0, this.#vehicles.length));
  }

  /** Finds the vehicle or cone under a pointer. The cones are counted after the vehicles. */
  partAt(pointer: Pointer): number | null {
    return this.#board && this.#view.partAt(this.#onScreen(pointer), this.#parts, this.#spots);
  }

  /** Finds the place on the board under a pointer that has hold of a vehicle. */
  placeAt(pointer: Pointer): { x: number; z: number } | null {
    return this.#view.placeAt(this.#onScreen(pointer));
  }

  /** Finds the place on the road under a pointer. */
  roadAt(pointer: Pointer): { x: number; z: number } | null {
    return this.#view.roadAt(this.#onScreen(pointer));
  }

  /** Finds where a place on the road is on the canvas, in pixels from its top left corner. */
  onCanvas(x: number, z: number): { x: number; y: number } {
    const { clientWidth, clientHeight } = this.#canvas;
    const { x: across, y: up } = this.#view.onScreen(x, z);
    return { x: (1 + across) / 2 * clientWidth, y: (1 - up) / 2 * clientHeight };
  }

  /** Whether a pointer is on the barriers around the board, or outside them. */
  isOutside(pointer: Pointer): boolean {
    return this.#view.isOutside(this.#onScreen(pointer), this.#barriers);
  }

  /** Finds how far around the middle of the board a pointer is, in quarter turns anticlockwise from the direction of the exit. */
  angleAt(pointer: Pointer): number | null {
    return this.#view.angleAt(this.#onScreen(pointer));
  }

  #onScreen({ clientX, clientY }: Pointer): { x: number; y: number } {
    const { left, top, width, height } = this.#canvas.getBoundingClientRect();
    return { x: (clientX - left) / width * 2 - 1, y: 1 - (clientY - top) / height * 2 };
  }
}

/** Lays a flat mark on the road, just above the lines that are painted there. */
const lay = <Surface extends Material>(shape: BufferGeometry, material: Surface) => new Mesh(shape.rotateX(-Math.PI / 2).translate(0, 0.004, 0), material);

/** A white outline, which marks the vehicle that was chosen from the keyboard. */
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
  return lay(new ShapeGeometry(shape), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
}

/** The light on the road that marks where a vehicle would land: a bright rim, around a fainter glow. */
function landingLight(length: number): Mesh<BufferGeometry, ShaderMaterial> {
  // The inset leaves room for the light to fade out before it reaches the crosses and dashes along the edges of the cells.
  const [inset, radius, rim, glow] = [0.09, 0.14, 0.52, 0.16];
  return lay(new PlaneGeometry(length, 1), new ShaderMaterial({
    transparent: true,
    uniforms: { core: { value: new Vector2(length / 2 - inset - radius, 0.5 - inset - radius) }, colour: { value: new Color() } },
    vertexShader: 'varying vec2 place; void main() { place = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // A rounded rectangle is everything within `radius` of the smaller, sharp one at its core.
    fragmentShader: `
      uniform vec2 core;
      uniform vec3 colour;
      varying vec2 place;
      void main() {
        vec2 beyond = abs(place) - core;
        float inside = ${radius} - length(max(beyond, 0.0)) - min(max(beyond.x, beyond.y), 0.0);
        float rim = ${rim} * min(1.0, 1.5 * exp(inside < 0.0 ? 30.0 * inside : -14.0 * inside));
        float glow = ${glow} * smoothstep(0.0, 0.06, inside);
        gl_FragColor = vec4(colour, rim + glow * (1.0 - rim));
        #include <colorspace_fragment>
      }`,
  }));
}

/** Red stripes over a cell where something cannot go. */
function hatching(cell: number): Mesh {
  const mesh = lay(new PlaneGeometry(1, 1), new ShaderMaterial({
    transparent: true,
    // The stripes go by the place on the board, so they carry on from 1 cell to the next.
    vertexShader: 'varying vec2 place; void main() { vec4 world = modelMatrix * vec4(position, 1.0); place = world.xz; gl_Position = projectionMatrix * viewMatrix * world; }',
    fragmentShader: `
      varying vec2 place;
      void main() {
        float stripe = smoothstep(0.42, 0.5, abs(fract((place.x + place.y) * 4.0) - 0.5) + 0.2);
        gl_FragColor = vec4(1.0, 0.36, 0.3, 0.16 + 0.5 * stripe);
        #include <colorspace_fragment>
      }`,
  }));
  putOnBoard(mesh, coneSpot(cell));
  return mesh;
}
