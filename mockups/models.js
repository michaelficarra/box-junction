// The vehicle models: 6 visual styles, each with a cabrio, a car, and a truck. All are original and built from code,
// in units of 1 cell, with the front towards +x and y up. Cars and cabrios are 2 cells long, and trucks are 3.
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

/** A tray or cockpit surround: a rounded slab with a hole through it. */
function surround(outer, hole, y, height) {
  const path = (Type, o) => { const p = new Type(); outline(o).forEach(([x, z], i) => (i ? p.lineTo(x, -z) : p.moveTo(x, -z))); p.closePath(); return p; };
  const shape = path(THREE.Shape, outer); shape.holes.push(path(THREE.Path, hole));
  return new THREE.ExtrudeGeometry(shape, { depth: height - 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 3 }).rotateX(-Math.PI / 2).translate(0, y + 0.015, 0);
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
  lamp: { color: '#fffbe8', emissive: '#fff1c0', emissiveIntensity: 0.35 }, tail: { color: '#e2354a', emissive: '#c01028', emissiveIntensity: 0.3 }, glow: { color: '#c9fbff', emissive: '#7ff0ff', emissiveIntensity: 0.7 },
  screen: { color: '#cdefff', roughness: 0.05, transparent: true, opacity: 0.55 }, leather: { color: '#a02c44', roughness: 0.55, clearcoat: 0.2 }, hood: { color: '#4b2a33', roughness: 0.9, clearcoat: 0 }, cream: { color: '#fbf3e2', roughness: 0.5 },
};
// The faint glow keeps the gold from turning brown where it has little to reflect.
const GOLD = { color: '#ffc935', emissive: '#c98500', emissiveIntensity: 0.22, metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1 };

/** Collects the materials and mesh shorthand for 1 model. The cabrio's `base` is metallic gold. */
function kit(paint) {
  const group = new THREE.Group();
  const find = name => (SHARED[name] ? material(name, SHARED[name]) : paint ? material(paint[name], { color: paint[name] }) : name === 'dark' ? material('hood', SHARED.hood) : material('gold', GOLD));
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
  /** A gently domed panel. On gold, it bends the reflections into streaks, which is what makes it look like metal. */
  const crown = (name, x0, x1, w, nose, rise, y = 0.345) => solid(name, Array.from({ length: 9 }, (_, i) => { const t = i / 8 * 0.86, inset = 1 - Math.sqrt(1 - t * t); return [y + rise * t, x0 + inset * (x1 - x0) * 0.55, x1 - inset * (x1 - x0) * 0.35, w * (1 - inset * 1.25), Math.min(0.1, w * 0.45) * (1 - inset), nose * (1 - inset * 1.25)]; }));
  /** A cockpit that opens into the body, with seats at each given x. */
  const cockpit = (outer, hole, y, height, seats, trim = 'leather') => {
    add(surround(outer, hole, y, height), 'base'); block('hood', hole.x0 - 0.02, hole.x1 + 0.02, hole.w + 0.02, y - 0.01, y + 0.015, 0.05);
    for (const x of seats) pair(side => { const w = hole.w * 0.42, z = side * hole.w * 0.5; block(trim, x, x + 0.22, w, y, y + 0.1, 0.04, z); block(trim, x - 0.06, x + 0.02, w, y, y + 0.24, 0.03, z); });
  };
  /** A raked windscreen with a framed top edge, and the steering wheel behind it. */
  const windscreen = (x, y, height, width, frame = 'base') => {
    add(new THREE.BoxGeometry(0.018, height, width).rotateZ(0.75), 'screen', x, y + height * 0.37, 0); add(new THREE.CylinderGeometry(0.016, 0.016, width + 0.02, 8).rotateX(Math.PI / 2), frame, x - height * 0.34, y + height * 0.74, 0);
    add(new THREE.TorusGeometry(0.065, 0.013, 8, 24).rotateY(Math.PI / 2).rotateZ(0.5), 'hood', x - 0.08, y + 0.03, width * 0.24);
  };
  const lights = (front, rear, y, z, size = 1) => pair(side => { ball('lamp', front, y, side * z, 0.055 * size, 0.05 * size, 0.07 * size); block('tail', rear, rear + 0.06, 0.06 * size, y - 0.05, y + 0.05, 0.015, side * z); });
  return { group, add, solid, block, pair, ball, wheels, cabin, crown, cockpit, windscreen, lights };
}

// --- Everyday: smooth, familiar shapes --------------------------------------------------------------------------

function everydayBody(k, top) {
  k.wheels([-0.53, 0.52], 0.15, 0.325); k.solid('dark', [[0.07, -0.83, 0.83, 0.33, 0.13, 0.31], [0.17, -0.88, 0.88, 0.365, 0.17, 0.34], [0.19, -0.86, 0.86, 0.36, 0.17, 0.33]]);
  k.solid('base', top ? [[0.17, -0.86, 0.86, 0.365, 0.19, 0.335], [0.27, -0.86, 0.85, 0.37, 0.2, 0.335], [0.325, -0.84, 0.82, 0.355, 0.2, 0.31], [0.35, -0.8, 0.76, 0.32, 0.18, 0.27]] : [[0.17, -0.86, 0.86, 0.365, 0.19, 0.335], [0.22, -0.86, 0.86, 0.37, 0.2, 0.335]]);
  k.lights(0.79, -0.87, 0.28, 0.22); k.pair(side => k.ball(top ? 'dark' : 'base', 0.24, 0.38, side * 0.385, 0.045, 0.035, 0.05));
}
const everyday = {
  cabrio(k) {
    everydayBody(k, false); k.cockpit({ x0: -0.84, x1: 0.83, w: 0.35, nose: 0.315, r: 0.2 }, { x0: -0.5, x1: 0.24, w: 0.265, r: 0.07 }, 0.21, 0.15, [-0.2]);
    k.crown('base', 0.27, 0.81, 0.31, 0.27, 0.075); k.crown('base', -0.83, -0.68, 0.29, 0.3, 0.03); k.block('leather', -0.47, -0.34, 0.22, 0.22, 0.33, 0.04); k.block('hood', -0.68, -0.49, 0.27, 0.35, 0.43, 0.06); k.windscreen(0.21, 0.345, 0.2, 0.56);
  },
  car(k) { everydayBody(k, true); k.block('light', 0.42, 0.72, 0.13, 0.34, 0.362, 0.05); k.cabin(-0.56, 0.36, 0.305, 0.34, 0.17, 0.24, 0.18); k.block('light', -0.8, -0.62, 0.2, 0.34, 0.362, 0.05); },
  truck(k) {
    k.wheels([-1.02, -0.68, 0.98], 0.17, 0.335); k.block('dark', -1.36, 1.36, 0.31, 0.12, 0.25, 0.05); k.lights(1.36, -1.4, 0.3, 0.26);
    k.solid('light', [[0.16, 0.72, 1.37, 0.375, 0.09], [0.42, 0.72, 1.38, 0.38, 0.1], [0.45, 0.73, 1.36, 0.365, 0.1]]); k.cabin(0.73, 1.35, 0.36, 0.44, 0.2, 0.17, 0.02); k.block('dark', 0.82, 1.02, 0.2, 0.67, 0.72, 0.05);
    k.add(new THREE.CapsuleGeometry(0.36, 1.28, 10, 28).rotateZ(Math.PI / 2), 'base', -0.37, 0.58, 0);
    for (const x of [-0.98, -0.37, 0.24]) k.add(rod(0.368, 0.055), 'light', x, 0.58, 0); for (const x of [-0.68, -0.07]) k.add(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 24), 'dark', x, 0.95, 0); k.block('dark', -1.2, 0.5, 0.025, 0.92, 0.95, 0.01);
  },
};

// --- Vintage: slim bodies between separate wings ----------------------------------------------------------------

/** Wings, running boards, bonnet, radiator, and headlamps, ending at x = `front`. */
function vintageFront(k, front, wheels, scuttle) {
  const back = Math.min(...wheels), forward = Math.max(...wheels); k.wheels(wheels, 0.17, 0.32); k.block('dark', back - 0.15, front - 0.1, 0.24, 0.1, 0.18, 0.05);
  k.pair(side => { for (const x of wheels) k.ball('base', x, 0.21, side * 0.32, 0.27, 0.18, 0.09); k.block('dark', back + 0.2, forward - 0.2, 0.06, 0.13, 0.165, 0.02, side * 0.32); k.ball('chrome', front - 0.09, 0.37, side * 0.21, 0.08, 0.065, 0.065); k.ball('lamp', front - 0.03, 0.37, side * 0.21, 0.035, 0.052, 0.052); });
  k.solid('base', [[0.17, scuttle, front - 0.05, 0.235, 0.06, 0.15], [0.35, scuttle, front - 0.05, 0.23, 0.06, 0.145]]); k.crown('base', scuttle, front - 0.05, 0.225, 0.14, 0.09, 0.345);
  k.block('chrome', front - 0.07, front, 0.13, 0.16, 0.43, 0.03); k.block('chrome', scuttle + 0.06, front - 0.08, 0.01, 0.42, 0.44, 0.005);
}
const vintage = {
  cabrio(k) {
    vintageFront(k, 0.86, [-0.55, 0.55], 0.2); k.solid('base', [[0.15, -0.8, 0.22, 0.25, 0.1], [0.24, -0.8, 0.22, 0.255, 0.1]]);
    k.cockpit({ x0: -0.76, x1: 0.24, w: 0.245, r: 0.1 }, { x0: -0.58, x1: 0.17, w: 0.185, r: 0.06 }, 0.23, 0.17, [-0.12, -0.5]); k.block('hood', -0.76, -0.6, 0.2, 0.39, 0.46, 0.05);
    k.add(rod(0.15, 0.08), 'tyre', -0.86, 0.33, 0); k.add(rod(0.075, 0.095), 'chrome', -0.86, 0.33, 0); k.windscreen(0.22, 0.38, 0.17, 0.4, 'chrome');
  },
  car(k) {
    vintageFront(k, 0.86, [-0.55, 0.55], 0.2); k.solid('base', [[0.15, -0.8, 0.24, 0.28, 0.12], [0.42, -0.8, 0.24, 0.285, 0.12]]); k.solid('glass', [[0.42, -0.78, 0.23, 0.275, 0.11], [0.62, -0.75, 0.19, 0.262, 0.11]]);
    // The dark shade stays on the rim only: a whole roof in dark yellow would look too much like the gold cabrio.
    k.solid('dark', [[0.61, -0.79, 0.24, 0.285, 0.13], [0.635, -0.79, 0.24, 0.285, 0.13]]); k.solid('base', [[0.63, -0.77, 0.22, 0.265, 0.12], [0.665, -0.77, 0.22, 0.265, 0.12], [0.695, -0.72, 0.17, 0.215, 0.1]]); k.block('light', -0.62, 0.06, 0.15, 0.685, 0.71, 0.07); k.add(rod(0.15, 0.08), 'tyre', -0.86, 0.36, 0); k.add(rod(0.07, 0.095), 'light', -0.86, 0.36, 0);
  },
  truck(k) {
    vintageFront(k, 1.37, [-0.9, 1.02], 0.72); k.solid('light', [[0.17, 0.34, 0.76, 0.3, 0.06], [0.46, 0.34, 0.76, 0.305, 0.06]]); k.solid('glass', [[0.46, 0.35, 0.75, 0.295, 0.06], [0.66, 0.36, 0.72, 0.28, 0.06]]); k.solid('dark', [[0.65, 0.31, 0.79, 0.31, 0.08], [0.69, 0.31, 0.79, 0.31, 0.08], [0.72, 0.36, 0.74, 0.26, 0.07]]);
    // A planked bed with slatted sides, carrying barrels.
    k.block('dark', -1.38, 0.28, 0.38, 0.25, 0.31, 0.02); for (let i = 0; i < 6; i++) k.block('light', -1.36, 0.26, 0.055, 0.3, 0.33, 0.01, (i - 2.5) * 0.12);
    k.pair(side => { for (const y of [0.4, 0.52]) k.block('base', -1.38, 0.28, 0.014, y, y + 0.07, 0.01, side * 0.375); for (const x of [-1.36, -0.82, -0.28, 0.22]) k.block('dark', x, x + 0.05, 0.02, 0.28, 0.62, 0.01, side * 0.35); });
    for (const x of [-1.08, -0.7, -0.32, 0.03]) k.pair(side => { const z = side * 0.17; k.add(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 24), 'base', x, 0.49, z); k.add(new THREE.TorusGeometry(0.14, 0.018, 8, 28).rotateX(Math.PI / 2), 'dark', x, 0.645, z); k.add(new THREE.CylinderGeometry(0.125, 0.125, 0.02, 24), 'light', x, 0.65, z); });
  },
};

// --- Fifties: long, low, and two-tone, with fins and chrome -------------------------------------------------------

function fiftiesBody(k, x0, x1, fins = true) {
  k.solid('chrome', [[0.1, x0 + 0.03, x1 - 0.03, 0.33, 0.12], [0.16, x0 - 0.02, x1 + 0.02, 0.375, 0.14], [0.21, x0 - 0.02, x1 + 0.02, 0.375, 0.14], [0.23, x0, x1, 0.35, 0.12]]);
  if (fins) k.pair(side => { k.solid('base', [[0.3, x0 + 0.02, x0 + 0.95, 0.05, 0.03], [0.36, x0 - 0.01, x0 + 0.7, 0.038, 0.03], [0.48, x0 - 0.03, x0 + 0.24, 0.016, 0.012]], side * 0.315); k.add(new THREE.ConeGeometry(0.045, 0.12, 16).rotateZ(Math.PI / 2), 'tail', x0 - 0.02, 0.33, side * 0.315); });
  k.pair(side => { for (const z of [0.2, 0.29]) k.ball('lamp', x1 - 0.02, 0.29, side * z, 0.035, 0.04, 0.04); });
}
const fifties = {
  cabrio(k) {
    k.wheels([-0.5, 0.55], 0.14, 0.315); fiftiesBody(k, -0.9, 0.88); k.solid('base', [[0.2, -0.88, 0.87, 0.355, 0.1, 0.345], [0.25, -0.88, 0.87, 0.36, 0.1, 0.345]]);
    k.cockpit({ x0: -0.86, x1: 0.85, w: 0.34, nose: 0.325, r: 0.1 }, { x0: -0.46, x1: 0.2, w: 0.265, r: 0.08 }, 0.22, 0.13, [-0.13, -0.4], 'cream'); k.crown('base', 0.24, 0.84, 0.25, 0.23, 0.06, 0.34); k.crown('base', -0.86, -0.5, 0.24, 0.22, 0.045, 0.34);
    k.block('chrome', 0.3, 0.82, 0.014, 0.385, 0.415, 0.01); k.windscreen(0.2, 0.335, 0.17, 0.6, 'chrome');
  },
  car(k) {
    k.wheels([-0.5, 0.55], 0.14, 0.315); fiftiesBody(k, -0.9, 0.88); k.solid('base', [[0.2, -0.88, 0.87, 0.355, 0.1, 0.345], [0.3, -0.88, 0.86, 0.36, 0.1, 0.345], [0.345, -0.85, 0.82, 0.33, 0.1, 0.315]]);
    k.solid('light', [[0.34, 0.3, 0.8, 0.22, 0.09, 0.2], [0.375, 0.32, 0.76, 0.18, 0.08, 0.16]]); k.block('chrome', 0.32, 0.8, 0.014, 0.37, 0.4, 0.01); k.solid('light', [[0.34, -0.83, -0.52, 0.22, 0.07], [0.36, -0.81, -0.54, 0.2, 0.06]]);
    k.solid('glass', [[0.34, -0.5, 0.34, 0.315, 0.16], [0.49, -0.38, 0.1, 0.275, 0.13]]); k.solid('light', [[0.48, -0.42, 0.12, 0.295, 0.14], [0.51, -0.42, 0.12, 0.295, 0.14], [0.54, -0.34, 0.04, 0.23, 0.12]]);
  },
  truck(k) {
    // A streamlined van, rounded at both ends, with speed lines along the roof.
    k.wheels([-0.86, 0.9], 0.17, 0.325); fiftiesBody(k, -1.38, 1.38, false); k.solid('base', [[0.2, -1.37, 1.36, 0.37, 0.24], [0.5, -1.37, 1.36, 0.38, 0.26]]);
    k.solid('glass', [[0.42, 0.62, 1.35, 0.383, 0.25], [0.6, 0.62, 1.22, 0.34, 0.22]]); k.solid('light', [[0.5, -1.375, 0.98, 0.382, 0.26], [0.66, -1.34, 0.98, 0.365, 0.26], [0.75, -1.26, 0.92, 0.31, 0.24], [0.79, -1.14, 0.82, 0.22, 0.2]]);
    for (const [z, x] of [[0, 0.72], [0.11, 0.62], [-0.11, 0.62]]) k.block('base', -1.0, x, 0.026, 0.775, 0.81, 0.02, z); k.pair(side => { k.block('chrome', -1.2, 0.7, 0.012, 0.44, 0.48, 0.01, side * 0.385); k.block('tail', -1.4, -1.35, 0.04, 0.28, 0.4, 0.015, side * 0.2); });
  },
};

// --- Boxy: eighties edges, slab sides, and black trim -------------------------------------------------------------

function boxyBody(k, open) {
  k.wheels([-0.54, 0.54], 0.15, 0.325); k.solid('dark', [[0.08, -0.88, 0.88, 0.35, 0.03], [0.2, -0.9, 0.9, 0.37, 0.03], [0.21, -0.89, 0.89, 0.36, 0.03]]); k.solid('base', open ? [[0.2, -0.86, 0.87, 0.36, 0.03], [0.24, -0.86, 0.87, 0.362, 0.03]] : [[0.2, -0.86, 0.87, 0.36, 0.03], [0.37, -0.86, 0.85, 0.362, 0.03], [0.38, -0.85, 0.84, 0.352, 0.03]]);
  k.pair(side => { k.block('lamp', 0.84, 0.895, 0.08, 0.24, 0.32, 0.01, side * 0.24); k.block('tail', -0.89, -0.84, 0.1, 0.25, 0.34, 0.01, side * 0.23); k.block('dark', 0.24, 0.32, 0.03, 0.38, 0.44, 0.01, side * 0.385); });
}
const boxy = {
  cabrio(k) {
    boxyBody(k, true); k.cockpit({ x0: -0.84, x1: 0.85, w: 0.34, r: 0.03 }, { x0: -0.52, x1: 0.26, w: 0.27, r: 0.03 }, 0.23, 0.15, [-0.16, -0.46]); k.solid('base', [[0.375, 0.3, 0.84, 0.33, 0.02], [0.41, 0.34, 0.82, 0.24, 0.02]]); k.solid('base', [[0.375, -0.84, -0.56, 0.33, 0.02], [0.4, -0.81, -0.6, 0.26, 0.02]]);
    // A squared-off bar behind the front seats.
    k.pair(side => k.block('hood', -0.28, -0.23, 0.02, 0.36, 0.56, 0.01, side * 0.29)); k.block('hood', -0.28, -0.23, 0.31, 0.54, 0.58, 0.015); k.windscreen(0.28, 0.375, 0.2, 0.62, 'hood');
  },
  car(k) {
    boxyBody(k, false); k.solid('glass', [[0.375, -0.84, 0.4, 0.335, 0.025], [0.56, -0.66, 0.14, 0.295, 0.025]]); k.solid('light', [[0.55, -0.68, 0.16, 0.305, 0.025], [0.59, -0.67, 0.15, 0.3, 0.025]]); k.block('dark', -0.12, 0.09, 0.19, 0.585, 0.6, 0.015);
    for (let i = 0; i < 4; i++) k.block('dark', -0.84 + i * 0.045, -0.815 + i * 0.045, 0.27, 0.4 + i * 0.045, 0.425 + i * 0.045, 0.005); k.block('light', 0.46, 0.8, 0.27, 0.375, 0.392, 0.01); k.block('dark', 0.5, 0.58, 0.2, 0.39, 0.402, 0.005);
  },
  truck(k) {
    k.wheels([-1.04, -0.68, 1.02], 0.17, 0.335); k.block('dark', -1.36, 1.38, 0.32, 0.12, 0.25, 0.02); k.solid('light', [[0.16, 0.76, 1.38, 0.38, 0.025], [0.5, 0.76, 1.38, 0.38, 0.025]]); k.solid('glass', [[0.5, 0.77, 1.375, 0.37, 0.025], [0.71, 0.77, 1.28, 0.35, 0.025]]); k.solid('light', [[0.7, 0.75, 1.3, 0.365, 0.025], [0.75, 0.76, 1.29, 0.355, 0.025]]);
    k.block('dark', 1.34, 1.4, 0.36, 0.14, 0.24, 0.01); k.pair(side => { k.block('lamp', 1.36, 1.4, 0.07, 0.27, 0.34, 0.01, side * 0.27); k.block('dark', 1.2, 1.28, 0.03, 0.5, 0.68, 0.01, side * 0.42); k.block('tail', -1.4, -1.35, 0.06, 0.26, 0.34, 0.01, side * 0.28); }); for (const z of [-0.2, 0, 0.2]) k.block('lamp', 1.2, 1.26, 0.05, 0.745, 0.79, 0.01, z);
    k.add(surround({ x0: -1.36, x1: 0.66, w: 0.365, r: 0.02 }, { x0: -1.28, x1: 0.58, w: 0.29, r: 0.02 }, 0.25, 0.47), 'base'); k.block('dark', -1.33, 0.63, 0.335, 0.27, 0.5, 0.02);
    for (let i = 0; i < 26; i++) { const x = -1.12 + (i % 9) * 0.19, z = (Math.floor(i / 9) - 1) * 0.17; k.add(new THREE.IcosahedronGeometry(0.1 + (i * 7 % 5) * 0.012, 0), i % 4 ? 'light' : 'base', x, 0.54 + (z ? 0 : 0.06), z).rotation.set(i, i * 2, i * 3); }
  },
};

// --- Toy: chunky and rounded, with oversized wheels and few details -----------------------------------------------

const toyWheels = (k, xs) => { k.wheels(xs, 0.2, 0.36, 0.17); for (const x of xs) k.pair(side => k.add(new THREE.CylinderGeometry(0.1, 0.1, 0.185, 24).rotateX(Math.PI / 2), 'cream', x, 0.2, side * 0.36)); };
const toyEyes = (k, x, y, z) => k.pair(side => k.ball('lamp', x, y, side * z, 0.075, 0.085, 0.085));
const toy = {
  cabrio(k) {
    toyWheels(k, [-0.5, 0.5]); k.solid('base', [[0.12, -0.78, 0.8, 0.28, 0.24], [0.26, -0.86, 0.88, 0.34, 0.3], [0.3, -0.86, 0.88, 0.34, 0.3]]);
    k.cockpit({ x0: -0.82, x1: 0.84, w: 0.31, r: 0.28 }, { x0: -0.44, x1: 0.22, w: 0.21, r: 0.16 }, 0.29, 0.17, [-0.2], 'cream'); k.ball('base', 0.55, 0.42, 0, 0.28, 0.13, 0.27); k.ball('base', -0.64, 0.43, 0, 0.16, 0.07, 0.22); toyEyes(k, 0.8, 0.36, 0.17); k.windscreen(0.26, 0.45, 0.15, 0.36, 'cream');
  },
  car(k) {
    toyWheels(k, [-0.5, 0.5]); k.solid('base', [[0.12, -0.78, 0.8, 0.28, 0.24], [0.26, -0.86, 0.88, 0.34, 0.3], [0.38, -0.84, 0.86, 0.33, 0.3], [0.45, -0.76, 0.78, 0.26, 0.24]]);
    k.ball('glass', -0.1, 0.44, 0, 0.5, 0.29, 0.3); k.ball('light', -0.12, 0.56, 0, 0.36, 0.21, 0.245); k.ball('dark', -0.12, 0.76, 0, 0.055, 0.04, 0.055); toyEyes(k, 0.79, 0.36, 0.18); k.pair(side => k.ball('tail', -0.82, 0.34, side * 0.17, 0.05, 0.05, 0.06));
  },
  truck(k) {
    toyWheels(k, [-0.95, -0.42, 0.95]); k.solid('dark', [[0.14, -1.3, 1.3, 0.25, 0.18], [0.3, -1.34, 1.34, 0.28, 0.2]]); k.solid('light', [[0.24, 0.6, 1.36, 0.35, 0.22], [0.45, 0.58, 1.38, 0.37, 0.24], [0.56, 0.64, 1.32, 0.33, 0.22]]);
    k.ball('glass', 0.96, 0.54, 0, 0.36, 0.24, 0.31); k.ball('light', 0.9, 0.63, 0, 0.27, 0.19, 0.255); toyEyes(k, 1.32, 0.38, 0.2);
    // A fat mixing drum, striped like a sweet.
    k.ball('base', -0.42, 0.68, 0, 0.86, 0.36, 0.37); for (const [x, r] of [[-0.9, 0.312], [-0.58, 0.366], [-0.26, 0.366], [0.06, 0.312]]) k.add(new THREE.TorusGeometry(r, 0.032, 10, 40).rotateY(Math.PI / 2), 'light', x, 0.68, 0); k.solid('dark', [[0.5, -1.36, -1.14, 0.14, 0.08], [0.9, -1.4, -1.12, 0.18, 0.1]]);
  },
};

// --- Future: teardrop bodies, glass canopies, and light strips ------------------------------------------------------

function futureBody(k, x0, x1) {
  k.solid('dark', [[0.05, x0 + 0.12, x1 - 0.12, 0.2, 0.18, 0.28], [0.12, x0 + 0.05, x1 - 0.03, 0.25, 0.2, 0.35]]); k.solid('glow', [[0.115, x0 + 0.03, x1 - 0.01, 0.262, 0.2, 0.363], [0.145, x0 + 0.03, x1 - 0.01, 0.262, 0.2, 0.363]]);
  k.block('lamp', x1 - 0.07, x1 - 0.015, 0.19, 0.22, 0.25, 0.02); k.block('tail', x0, x0 + 0.05, 0.13, 0.24, 0.27, 0.02);
}
const future = {
  cabrio(k) {
    futureBody(k, -0.88, 0.9); k.solid('base', [[0.14, -0.86, 0.89, 0.27, 0.22, 0.365], [0.25, -0.86, 0.87, 0.26, 0.22, 0.35]]); k.cockpit({ x0: -0.82, x1: 0.82, w: 0.24, nose: 0.325, r: 0.2 }, { x0: -0.28, x1: 0.3, w: 0.19, nose: 0.23, r: 0.16 }, 0.24, 0.11, [-0.08], 'cream');
    k.crown('base', 0.34, 0.82, 0.29, 0.26, 0.05, 0.34); k.pair(side => k.solid('base', [[0.3, -0.86, -0.1, 0.045, 0.04, 0.03], [0.44, -0.88, -0.42, 0.022, 0.02, 0.016]], side * 0.17)); k.block('glow', -0.8, -0.34, 0.02, 0.34, 0.362, 0.015); k.solid('screen', [[0.34, 0.24, 0.4, 0.25, 0.07], [0.42, 0.18, 0.28, 0.22, 0.05]]);
  },
  car(k) {
    futureBody(k, -0.88, 0.9); k.solid('base', [[0.14, -0.86, 0.89, 0.27, 0.22, 0.365], [0.26, -0.86, 0.87, 0.265, 0.22, 0.36], [0.35, -0.8, 0.78, 0.21, 0.19, 0.3]]); k.ball('glass', 0.06, 0.33, 0, 0.6, 0.23, 0.265);
    k.solid('light', [[0.33, -0.86, -0.02, 0.055, 0.05], [0.5, -0.8, -0.12, 0.035, 0.03], [0.56, -0.62, 0.02, 0.028, 0.02]]); k.pair(side => k.block('glow', -0.68, -0.38, 0.012, 0.33, 0.352, 0.01, side * 0.14));
  },
  truck(k) {
    futureBody(k, -1.38, 1.4); k.solid('base', [[0.14, -1.36, 1.39, 0.33, 0.24, 0.37], [0.4, -1.36, 1.36, 0.335, 0.24, 0.365], [0.5, -1.3, 1.24, 0.3, 0.22, 0.31]]); k.ball('glass', 0.98, 0.46, 0, 0.33, 0.21, 0.29);
    // 3 cargo pods, each topped with a solar panel.
    for (const x of [-1.24, -0.66, -0.08]) { k.solid('light', [[0.45, x, x + 0.53, 0.34, 0.1], [0.66, x, x + 0.53, 0.335, 0.1], [0.72, x + 0.05, x + 0.48, 0.28, 0.08]]); k.block('glass', x + 0.09, x + 0.44, 0.23, 0.715, 0.735, 0.03); for (const dx of [0.2, 0.32]) k.block('base', x + dx, x + dx + 0.014, 0.225, 0.73, 0.742, 0.002); }
    k.pair(side => k.block('glow', -1.1, 0.5, 0.01, 0.42, 0.44, 0.005, side * 0.345));
  },
};

function cone(k) {
  k.block('cone', -0.34, 0.34, 0.34, 0.02, 0.09, 0.08);
  [[0.25, 0.195, 0.09, 0.25, 'cone'], [0.195, 0.135, 0.25, 0.42, 'cream'], [0.135, 0.09, 0.42, 0.55, 'cone'], [0.09, 0.05, 0.55, 0.67, 'cream']].forEach(([r0, r1, y0, y1, name]) => k.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 32), name, 0, (y0 + y1) / 2, 0));
}
SHARED.cone = { color: '#ff7a24', roughness: 0.55 };

/** The styles on offer: a name, a description, and what each of the 3 vehicles is. */
export const STYLES = {
  everyday: ['Everyday', 'Smooth, familiar shapes. The style you saw last time.', { cabrio: 'Roadster', car: 'Saloon', truck: 'Tanker' }],
  vintage: ['Vintage', 'Slim bodies between separate wings, with running boards and chrome lamps.', { cabrio: 'Tourer', car: 'Motor car', truck: 'Barrel lorry' }],
  fifties: ['Fifties', 'Long, low, and two-tone, with tail fins and plenty of chrome.', { cabrio: 'Cruiser', car: 'Finned saloon', truck: 'Streamliner' }],
  boxy: ['Boxy', 'Straight edges, slab sides, and dark trim, like a car from the eighties.', { cabrio: 'Bar-top', car: 'Hatchback', truck: 'Tipper' }],
  toy: ['Toy', 'Chunky and rounded, with oversized wheels, big headlamps, and few details.', { cabrio: 'Bathtub', car: 'Bubble car', truck: 'Mixer' }],
  future: ['Future', 'Teardrop bodies with no visible wheels, glass canopies, and light strips.', { cabrio: 'Open pod', car: 'Glider', truck: 'Pod hauler' }],
};
const builders = { everyday, vintage, fifties, boxy, toy, future }, prototypes = new Map();

/** Returns a copy of a model. Copies share geometry and materials, so repeats cost almost nothing. */
export function model(kind, style, color, palette) {
  const key = [kind, style, color, palette].join('|');
  if (!prototypes.has(key)) { const k = kit(kind === 'cabrio' ? null : shades(Math.max(0, color), palette)); (kind === 'cone' ? cone : builders[style][kind])(k); prototypes.set(key, k.group); }
  return prototypes.get(key).clone();
}
