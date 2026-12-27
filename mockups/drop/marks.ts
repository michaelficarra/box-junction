import {
  AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, type Material, Mesh, MeshBasicMaterial,
  PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector3, type MeshPhysicalMaterial, type Object3D,
} from 'three';
import { buildCone } from '../../src/render/cone.ts';

// The different ways to show where a vehicle would land. All of them are in the vehicle's own space, with its front at +x.

/** The vehicle that is being dragged. */
export interface Dragged {
  /** How many cells it takes up. */
  length: number;
  /** Its body colour, a lighter shade of it, and one that is as strong but bright enough to stand out on the road. */
  base: string;
  light: string;
  bright: string;
  /** A fresh copy of its model. */
  model: () => Object3D;
}

/** Where things are at 1 moment, in cells from where the vehicle would land, and in seconds. */
export interface Moment { time: number; vehicle: number; low: number; high: number }

export interface Mark { object: Object3D; update?: (moment: Moment) => void }

export interface Option {
  id: string;
  name: string;
  /** What it looks like, in a few words. */
  note: string;
  make?: (dragged: Dragged) => Mark;
  /** Whether this came after the first round, so that its number follows all of those. */
  added?: boolean;
  /** What to show of the vehicle itself, if not all of it wherever the pointer drags it: it can jump to where it would land, or be out of sight. */
  shows?: 'landing' | 'nothing';
}

const WHITE = '#ffffff';
const PAINT = '#ffc91f';

/** Returns a colour as a shader needs it, without any conversion, because these marks have no light on them. */
const plain = (hex: string) => new Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));

/**
 * Lays a mark flat on the road. `paint` is the body of a shader function that returns a colour and an opacity. It gets `p`,
 * the place in cells from the middle of the landing cells, and `d`, the distance from their edge, which is negative inside.
 * `reach` is how far the mark can go beyond the landing cells.
 */
function flat({ length }: Dragged, colour: string, paint: string, reach = 0, along = reach): Mark {
  const uniforms = {
    half_: { value: new Vector2(length / 2, 0.5) }, colour: { value: plain(colour) },
    time: { value: 0 }, vehicle: { value: 0 }, low: { value: 0 }, high: { value: 0 },
  };
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: 'varying vec2 place; void main() { place = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec2 half_; uniform vec3 colour; uniform float time, vehicle, low, high;
      varying vec2 place;
      float box(vec2 p, vec2 size, float radius) { vec2 q = abs(p) - size + radius; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius; }
      float under(float value, float limit) { float soft = fwidth(value); return 1.0 - smoothstep(limit - soft, limit + soft, value); }
      float line(float distance, float width) { return under(abs(distance), width / 2.0); }
      vec4 mark(vec2 p, float d) { ${paint} }
      void main() { gl_FragColor = mark(place, box(place, half_ - 0.03, 0.18)); }`,
  });
  const object = new Mesh(new PlaneGeometry(length + 2 * along, 1 + 2 * reach).rotateX(-Math.PI / 2).translate(0, 0.006, 0), material);
  return { object, update: moment => { for (const [name, value] of Object.entries(moment)) uniforms[name as keyof Moment].value = value; } };
}

/** Puts several marks together. */
function together(...marks: Mark[]): Mark {
  return { object: new Group().add(...marks.map(({ object }) => object)), update: moment => { for (const { update } of marks) update?.(moment); } };
}

/**
 * Makes a copy of the vehicle that can be seen through, without showing the parts that are inside it. Its size is never
 * exactly the vehicle's own, because their surfaces would flicker wherever they met.
 */
function ghost({ model }: Dragged, look: (material: MeshPhysicalMaterial) => Material, size = 0.985): Mark {
  const [solid, seen] = [model(), model()];
  solid.traverse(part => { if (part instanceof Mesh) Object.assign(part, { material: new MeshBasicMaterial({ colorWrite: false, transparent: true }), castShadow: false, renderOrder: 1 }); });
  seen.traverse(part => { if (part instanceof Mesh) Object.assign(part, { material: look(part.material as MeshPhysicalMaterial), castShadow: false, renderOrder: 2 }); });
  const object = new Group().add(solid, seen);
  object.scale.setScalar(size);
  return { object };
}
const faded = (opacity: number) => (material: MeshPhysicalMaterial) => Object.assign(material.clone(), { transparent: true, opacity: opacity * material.opacity, depthWrite: false });

/** Makes a copy of the vehicle out of blue light, with bright edges, and lines that run through it. */
function hologram(dragged: Dragged): Mark {
  const time = { value: 0 };
  const light = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time },
    vertexShader: 'varying vec3 facing; varying vec3 at; void main() { facing = normalMatrix * normal; at = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float time; varying vec3 facing; varying vec3 at; void main() { float edge = 1.0 - abs(normalize(facing).z); float scan = 0.75 + 0.25 * sin((at.x + at.z) * 70.0 - time * 7.0); gl_FragColor = vec4(vec3(0.35, 0.85, 1.0), (0.22 + 1.1 * edge) * scan); }',
  });
  return { ...ghost(dragged, () => light), update: moment => { time.value = moment.time; } };
}

/** Keeps a copy of the vehicle under the pointer, instead of where it would land. */
function carried({ object, update }: Mark): Mark {
  return { object: new Group().add(object), update: moment => { object.position.x = moment.vehicle; update?.(moment); } };
}

/** Walks around the edge of the landing cells, and returns places that are the same distance apart. */
function around(length: number, spacing: number, inset = 0): [x: number, z: number][] {
  const [x, z] = [length / 2 - inset, 0.5 - inset];
  const side = (from: [number, number], to: [number, number]) => {
    const count = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / spacing);
    return Array.from({ length: count }, (_, i): [number, number] => [from[0] + (to[0] - from[0]) * i / count, from[1] + (to[1] - from[1]) * i / count]);
  };
  return [...side([-x, -z], [x, -z]), ...side([x, -z], [x, z]), ...side([x, z], [-x, z]), ...side([-x, z], [-x, -z])];
}

// The shapes that come in both white and the vehicle's colour. All of them are far enough inside the landing cells to leave
// the crosses and yellow dashes on the edges alone.

/** A line of light, which fades faster on the outside, so that hardly any of it reaches the crosses. */
const rim = (strength: number, core: number) => `
  float e = box(p, half_ - 0.09, 0.14);
  return vec4(colour, ${strength.toFixed(2)} * min(1.0, ${core.toFixed(2)} * exp(e > 0.0 ? -e * 30.0 : e * 14.0)));`;
const RIM = rim(0.55, 1);
/** Any colour is darker than white, so it needs a thicker core to look as bright. */
const STRONG_RIM = rim(0.65, 1.5);
const BRACKETS = 'vec2 q = half_ - abs(p); return vec4(colour, 0.95 * line(box(p, half_ - 0.1, 0.13), 0.055) * step(max(q.x, q.y), 0.36));';

export const GROUPS: { name: string; options: Option[] }[] = [
  { name: 'Glows', options: [
    { id: 'amber', name: 'Amber glow', note: 'The same soft patch, in the yellow of the road paint', make: dragged => flat(dragged, PAINT, 'return vec4(colour, 0.42 * smoothstep(0.0, 0.1, -d));') },
    { id: 'own', name: 'Glow in the vehicle’s colour', note: 'The same soft patch, tinted to match whatever you drag', make: dragged => flat(dragged, dragged.base, 'return vec4(colour * 1.1, 0.45 * smoothstep(0.0, 0.1, -d));') },
    { id: 'rim', name: 'Rim light', note: 'Only the edge glows, and the road shows through the middle', make: dragged => flat(dragged, WHITE, RIM) },
    { id: 'rim-own', name: 'Rim light in the vehicle’s colour', note: 'The same glowing edge, tinted to match whatever you drag', added: true, make: dragged => flat(dragged, dragged.bright, STRONG_RIM) },
    { id: 'underglow', name: 'Underglow', note: 'Neon in the vehicle’s colour that spills out past its cells', make: dragged => flat(dragged, dragged.light, 'return vec4(colour, 0.5 * (d < 0.0 ? 1.0 : exp(-d * 9.0) * (1.0 - smoothstep(0.2, 0.4, d))));', 0.4) },
    { id: 'breathing', name: 'Breathing glow', note: 'A halo that slowly swells and fades', make: dragged => flat(dragged, WHITE, 'float breath = 0.5 + 0.5 * sin(time * 4.0); return vec4(colour, (d < 0.0 ? 1.0 : exp(-d * mix(26.0, 9.0, breath)) * (1.0 - smoothstep(0.2, 0.4, d))) * mix(0.13, 0.36, breath));', 0.4) },
    { id: 'spotlight', name: 'Spotlight', note: 'A warm pool of light, as if from a street lamp', make: dragged => flat(dragged, '#ffe2a0', 'float away = length(p / (half_ + vec2(0.35, 0.3))); return vec4(colour, 0.38 * (1.0 - smoothstep(0.55, 1.0, away)));', 0.35) },
  ] },
  { name: 'Road paint', options: [
    { id: 'outline', name: 'Solid outline', note: 'A crisp white line around the landing cells', make: dragged => flat(dragged, WHITE, 'return vec4(colour, 0.95 * line(d, 0.05));', 0.05) },
    { id: 'dashes', name: 'Dashed outline', note: 'Yellow dashes, like the lines along the cabrio’s lane', make: dragged => flat(dragged, PAINT, 'float way = abs(p.x) > half_.x - 0.1 ? p.y + 0.125 : p.x + 0.125; return vec4(colour, line(d, 0.07) * step(0.4, fract(way * 4.0 + 0.2)));', 0.05) },
    { id: 'brackets', name: 'Corner brackets', note: 'A mark at each corner, like a camera’s viewfinder', make: dragged => flat(dragged, WHITE, BRACKETS) },
    { id: 'brackets-own', name: 'Corner brackets in the vehicle’s colour', note: 'The same corners, tinted to match whatever you drag', added: true, make: dragged => flat(dragged, dragged.bright, BRACKETS) },
    { id: 'bay', name: 'Parking bay', note: 'White lines at both ends that stick out past the vehicle', make: dragged => flat(dragged, WHITE, 'float ends = line(abs(p.x) - half_.x + 0.03, 0.06); float sides = line(abs(p.y) - 0.5, 0.05) * step(half_.x - 0.3, abs(p.x)) * step(abs(p.x), half_.x + 0.12); return vec4(colour, 0.95 * max(ends * step(abs(p.y), 0.52), sides));', 0.13) },
    { id: 'hatch', name: 'Box junction', note: 'The yellow criss-cross that the game is named after', make: dragged => flat(dragged, PAINT, 'vec2 q = vec2(p.x + p.y, p.x - p.y) * 2.0; float weave = max(line(abs(fract(q.x) - 0.5) - 0.5, 0.17), line(abs(fract(q.y) - 0.5) - 0.5, 0.17)); return vec4(colour, 0.95 * max(weave * step(d, 0.0), line(d, 0.07)));', 0.05) },
    { id: 'stops', name: 'Stop lines', note: 'A thick bar at each end, and nothing along the sides', make: dragged => flat(dragged, WHITE, 'return vec4(colour, 0.95 * step(abs(p.y), 0.46) * under(abs(abs(p.x) - half_.x + 0.05), 0.05));', 0) },
    { id: 'chevrons', name: 'Chevrons', note: 'Arrows that run the way the vehicle will settle', make: dragged => flat(dragged, PAINT, 'float way = vehicle > 0.0 ? -1.0 : 1.0; float run = fract((p.x * way - abs(p.y) * -0.45) * 3.6 - time * 1.6); float near = smoothstep(0.02, 0.12, abs(vehicle)); return vec4(colour, 0.95 * near * step(run, 0.5) * step(d, 0.0));', 0) },
    { id: 'asphalt', name: 'Fresh asphalt', note: 'The cells go darker instead of lighter', make: dragged => flat(dragged, '#15181c', 'return vec4(colour, 0.62 * under(d, 0.0));', 0) },
  ] },
  { name: 'Copies and objects', options: [
    { id: 'ghost', name: 'Ghost', note: 'A see-through copy of the vehicle, parked where it will be', make: dragged => ghost(dragged, faded(0.5)) },
    { id: 'hologram', name: 'Hologram', note: 'A copy of the vehicle made of blue light', make: dragged => hologram(dragged) },
    { id: 'stencil', name: 'Stencil', note: 'The shape of the vehicle, painted flat on the road', make: ({ model }) => {
      const shape = model();
      const paint = new MeshBasicMaterial({ color: '#e9ebea', toneMapped: false, side: DoubleSide });
      shape.traverse(part => { if (part instanceof Mesh) Object.assign(part, { material: paint, castShadow: false }); });
      shape.scale.set(1, 0.001, 1);
      shape.position.y = 0.005;
      return { object: new Group().add(shape) };
    } },
    { id: 'studs', name: 'Road studs', note: 'Small amber lights set into the road around the cells', make: dragged => {
      const stud = new SphereGeometry(0.036, 12, 8);
      const material = new MeshBasicMaterial({ color: '#ffd24a', toneMapped: false });
      const lights = new Group().add(...around(dragged.length, 0.25).map(([x, z]) => { const light = new Mesh(stud, material); light.position.set(x, 0.02, z); return light; }));
      return together({ object: lights }, flat(dragged, '#ffb52e', 'return vec4(colour, 0.5 * exp(-abs(box(p, half_, 0.0)) * 20.0));', 0.2));
    } },
    { id: 'cones', name: 'Little cones', note: 'A tiny traffic cone at each corner', make: dragged => ({
      object: new Group().add(...[-1, 1].flatMap(x => [-1, 1].map(z => { const cone = buildCone(); cone.scale.setScalar(0.27); cone.position.set(x * dragged.length / 2, 0, z * 0.5); return cone; }))),
    }) },
    { id: 'fence', name: 'Light fence', note: 'Thin walls of light, which show best with the view tilted', make: dragged => {
      const corners = around(dragged.length, 0.1, 0.01);
      const [places, heights]: number[][] = [[], []];
      corners.forEach(([x, z], i) => {
        const [nextX, nextZ] = corners[(i + 1) % corners.length];
        for (const [a, b, up] of [[x, z, 0], [nextX, nextZ, 0], [nextX, nextZ, 1], [x, z, 0], [nextX, nextZ, 1], [x, z, 1]]) { places.push(a, up * 0.55, b); heights.push(up); }
      });
      const wall = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(places, 3)).setAttribute('up', new Float32BufferAttribute(heights, 1));
      const material = new ShaderMaterial({
        transparent: true, depthWrite: false, side: DoubleSide,
        vertexShader: 'attribute float up; varying float height; void main() { height = up; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying float height; void main() { gl_FragColor = vec4(0.62, 0.9, 1.0, 0.85 * pow(1.0 - height, 1.5)); }',
      });
      return together({ object: new Mesh(wall, material) }, flat(dragged, '#9ee6ff', 'return vec4(colour, 0.95 * line(box(p, half_ - 0.01, 0.0), 0.04));', 0.05));
    } },
  ] },
  { name: 'The whole way', options: [
    { id: 'reach', name: 'Everywhere it can go', note: 'Every cell in reach lights up faintly, and the landing cells more', make: dragged => flat(dragged, WHITE, `
      float middle = (low + high) / 2.0; vec2 size = half_ + vec2((high - low) / 2.0, 0.0);
      float whole = smoothstep(0.0, 0.05, -box(p - vec2(middle, 0.0), size - 0.03, 0.18));
      return vec4(colour, max(0.15 * whole, 0.42 * smoothstep(0.0, 0.05, -d)));`, 0, 6) },
    { id: 'rails', name: 'Rails', note: 'Lines on both sides for as far as it can go, bright beside the landing cells', make: dragged => flat(dragged, WHITE, `
      float rail = line(abs(p.y) - 0.5, 0.06); float within = step(low - half_.x, p.x) * step(p.x, high + half_.x);
      float here = step(abs(p.x), half_.x); float ends = line(abs(p.x) - half_.x, 0.06) * step(abs(p.y), 0.53);
      return vec4(mix(colour, vec3(1.0, 0.79, 0.12), max(here, ends)), max(rail * within * mix(0.4, 1.0, here), ends));`, 0.06, 6) },
    { id: 'crosses', name: 'Lit crosses', note: 'The crosses at the corners of the landing cells turn yellow', make: dragged => flat(dragged, PAINT, `
      vec2 q = vec2(abs(fract(p.x - half_.x + 0.5) - 0.5), abs(abs(p.y) - 0.5));
      return vec4(colour, step(max(q.x, q.y), 0.17) * under(min(q.x, q.y), 0.032) * step(abs(p.x), half_.x + 0.18));`, 0.2) },
  ] },
  { name: 'No mark at all', options: [
    { id: 'steps', name: 'Snap', note: 'The vehicle jumps from cell to cell, so it is always where it would land', shows: 'landing' },
    { id: 'swap', name: 'Follow the ghost', note: 'A ghost follows your finger, and the real vehicle jumps from cell to cell', shows: 'landing', make: dragged => carried(ghost(dragged, faded(0.55), 1.015)) },
  ] },
  { name: 'Moving as a hologram', options: [
    { id: 'beam', name: 'Hologram, then the vehicle', note: 'A hologram follows your finger, and the solid vehicle waits where it will land', added: true, shows: 'landing', make: dragged => carried(hologram(dragged)) },
    { id: 'beam-rim', name: 'Hologram with a rim light', note: 'The vehicle is a hologram until you let go, and a rim light in its colour marks the landing cells', added: true, shows: 'nothing', make: dragged => together(flat(dragged, dragged.bright, STRONG_RIM), carried(hologram(dragged))) },
  ] },
];

/** What the game has now, for comparison. */
export const NOW: Option = { id: 'now', name: 'White glow', note: 'What the game has now', make: dragged => flat(dragged, WHITE, 'return vec4(colour, 0.32 * smoothstep(0.0, 0.1, -d));') };
