import {
  CapsuleGeometry, CatmullRomCurve3, Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, TubeGeometry,
  Vector2, Vector3, BoxGeometry, type BufferGeometry, type MeshPhysicalMaterialParameters, type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Kind } from '../engine/board.ts';
import { shades, type Paint } from './colours.ts';
import { bonnet, loft, post, rod, surround, type Outline } from './shapes.ts';

// Every model is built from code, in units of 1 cell, with its front towards +x and the road at y = 0.

// --- Materials --------------------------------------------------------------------------------------------------

const SHARED = {
  glass: { color: '#223746', roughness: 0.08, metalness: 0.3 },
  screen: { color: '#cdefff', roughness: 0.05, transparent: true, opacity: 0.55 },
  tyre: { color: '#2a2d32', roughness: 0.9, clearcoat: 0 },
  chrome: { color: '#eef2f6', metalness: 1, roughness: 0.14 },
  lamp: { color: '#fffbe8', emissive: '#fff1c0', emissiveIntensity: 0.35 },
  tail: { color: '#e2354a', emissive: '#c01028', emissiveIntensity: 0.3 },
  leather: { color: '#a02c44', roughness: 0.55, clearcoat: 0.2 },
  fabric: { color: '#4b2a33', roughness: 0.9, clearcoat: 0 },
  cone: { color: '#ff5c06', roughness: 0.5 },
  handle: { color: '#dc4a00', roughness: 0.5 },
  battery: { color: '#ffd012', roughness: 0.5 },
} satisfies Record<string, MeshPhysicalMaterialParameters>;

/** A material that every model shares, or 1 of the 3 shades that a vehicle is painted in. */
type Finish = keyof typeof SHARED | keyof typeof REFLECTIVE | keyof Paint;

/** The cabrio's metallic gold. Bare metal has no colour beyond its reflections, so the scenery gives it surroundings to reflect. */
export const gold = new MeshPhysicalMaterial({ color: '#ebba30', metalness: 1, roughness: 0.11, clearcoat: 0.3, clearcoatRoughness: 0.04 });

/** The reflective parts of a cone: the white bands around it, and the lens of its lamp. */
const REFLECTIVE = {
  band: new MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
  beacon: new MeshPhysicalMaterial({ color: '#f08000', emissive: '#e85a00', emissiveIntensity: 0.2, roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
};

/** Covers everything reflective in a texture. Nothing else has one, and it can only be drawn once there is a page. */
export function cover(sheeting: Texture): void {
  for (const material of Object.values(REFLECTIVE)) material.map = sheeting;
}

const materials = new Map<string, MeshPhysicalMaterial>();

/** Finds the material for a finish. Without any paint, bodywork is gold and its trim is dark fabric. */
function materialFor(finish: Finish, paint: Paint | null): MeshPhysicalMaterial {
  if (finish in REFLECTIVE) return REFLECTIVE[finish as keyof typeof REFLECTIVE];
  if (!paint && (finish === 'base' || finish === 'light')) return gold;
  const name = !paint && finish === 'dark' ? 'fabric' : finish;
  const options: MeshPhysicalMaterialParameters = name in SHARED ? SHARED[name as keyof typeof SHARED] : { color: paint![name as keyof Paint] };
  const key = JSON.stringify(options);
  let material = materials.get(key);
  if (!material) {
    material = new MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25, ...options });
    materials.set(key, material);
  }
  return material;
}

// --- Parts ------------------------------------------------------------------------------------------------------

/** An outline at a height. `nose` is half of the width at the front, where that differs. */
type Layer = readonly [y: number, rear: number, front: number, half: number, radius: number, nose?: number];

/** Collects the parts of a model, and then joins those that share a material, so that each material is drawn only once. */
class Builder {
  readonly #parts = new Map<Finish, BufferGeometry[]>();

  add(finish: Finish, geometry: BufferGeometry, x = 0, y = 0, z = 0): void {
    const part = (geometry.index ? geometry.toNonIndexed() : geometry).translate(x, y, z);
    // Joining needs every part to hold the same kinds of data, and only reflective parts have a texture.
    if (!(finish in REFLECTIVE)) part.deleteAttribute('uv');
    this.#parts.set(finish, [...this.#parts.get(finish) ?? [], part]);
  }

  finish(paint: Paint | null): Group {
    const group = new Group();
    const byMaterial = Map.groupBy(this.#parts, ([finish]) => materialFor(finish, paint));
    for (const [material, parts] of byMaterial) {
      const mesh = new Mesh(mergeGeometries(parts.flatMap(([, geometries]) => geometries)), material);
      mesh.name = parts.map(([finish]) => finish).join(' ');
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  /** A solid with a flat top, whose shape changes with its height. */
  solid(finish: Finish, layers: readonly Layer[], z = 0): void {
    this.add(finish, loft(layers.map(([y, rear, front, half, radius, nose]) => ({ y, rear, front, half, radius, nose }))), 0, 0, z);
  }

  /** A box with rounded corners and slightly softened top edges. */
  block(finish: Finish, [rear, front]: readonly [number, number], half: number, [bottom, top]: readonly [number, number], radius = 0.04, z = 0): void {
    const r = Math.min(radius, half * 0.95, (front - rear) * 0.48);
    const edge = Math.min(0.02, r * 0.6);
    this.solid(finish, [[bottom, rear, front, half, r], [top - edge, rear, front, half, r], [top, rear + edge, front - edge, half - edge, r - edge * 0.9]], z);
  }

  ball(finish: Finish, [x, y, z]: readonly [number, number, number], [length, height, width]: readonly [number, number, number]): void {
    this.add(finish, new SphereGeometry(1, 28, 16).scale(length, height, width), x, y, z);
  }

  wheels(axles: readonly number[], radius: number, z: number): void {
    for (const x of axles) for (const side of SIDES) this.add('tyre', post(radius, 0.12).rotateX(Math.PI / 2), x, radius, side * z);
  }

  /** Headlamps and tail lamps. */
  lights(front: number, rear: number, y: number, z: number): void {
    for (const side of SIDES) {
      this.ball('lamp', [front, y, side * z], [0.055, 0.05, 0.07]);
      this.block('tail', [rear, rear + 0.06], 0.06, [y - 0.05, y + 0.05], 0.015, side * z);
    }
  }

  /** Windows all round, and the roof on top of them. `rake` and `slope` are how far the front and rear windows lean in. */
  cabin([rear, front]: readonly [number, number], half: number, y: number, height: number, rake: number, slope: number, roof: Finish = 'light'): void {
    const top = y + height;
    this.solid('glass', [[y, rear, front, half, 0.09], [top, rear + slope, front - rake, half - 0.05, 0.0765]]);
    this.solid(roof, [
      [top - 0.01, rear + slope - 0.02, front - rake + 0.02, half - 0.035, 0.09],
      [top + 0.025, rear + slope - 0.01, front - rake + 0.01, half - 0.04, 0.09],
      [top + 0.045, rear + slope + 0.03, front - rake - 0.03, half - 0.075, 0.0675],
    ]);
  }
}

const SIDES = [-1, 1];

// --- The cabrio and the cars ------------------------------------------------------------------------------------

/** Wheels, sills, bodywork, lamps, and mirrors. An `open` body stops at the sills, to make room for a cockpit. */
function body(b: Builder, open = false): void {
  b.wheels([-0.53, 0.52], 0.15, 0.325);
  b.solid('dark', [[0.07, -0.83, 0.83, 0.33, 0.13, 0.31], [0.17, -0.88, 0.88, 0.365, 0.17, 0.34], [0.19, -0.86, 0.86, 0.36, 0.17, 0.33]]);
  const sills: Layer = [0.17, -0.86, 0.86, 0.365, 0.19, 0.335];
  b.solid('base', open
    ? [sills, [0.205, -0.86, 0.86, 0.37, 0.2, 0.335]]
    : [sills, [0.27, -0.86, 0.85, 0.37, 0.2, 0.335], [0.325, -0.84, 0.82, 0.355, 0.2, 0.31], [0.35, -0.8, 0.76, 0.32, 0.18, 0.27]]);
  b.lights(0.79, -0.87, 0.28, 0.22);
  for (const side of SIDES) b.ball(open ? 'base' : 'dark', [0.24, 0.38, side * 0.385], [0.045, 0.035, 0.05]);
}

const bonnetPanel = (b: Builder) => b.block('light', [0.42, 0.72], 0.13, [0.34, 0.362], 0.05);

function cabrio(b: Builder): void {
  const outer: Outline = { rear: -0.82, front: 0.81, half: 0.33, nose: 0.295, radius: 0.19 };
  const cockpit: Outline = { rear: -0.52, front: 0.26, half: 0.285, radius: 0.08 };
  const { panel, gap } = bonnet(outer, cockpit.front, 0.3705, 0.045);
  body(b, true);
  b.add('base', surround(outer, cockpit, 0.21, 0.16, 0.04));
  b.add('base', panel);
  b.add('fabric', gap);
  // The floor, 2 front seats, a rear bench, and the roof folded behind it.
  b.block('fabric', [cockpit.rear - 0.02, cockpit.front + 0.02], cockpit.half + 0.02, [0.2, 0.225], 0.05);
  for (const side of SIDES) {
    b.block('leather', [-0.2, 0.02], 0.12, [0.21, 0.31], 0.04, side * 0.1425);
    b.block('leather', [-0.26, -0.18], 0.12, [0.21, 0.45], 0.03, side * 0.1425);
  }
  b.block('leather', [-0.47, -0.34], 0.22, [0.22, 0.33], 0.04);
  b.block('fabric', [-0.68, -0.49], 0.27, [0.35, 0.43], 0.06);
  // The windscreen, its top rail, and the steering wheel.
  b.add('screen', new BoxGeometry(0.018, 0.2, 0.56).rotateZ(0.75), 0.21, 0.439);
  b.add('chrome', post(0.016, 0.58).rotateX(Math.PI / 2), 0.142, 0.513);
  b.add('fabric', new TorusGeometry(0.065, 0.013, 8, 24).rotateY(Math.PI / 2).rotateZ(0.5), 0.13, 0.395, 0.134);
}

function saloon(b: Builder): void {
  body(b);
  bonnetPanel(b);
  b.cabin([-0.56, 0.36], 0.305, 0.34, 0.17, 0.24, 0.18);
  b.block('light', [-0.8, -0.62], 0.2, [0.34, 0.362], 0.05);
}

function estate(b: Builder): void {
  body(b);
  bonnetPanel(b);
  b.cabin([-0.79, 0.34], 0.31, 0.34, 0.18, 0.22, 0.08);
  // Roof rails, with a luggage box between them.
  for (const side of SIDES) b.block('dark', [-0.66, 0.06], 0.018, [0.56, 0.6], 0.015, side * 0.2);
  b.block('base', [-0.56, -0.1], 0.12, [0.56, 0.66], 0.06);
}

function pickup(b: Builder): void {
  body(b);
  bonnetPanel(b);
  b.cabin([-0.16, 0.42], 0.3, 0.34, 0.17, 0.17, 0.06);
  // An open bed with a crate in it.
  b.add('base', surround({ rear: -0.8, front: -0.2, half: 0.32, radius: 0.06 }, { rear: -0.74, front: -0.26, half: 0.25, radius: 0.03 }, 0.33, 0.12));
  b.block('dark', [-0.78, -0.22], 0.295, [0.33, 0.36], 0.02);
  b.block('light', [-0.66, -0.36], 0.15, [0.35, 0.5], 0.03, 0.04);
}

function coupe(b: Builder): void {
  body(b);
  b.cabin([-0.56, 0.26], 0.295, 0.34, 0.12, 0.28, 0.26, 'base');
  // Twin stripes run from nose to tail, broken only by the glass.
  for (const side of SIDES) {
    b.block('light', [0.28, 0.77], 0.04, [0.335, 0.36], 0.015, side * 0.075);
    b.block('light', [-0.29, -0.03], 0.04, [0.49, 0.515], 0.015, side * 0.075);
    b.block('light', [-0.74, -0.58], 0.04, [0.335, 0.36], 0.015, side * 0.075);
  }
  // The rear wing, on 2 struts.
  for (const side of SIDES) b.block('dark', [-0.83, -0.77], 0.02, [0.33, 0.44], 0.01, side * 0.24);
  b.block('dark', [-0.89, -0.74], 0.34, [0.43, 0.465], 0.04);
}

// --- Trucks -----------------------------------------------------------------------------------------------------

/** The cab that every truck shares, along with all of its lamps and mirrors. */
function cab(b: Builder): void {
  b.solid('light', [[0.16, 0.72, 1.37, 0.375, 0.09], [0.42, 0.72, 1.38, 0.38, 0.1], [0.45, 0.73, 1.36, 0.365, 0.1]]);
  b.cabin([0.73, 1.35], 0.36, 0.44, 0.2, 0.17, 0.02);
  b.lights(1.36, -1.4, 0.3, 0.26);
  for (const side of SIDES) b.block('dark', [1.12, 1.2], 0.035, [0.46, 0.6], 0.02, side * 0.42);
}

/** A 1-piece chassis, and a cab with a roof hatch. Only the semi truck, which bends in the middle, does without it. */
function rigid(b: Builder): void {
  b.wheels([-1.02, -0.68, 0.98], 0.17, 0.335);
  b.block('dark', [-1.36, 1.36], 0.31, [0.12, 0.25], 0.05);
  cab(b);
  b.block('dark', [0.82, 1.02], 0.2, [0.67, 0.72], 0.05);
}

function tanker(b: Builder): void {
  rigid(b);
  b.add('base', new CapsuleGeometry(0.36, 1.28, 10, 28).rotateZ(Math.PI / 2), -0.37, 0.58);
  // Bands around the tank, filler caps on top, and a walkway between them.
  for (const x of [-0.98, -0.37, 0.24]) b.add('light', rod(0.368, 0.055), x, 0.58);
  for (const x of [-0.68, -0.07]) b.add('dark', post(0.11, 0.08, 0.1), x, 0.95);
  b.block('dark', [-1.2, 0.5], 0.025, [0.92, 0.95], 0.01);
}

function semi(b: Builder): void {
  // The tractor: a short chassis, with its coupling, tanks, and exhausts in view behind the cab, and an air deflector on top.
  b.wheels([0.42, 1.02], 0.17, 0.335);
  b.block('dark', [0.2, 1.36], 0.27, [0.14, 0.27], 0.05);
  cab(b);
  b.solid('base', [[0.67, 0.76, 1.16, 0.3, 0.09], [0.76, 0.76, 0.98, 0.29, 0.09], [0.82, 0.77, 0.88, 0.27, 0.05]]);
  b.add('dark', post(0.17, 0.05), 0.5, 0.29);
  for (const side of SIDES) {
    b.add('chrome', rod(0.075, 0.26), 0.72, 0.2, side * 0.32);
    b.add('chrome', post(0.032, 0.66), 0.655, 0.6, side * 0.3);
  }
  // The trailer: a tall box with ribs across its roof, and a dark frame around the doors.
  b.wheels([-1.14, -0.8], 0.17, 0.335);
  b.block('dark', [-1.36, 0.5], 0.3, [0.2, 0.32], 0.03);
  b.solid('base', [[0.3, -1.38, 0.56, 0.385, 0.07], [0.84, -1.38, 0.56, 0.385, 0.07], [0.87, -1.36, 0.54, 0.365, 0.06]]);
  b.block('light', [-1.27, 0.47], 0.3, [0.86, 0.888], 0.05);
  for (let rib = 0; rib < 6; rib++) b.block('base', [-1.06 + rib * 0.29, -1.025 + rib * 0.29], 0.3, [0.88, 0.902], 0.01);
  b.block('dark', [-1.4, -1.33], 0.375, [0.28, 0.885], 0.02);
}

function mixer(b: Builder): void {
  rigid(b);
  // A water tank in front of the drum, a support behind it, and the hopper that fills it.
  b.block('light', [0.46, 0.66], 0.31, [0.25, 0.6], 0.05);
  b.block('dark', [-1.22, -1.08], 0.2, [0.25, 0.62], 0.03);
  b.solid('dark', [[0.62, -1.38, -1.2, 0.13, 0.05], [0.9, -1.4, -1.16, 0.2, 0.06]]);

  // The drum is turned from a profile of its radius along its length, and 2 raised spirals follow the same profile.
  const profile = new CatmullRomCurve3([[0.19, -0.86], [0.23, -0.74], [0.345, -0.3], [0.375, 0.02], [0.34, 0.36], [0.2, 0.78]].map(([radius, along]) => new Vector3(radius, along, 0)))
    .getPoints(48).map(({ x, y }) => new Vector2(x, y));
  const radiusAt = (along: number) => {
    const next = Math.max(1, profile.findIndex(point => point.y >= along));
    const [p, q] = [profile[next - 1], profile[next]];
    return p.x + (q.x - p.x) * (along - p.y) / (q.y - p.y);
  };
  const place = (geometry: BufferGeometry) => geometry.rotateZ(-Math.PI / 2 - 0.09);
  b.add('base', place(new LatheGeometry([new Vector2(0, -0.8), new Vector2(0.15, -0.8), ...profile, new Vector2(0, 0.78)], 40)), -0.36, 0.63);
  for (const start of [0, Math.PI]) {
    const spiral = Array.from({ length: 60 }, (_, i) => {
      const along = -0.78 + i / 59 * 1.48;
      const angle = start + i / 59 * 7.5;
      const radius = radiusAt(along) + 0.004;
      return new Vector3(radius * Math.cos(angle), along, radius * Math.sin(angle));
    });
    b.add('light', place(new TubeGeometry(new CatmullRomCurve3(spiral), 140, 0.03, 8)), -0.36, 0.63);
  }
}

function tipper(b: Builder): void {
  rigid(b);
  b.add('base', surround({ rear: -1.36, front: 0.62, half: 0.365, radius: 0.05 }, { rear: -1.28, front: 0.54, half: 0.29, radius: 0.03 }, 0.25, 0.47));
  b.block('dark', [-1.33, 0.59], 0.335, [0.27, 0.5], 0.02);
  // Rubble in 3 rows, with the middle one heaped higher. Sizes and angles vary without being random, so every tipper matches.
  for (let i = 0; i < 26; i++) {
    const row = Math.floor(i / 9) - 1;
    const rock = new IcosahedronGeometry(0.1 + i * 7 % 5 * 0.012, 0).rotateZ(i * 3).rotateY(i * 2).rotateX(i);
    b.add(i % 4 ? 'light' : 'base', rock, -1.12 + i % 9 * 0.19, row ? 0.54 : 0.6, row * 0.17);
  }
}

/** A cone in the style of a traffic drum: striped, on a rubber base, with a handle and a warning lamp on top. */
function trafficCone(b: Builder): void {
  /** Adds a surface that is round when seen from above, from its bottom edge to its top. Its texture repeats `tiles` times around it and up it. */
  const round = (finish: Finish, edge: readonly (readonly [radius: number, y: number])[], tiles: readonly [number, number] = [1, 1]) => {
    const surface = new LatheGeometry(edge.map(([radius, y]) => new Vector2(radius, y)), 56);
    const { uv } = surface.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tiles[0], uv.getY(i) * tiles[1]);
    b.add(finish, surface);
  };
  round('tyre', [[0.41, 0], [0.42, 0.012], [0.415, 0.03], [0.33, 0.05], [0.3, 0.055]]);
  round('cone', [[0.315, 0.05], [0.32, 0.065], [0.312, 0.085], [0.302, 0.095], [0.297, 0.18], [0.29, 0.186]]);
  // The white bands do most of the narrowing, so that they also show from straight above.
  const band = (edge: Parameters<typeof round>[1]) => round('band', edge, [18, 1.5]);
  band([[0.287, 0.184], [0.247, 0.29]]);
  round('cone', [[0.246, 0.284], [0.254, 0.288], [0.254, 0.296], [0.246, 0.302], [0.242, 0.38], [0.236, 0.386]]);
  band([[0.232, 0.384], [0.192, 0.49]]);
  round('cone', [[0.191, 0.484], [0.199, 0.488], [0.199, 0.496], [0.191, 0.502], [0.187, 0.565], [0.178, 0.579], [0.162, 0.585], [0, 0.585]]);

  // The handle is a flat bar from edge to edge. It is the top half of a slab with a long hole, which stands sunk into the drum.
  const handle = surround({ rear: -0.165, front: 0.165, half: 0.048, radius: 0.03 }, { rear: -0.138, front: 0.138, half: 0.037, radius: 0.02 }, -0.029, 0.058, 0.006);
  b.add('handle', handle.rotateX(Math.PI / 2), 0, 0.585);
  // The lamp stands upright on its battery, just clear of the handle, and its lens bulges on both sides.
  const [along, beside] = [-0.055, 0.074];
  b.block('battery', [along - 0.065, along + 0.065], 0.036, [0.575, 0.645], 0.025, beside);
  const lens = new SphereGeometry(1, 32, 16).scale(0.092, 0.092, 0.04);
  // The texture goes straight through the lens from front to back, with its diamonds as large as those on the bands.
  const { position, uv } = lens.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 0.09, position.getY(i) / 0.075);
  b.add('beacon', lens, along, 0.74, beside);
  b.add('battery', new TorusGeometry(0.09, 0.013, 10, 40), along, 0.74, beside);
}

// --- Models -----------------------------------------------------------------------------------------------------

interface Variant {
  name: string;
  build: (builder: Builder) => void;
}

export const VARIANTS: Readonly<Record<Kind | 'cone', readonly Variant[]>> = {
  cabrio: [{ name: 'cabrio', build: cabrio }],
  car: [{ name: 'saloon', build: saloon }, { name: 'estate', build: estate }, { name: 'pickup', build: pickup }, { name: 'coupé', build: coupe }],
  truck: [{ name: 'tanker', build: tanker }, { name: 'semi truck', build: semi }, { name: 'cement mixer', build: mixer }, { name: 'tipper', build: tipper }],
  cone: [{ name: 'cone', build: trafficCone }],
};

const models = new Map<string, Group>();

/** Returns a new copy of a model, painted in a colour from the sequence, or in gold when `colour` is `null`. Copies share their geometry. */
export function buildModel(kind: Kind | 'cone', variant: number, colour: number | null): Group {
  const key = `${kind} ${variant} ${colour}`;
  let model = models.get(key);
  if (!model) {
    const builder = new Builder();
    VARIANTS[kind][variant].build(builder);
    model = builder.finish(colour === null ? null : shades(colour));
    models.set(key, model);
  }
  return model.clone();
}
