// The vehicle models: the cabrio, 4 cars, and 4 trucks. All are original and built from code, in units of 1 cell, with
// the front towards +x and y up. The cabrio and the cars are 2 cells long, and trucks are 3.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { shades } from './level.js';

// --- Geometry helpers -------------------------------------------------------------------------------------------

/** Points of a rounded rectangle seen from above, running from +x towards +z. `nose` is the half width at the front. */
function outline({ x0, x1, w, nose = w, r }) {
  const points = [], corner = 7; r = Math.min(r, w * 0.98, nose * 0.98, (x1 - x0) * 0.49);
  for (const [cx, cz, from] of [[x1 - r, nose - r, 0], [x0 + r, w - r, 90], [x0 + r, r - w, 180], [x1 - r, r - nose, 270]]) {
    for (let i = 0; i <= corner; i++) { const a = (from + 90 * i / corner) * Math.PI / 180; points.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
  }
  return points;
}

/** Joins a stack of outlines at rising heights into a solid with a flat top. */
function loft(sections) {
  const rings = sections.map(outline), n = rings[0].length, position = [], index = [];
  rings.forEach((ring, i) => ring.forEach(([x, z]) => position.push(x, sections[i].y, z)));
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; index.push(a, a + n, b, b, a + n, b + n); }
  // The cap has its own vertices, so that its edge stays crisp.
  const top = rings.at(-1), y = sections.at(-1).y, first = position.length / 3;
  position.push(top.reduce((s, p) => s + p[0], 0) / n, y, 0); top.forEach(([x, z]) => position.push(x, y, z));
  for (let j = 0; j < n; j++) index.push(first, first + 1 + (j + 1) % n, first + 1 + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** A tray or cockpit surround: a slab with a hole through it, and with edges rounded by `bevel`. */
function surround(outer, hole, y, height, bevel = 0.015) {
  const path = (Type, o) => { const p = new Type(); outline(o).forEach(([x, z], i) => (i ? p.lineTo(x, -z) : p.moveTo(x, -z))); p.closePath(); return p; };
  const shape = path(THREE.Shape, outer); shape.holes.push(path(THREE.Path, hole));
  return new THREE.ExtrudeGeometry(shape, { depth: height - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5 }).rotateX(-Math.PI / 2).translate(0, y + bevel, 0);
}
/**
 * A smooth bonnet over the front of a cockpit surround, from x = `from` to the nose. It is highest in the middle at the
 * windscreen, and levels out into the surround at every edge, so that reflections run across the join without a break.
 */
function bonnet({ x0, x1, w, nose, r }, from, y, rise) {
  const half = x => (x < x1 - r ? w + (nose - w) * (x - x0 - r) / (x1 - x0 - 2 * r) : nose - r + Math.sqrt(Math.max(0, r * r - (x - x1 + r) ** 2)));
  const height = (u, v) => y + rise * Math.cos(Math.PI / 2 * u ** 1.4) ** 2 * Math.cos(Math.PI / 2 * v) ** 2 * Math.min(1, u / 0.06), at = (u, v) => { const x = from + (x1 - from) * u; return [x, height(u, v), v * half(x)]; };
  const n = 32, position = [], index = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) position.push(...at(i / n, j / n * 2 - 1));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const panel = new THREE.BufferGeometry(); panel.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); panel.setIndex(index); panel.computeVertexNormals();
  // The gap round the panel, as [u, v] points: along 1 side, across the nose, and back along the other side.
  const gap = [[0.04, -0.8], [0.4, -0.78], [0.72, -0.73], [0.84, -0.6], [0.88, -0.3], [0.89, 0], [0.88, 0.3], [0.84, 0.6], [0.72, 0.73], [0.4, 0.78], [0.04, 0.8]].map(([u, v]) => new THREE.Vector3(...at(u, v)));
  return { panel, gap: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gap), 90, 0.0055, 6) };
}
/** A cylinder that lies along the vehicle. */
const rod = (r, length) => new THREE.CylinderGeometry(r, r, length, 32).rotateZ(Math.PI / 2);

// --- Materials --------------------------------------------------------------------------------------------------

const materials = new Map();
function material(name, options) {
  if (!materials.has(name)) materials.set(name, new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25, ...options }));
  return materials.get(name);
}
const SHARED = {
  glass: { color: '#223746', roughness: 0.08, metalness: 0.3 }, tyre: { color: '#2a2d32', roughness: 0.9, clearcoat: 0 }, chrome: { color: '#eef2f6', metalness: 1, roughness: 0.14 },
  lamp: { color: '#fffbe8', emissive: '#fff1c0', emissiveIntensity: 0.35 }, tail: { color: '#e2354a', emissive: '#c01028', emissiveIntensity: 0.3 },
  screen: { color: '#cdefff', roughness: 0.05, transparent: true, opacity: 0.55 }, leather: { color: '#a02c44', roughness: 0.55, clearcoat: 0.2 }, hood: { color: '#4b2a33', roughness: 0.9, clearcoat: 0 }, cone: { color: '#ff7a24', roughness: 0.55 }, white: { color: '#fbf6ea', roughness: 0.5 },
};
/** The cabrio's metallic gold. Bare metal has no colour of its own beyond its reflections, so scene.js gives it surroundings to reflect. */
export const gold = new THREE.MeshPhysicalMaterial({ color: '#ebba30', metalness: 1, roughness: 0.11, clearcoat: 0.3, clearcoatRoughness: 0.04 });

/** Collects the materials and mesh shorthand for 1 model. The cabrio's `base` is metallic gold. */
function kit(paint) {
  const group = new THREE.Group();
  const find = name => (SHARED[name] ? material(name, SHARED[name]) : paint ? material(paint[name], { color: paint[name] }) : name === 'dark' ? material('hood', SHARED.hood) : gold);
  const add = (geometry, name, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geometry, find(name)); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  /** A solid from rows of [y, x0, x1, half width, corner radius, half width at the nose]. */
  const solid = (name, rows, z = 0) => add(loft(rows.map(([y, x0, x1, w, r, nose = w]) => ({ y, x0, x1, w, r, nose }))), name, 0, 0, z);
  /** A box with slightly softened top edges. */
  const block = (name, x0, x1, w, y0, y1, r = 0.04, z = 0) => { r = Math.min(r, w * 0.95, (x1 - x0) * 0.48); const e = Math.min(0.02, r * 0.6); return solid(name, [[y0, x0, x1, w, r], [y1 - e, x0, x1, w, r], [y1, x0 + e, x1 - e, w - e, r - e * 0.9]], z); };
  const pair = f => { f(-1); f(1); };
  const ball = (name, x, y, z, sx, sy, sz) => add(new THREE.SphereGeometry(1, 28, 16), name, x, y, z).scale.set(sx, sy, sz);
  const wheels = (xs, r, z, width = 0.12) => { for (const x of xs) pair(side => add(new THREE.CylinderGeometry(r, r, width, 24).rotateX(Math.PI / 2), 'tyre', x, r, side * z)); };
  /** Glass between the bodywork and the roof, then the roof itself. */
  const cabin = (x0, x1, w, y, height, rake, rear, roof = 'light', r = 0.09) => {
    solid('glass', [[y, x0, x1, w, r], [y + height, x0 + rear, x1 - rake, w - 0.05, r * 0.85]]);
    solid(roof, [[y + height - 0.01, x0 + rear - 0.02, x1 - rake + 0.02, w - 0.035, r], [y + height + 0.025, x0 + rear - 0.01, x1 - rake + 0.01, w - 0.04, r], [y + height + 0.045, x0 + rear + 0.03, x1 - rake - 0.03, w - 0.075, r * 0.75]]);
  };
  /** A cockpit that opens into the body, with seats at each given x. */
  const cockpit = (outer, hole, y, height, seats, trim = 'leather') => {
    add(surround(outer, hole, y, height, 0.04), 'base'); block('hood', hole.x0 - 0.02, hole.x1 + 0.02, hole.w + 0.02, y - 0.01, y + 0.015, 0.05);
    for (const x of seats) pair(side => { const w = hole.w * 0.42, z = side * hole.w * 0.5; block(trim, x, x + 0.22, w, y, y + 0.1, 0.04, z); block(trim, x - 0.06, x + 0.02, w, y, y + 0.24, 0.03, z); });
  };
  /** A raked windscreen with a framed top edge, and the steering wheel behind it. */
  const windscreen = (x, y, height, width, frame = 'base') => {
    add(new THREE.BoxGeometry(0.018, height, width).rotateZ(0.75), 'screen', x, y + height * 0.37, 0); add(new THREE.CylinderGeometry(0.016, 0.016, width + 0.02, 8).rotateX(Math.PI / 2), frame, x - height * 0.34, y + height * 0.74, 0);
    add(new THREE.TorusGeometry(0.065, 0.013, 8, 24).rotateY(Math.PI / 2).rotateZ(0.5), 'hood', x - 0.08, y + 0.03, width * 0.24);
  };
  const lights = (front, rear, y, z, size = 1) => pair(side => { ball('lamp', front, y, side * z, 0.055 * size, 0.05 * size, 0.07 * size); block('tail', rear, rear + 0.06, 0.06 * size, y - 0.05, y + 0.05, 0.015, side * z); });
  return { group, add, solid, block, pair, ball, wheels, cabin, cockpit, windscreen, lights };
}

// --- The cabrio and the cars ------------------------------------------------------------------------------------

/** Wheels, sills, bodywork, lamps, and mirrors. The cabrio leaves the top off, to make room for its cockpit. */
function body(k, top = true) {
  k.wheels([-0.53, 0.52], 0.15, 0.325); k.solid('dark', [[0.07, -0.83, 0.83, 0.33, 0.13, 0.31], [0.17, -0.88, 0.88, 0.365, 0.17, 0.34], [0.19, -0.86, 0.86, 0.36, 0.17, 0.33]]);
  k.solid('base', top ? [[0.17, -0.86, 0.86, 0.365, 0.19, 0.335], [0.27, -0.86, 0.85, 0.37, 0.2, 0.335], [0.325, -0.84, 0.82, 0.355, 0.2, 0.31], [0.35, -0.8, 0.76, 0.32, 0.18, 0.27]] : [[0.17, -0.86, 0.86, 0.365, 0.19, 0.335], [0.205, -0.86, 0.86, 0.37, 0.2, 0.335]]);
  k.lights(0.79, -0.87, 0.28, 0.22); k.pair(side => k.ball(top ? 'dark' : 'base', 0.24, 0.38, side * 0.385, 0.045, 0.035, 0.05));
}
const bonnetPanel = k => k.block('light', 0.42, 0.72, 0.13, 0.34, 0.362, 0.05), bootPanel = k => k.block('light', -0.8, -0.62, 0.2, 0.34, 0.362, 0.05);

function roadster(k) {
  const outer = { x0: -0.82, x1: 0.81, w: 0.33, nose: 0.295, r: 0.19 }, front = bonnet(outer, 0.26, 0.3705, 0.045);
  body(k, false); k.add(front.panel, 'base'); k.add(front.gap, 'hood'); k.cockpit(outer, { x0: -0.52, x1: 0.26, w: 0.285, r: 0.08 }, 0.21, 0.16, [-0.2]);
  k.block('leather', -0.47, -0.34, 0.22, 0.22, 0.33, 0.04); k.block('hood', -0.68, -0.49, 0.27, 0.35, 0.43, 0.06); k.windscreen(0.21, 0.365, 0.2, 0.56, 'chrome');
}
function saloon(k) { body(k); bonnetPanel(k); k.cabin(-0.56, 0.36, 0.305, 0.34, 0.17, 0.24, 0.18); bootPanel(k); }
function estate(k) {
  body(k); bonnetPanel(k); k.cabin(-0.79, 0.34, 0.31, 0.34, 0.18, 0.22, 0.08);
  k.pair(side => k.block('dark', -0.66, 0.06, 0.018, 0.56, 0.6, 0.015, side * 0.2)); k.block('base', -0.56, -0.1, 0.12, 0.56, 0.66, 0.06);
}
function pickup(k) {
  body(k); bonnetPanel(k); k.cabin(-0.16, 0.42, 0.3, 0.34, 0.17, 0.17, 0.06);
  k.add(surround({ x0: -0.8, x1: -0.2, w: 0.32, r: 0.06 }, { x0: -0.74, x1: -0.26, w: 0.25, r: 0.03 }, 0.33, 0.12), 'base'); k.block('dark', -0.78, -0.22, 0.295, 0.33, 0.36, 0.02); k.block('light', -0.66, -0.36, 0.15, 0.35, 0.5, 0.03, 0.04);
}
function coupe(k) {
  body(k); k.cabin(-0.56, 0.26, 0.295, 0.34, 0.12, 0.28, 0.26, 'base');
  // Twin stripes run from nose to tail, broken only by the glass.
  k.pair(side => { const z = side * 0.075; k.block('light', 0.28, 0.77, 0.04, 0.335, 0.36, 0.015, z); k.block('light', -0.29, -0.03, 0.04, 0.49, 0.515, 0.015, z); k.block('light', -0.74, -0.58, 0.04, 0.335, 0.36, 0.015, z); k.block('dark', -0.83, -0.77, 0.02, 0.33, 0.44, 0.01, side * 0.24); });
  k.block('dark', -0.89, -0.74, 0.34, 0.43, 0.465, 0.04);
}

// --- Trucks -----------------------------------------------------------------------------------------------------

/** The cab that every truck shares, with its lamps and mirrors. */
function cab(k) {
  k.solid('light', [[0.16, 0.72, 1.37, 0.375, 0.09], [0.42, 0.72, 1.38, 0.38, 0.1], [0.45, 0.73, 1.36, 0.365, 0.1]]); k.cabin(0.73, 1.35, 0.36, 0.44, 0.2, 0.17, 0.02);
  k.lights(1.36, -1.4, 0.3, 0.26); k.pair(side => k.block('dark', 1.12, 1.2, 0.035, 0.46, 0.6, 0.02, side * 0.42));
}
/** A 1-piece chassis with the cab and a roof hatch. Only the semi truck, which bends in the middle, does without it. */
function rigid(k) { k.wheels([-1.02, -0.68, 0.98], 0.17, 0.335); k.block('dark', -1.36, 1.36, 0.31, 0.12, 0.25, 0.05); cab(k); k.block('dark', 0.82, 1.02, 0.2, 0.67, 0.72, 0.05); }

function tanker(k) {
  rigid(k); k.add(new THREE.CapsuleGeometry(0.36, 1.28, 10, 28).rotateZ(Math.PI / 2), 'base', -0.37, 0.58, 0);
  for (const x of [-0.98, -0.37, 0.24]) k.add(rod(0.368, 0.055), 'light', x, 0.58, 0); for (const x of [-0.68, -0.07]) k.add(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 24), 'dark', x, 0.95, 0); k.block('dark', -1.2, 0.5, 0.025, 0.92, 0.95, 0.01);
}
function semi(k) {
  // The tractor: a short chassis with the coupling, chrome tanks, and exhaust stacks in view behind the cab.
  k.wheels([0.42, 1.02], 0.17, 0.335); k.block('dark', 0.2, 1.36, 0.27, 0.14, 0.27, 0.05); cab(k); k.solid('base', [[0.67, 0.76, 1.16, 0.3, 0.09], [0.76, 0.76, 0.98, 0.29, 0.09], [0.82, 0.77, 0.88, 0.27, 0.05]]);
  k.add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 28), 'dark', 0.5, 0.29, 0); k.pair(side => { k.add(rod(0.075, 0.26), 'chrome', 0.72, 0.2, side * 0.32); k.add(new THREE.CylinderGeometry(0.032, 0.032, 0.66, 16), 'chrome', 0.655, 0.6, side * 0.3); });
  // The trailer: a tall box with ribs across a light roof, and a dark frame round the doors.
  k.wheels([-1.14, -0.8], 0.17, 0.335); k.block('dark', -1.36, 0.5, 0.3, 0.2, 0.32, 0.03); k.solid('base', [[0.3, -1.38, 0.56, 0.385, 0.07], [0.84, -1.38, 0.56, 0.385, 0.07], [0.87, -1.36, 0.54, 0.365, 0.06]]);
  k.block('light', -1.27, 0.47, 0.3, 0.86, 0.888, 0.05); for (let x = -1.06; x < 0.4; x += 0.29) k.block('base', x, x + 0.035, 0.3, 0.88, 0.902, 0.01); k.block('dark', -1.4, -1.33, 0.375, 0.28, 0.885, 0.02);
}
function mixer(k) {
  rigid(k); k.block('light', 0.46, 0.66, 0.31, 0.25, 0.6, 0.05); k.block('dark', -1.22, -1.08, 0.2, 0.25, 0.62, 0.03);
  // The drum is turned from a profile of [distance along it, radius], and a raised spiral follows the same profile.
  const profile = [[-0.86, 0.19], [-0.74, 0.23], [-0.3, 0.345], [0.02, 0.375], [0.36, 0.34], [0.78, 0.2]], smooth = new THREE.CatmullRomCurve3(profile.map(([a, r]) => new THREE.Vector3(r, a, 0))).getPoints(48).map(p => new THREE.Vector2(p.x, p.y));
  const radius = a => { const i = Math.max(1, smooth.findIndex(p => p.y >= a)), p = smooth[i - 1], q = smooth[i]; return p.x + (q.x - p.x) * (a - p.y) / (q.y - p.y); };
  const drum = new THREE.Group(), part = (geometry, name) => drum.add(k.add(geometry, name));
  part(new THREE.LatheGeometry([new THREE.Vector2(0, -0.8), new THREE.Vector2(0.15, -0.8), ...smooth, new THREE.Vector2(0, 0.78)], 40), 'base');
  for (const start of [0, Math.PI]) part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const a = -0.78 + i / 59 * 1.48, turn = start + i / 59 * 7.5, r = radius(a) + 0.004; return new THREE.Vector3(r * Math.cos(turn), a, r * Math.sin(turn)); })), 140, 0.03, 8), 'light');
  drum.position.set(-0.36, 0.63, 0); drum.rotation.z = -Math.PI / 2 - 0.09; k.group.add(drum); k.solid('dark', [[0.62, -1.38, -1.2, 0.13, 0.05], [0.9, -1.4, -1.16, 0.2, 0.06]]);
}
function tipper(k) {
  rigid(k); k.add(surround({ x0: -1.36, x1: 0.62, w: 0.365, r: 0.05 }, { x0: -1.28, x1: 0.54, w: 0.29, r: 0.03 }, 0.25, 0.47), 'base'); k.block('dark', -1.33, 0.59, 0.335, 0.27, 0.5, 0.02);
  for (let i = 0; i < 26; i++) { const x = -1.12 + (i % 9) * 0.19, z = (Math.floor(i / 9) - 1) * 0.17; k.add(new THREE.IcosahedronGeometry(0.1 + (i * 7 % 5) * 0.012, 0), i % 4 ? 'light' : 'base', x, 0.54 + (z ? 0 : 0.06), z).rotation.set(i, i * 2, i * 3); }
}

function cone(k) {
  k.block('cone', -0.34, 0.34, 0.34, 0.02, 0.09, 0.08);
  [[0.25, 0.195, 0.09, 0.25, 'cone'], [0.195, 0.135, 0.25, 0.42, 'white'], [0.135, 0.09, 0.42, 0.55, 'cone'], [0.09, 0.05, 0.55, 0.67, 'white']].forEach(([r0, r1, y0, y1, name]) => k.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 32), name, 0, (y0 + y1) / 2, 0));
}

/** Every variant of each kind: its name, and the function that builds it. A level works through each list in order. */
export const VARIANTS = {
  cabrio: [['Cabrio', roadster]],
  car: [['Saloon', saloon], ['Estate', estate], ['Pickup', pickup], ['Coupé', coupe]],
  truck: [['Tanker', tanker], ['Semi truck', semi], ['Cement mixer', mixer], ['Tipper', tipper]],
  cone: [['Cone', cone]],
};

const prototypes = new Map();
/** Returns a copy of a model. Copies share geometry and materials, so repeats cost almost nothing. */
export function model(kind, variant, color) {
  const key = [kind, variant, color].join();
  if (!prototypes.has(key)) { const k = kit(kind === 'cabrio' ? null : shades(color)); VARIANTS[kind][variant][1](k); prototypes.set(key, k.group); }
  return prototypes.get(key).clone();
}
