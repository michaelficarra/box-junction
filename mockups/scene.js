// The 3D scene. Every model is original and built from code, in units of 1 cell, with its front towards +x and y up.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { N, shades } from './level.js';

const LANE = 2;
// Visible ground beyond the 6x6 play area, in cells. The right side holds the exit road.
const MARGIN = 0.5, EXIT_ROAD = 1.55;
const GROUND = { x: -4, z: -4, w: 15, h: 14, scale: 170 };

// --- Geometry helpers -------------------------------------------------------------------------------------------

/** Points of a rounded rectangle seen from above, running from +x towards +z. */
function outline({ x0, x1, w, nose = w, r }, corner) {
  const points = [];
  for (const [cx, cz, from] of [[x1 - r, nose - r, 0], [x0 + r, w - r, 90], [x0 + r, r - w, 180], [x1 - r, r - nose, 270]]) {
    for (let i = 0; i <= corner; i++) { const a = (from + 90 * i / corner) * Math.PI / 180; points.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
  }
  return points;
}

/** Joins a stack of outlines at rising heights into a solid with a flat top. */
function loft(sections, corner) {
  const rings = sections.map(s => outline(s, corner)), n = rings[0].length, position = [], index = [];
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
function surround(outer, hole, y, height, corner) {
  const path = (Type, o) => { const p = new Type(); outline(o, corner).forEach(([x, z], i) => (i ? p.lineTo(x, -z) : p.moveTo(x, -z))); p.closePath(); return p; };
  const shape = path(THREE.Shape, outer); shape.holes.push(path(THREE.Path, hole));
  const g = new THREE.ExtrudeGeometry(shape, { depth: height - 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: corner > 1 ? 3 : 1 });
  return g.rotateX(-Math.PI / 2).translate(0, y + 0.015, 0);
}

// --- Materials --------------------------------------------------------------------------------------------------

const materials = new Map();
function material(name, flat, options) {
  const key = name + flat;
  if (!materials.has(key)) materials.set(key, new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25, flatShading: flat, ...options }));
  return materials.get(key);
}

/** Collects the materials and mesh shorthand for 1 model. `flat` selects the faceted style. */
function kit(flat, paint) {
  const group = new THREE.Group(), corner = flat ? 1 : 7, m = {
    base: material(paint.base, flat, { color: paint.base }), light: material(paint.light, flat, { color: paint.light }), dark: material(paint.dark, flat, { color: paint.dark }),
    glass: material('glass', flat, { color: '#223746', roughness: 0.08, metalness: 0.3 }), tyre: material('tyre', flat, { color: '#2a2d32', roughness: 0.9, clearcoat: 0 }),
    lamp: material('lamp', flat, { color: '#fffbe8', emissive: '#fff1c0', emissiveIntensity: 0.35 }), tail: material('tail', flat, { color: '#e2354a', emissive: '#c01028', emissiveIntensity: 0.3 }),
  };
  const add = (geometry, mat, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geometry, typeof mat === 'string' ? m[mat] : mat); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  const block = (mat, x0, x1, w, y0, y1, r = 0.04, z = 0) => add(loft([{ y: y0, x0, x1, w, r }, { y: y1 - 0.02, x0, x1, w, r }, { y: y1, x0: x0 + 0.02, x1: x1 - 0.02, w: w - 0.02, r: Math.max(0.01, r - 0.01) }], flat ? 1 : 4), mat, 0, 0, z);
  const ball = (mat, x, y, z, sx, sy, sz) => add(flat ? new THREE.IcosahedronGeometry(1, 0) : new THREE.SphereGeometry(1, 16, 10), mat, x, y, z).scale.set(sx, sy, sz);
  const wheels = (xs, r, z) => { for (const x of xs) for (const side of [-1, 1]) add(new THREE.CylinderGeometry(r, r, 0.12, flat ? 8 : 20).rotateX(Math.PI / 2), 'tyre', x, r, side * z); };
  /** Glasshouse and roof, for cars and truck cabs. */
  const cabin = (x0, x1, w, y, height, rake, rear, roof = 'light') => {
    add(loft([{ y, x0, x1, w, r: 0.1 }, { y: y + height, x0: x0 + rear, x1: x1 - rake, w: w - 0.05, r: 0.08 }], corner), 'glass');
    add(loft([{ y: y + height - 0.01, x0: x0 + rear - 0.02, x1: x1 - rake + 0.02, w: w - 0.035, r: 0.09 }, { y: y + height + 0.025, x0: x0 + rear - 0.01, x1: x1 - rake + 0.01, w: w - 0.04, r: 0.09 }, { y: y + height + 0.045, x0: x0 + rear + 0.03, x1: x1 - rake - 0.03, w: w - 0.075, r: 0.07 }], corner), roof);
  };
  return { group, corner, flat, m, add, block, ball, wheels, cabin };
}

// --- Vehicles ---------------------------------------------------------------------------------------------------

/** The lower body shared by the cars and the cabrio. */
function shell(k, paint, top) {
  k.wheels([-0.53, 0.52], 0.15, 0.325);
  k.add(loft([{ y: 0.07, x0: -0.83, x1: 0.83, w: 0.33, nose: 0.31, r: 0.13 }, { y: 0.17, x0: -0.88, x1: 0.88, w: 0.365, nose: 0.34, r: 0.17 }, { y: 0.19, x0: -0.86, x1: 0.86, w: 0.36, nose: 0.33, r: 0.17 }], k.corner), 'dark');
  if (top) k.add(loft([{ y: 0.17, x0: -0.86, x1: 0.86, w: 0.365, nose: 0.335, r: 0.19 }, { y: 0.27, x0: -0.86, x1: 0.85, w: 0.37, nose: 0.335, r: 0.2 }, { y: 0.325, x0: -0.84, x1: 0.82, w: 0.355, nose: 0.31, r: 0.2 }, { y: 0.35, x0: -0.8, x1: 0.76, w: 0.32, nose: 0.27, r: 0.18 }], k.corner), paint);
  for (const side of [-1, 1]) {
    k.ball('lamp', 0.79, 0.28, side * 0.22, 0.06, 0.05, 0.075); k.block('tail', -0.87, -0.8, 0.07, 0.23, 0.32, 0.02, side * 0.23);
    k.ball(paint === 'base' ? 'dark' : paint, 0.24, 0.38, side * 0.385, 0.045, 0.035, 0.05);
  }
}

function car(k, variant) {
  shell(k, 'base', true);
  if (variant === 2) {
    // Pickup, with a crate in the back.
    k.cabin(-0.16, 0.42, 0.3, 0.34, 0.17, 0.17, 0.06);
    k.add(surround({ x0: -0.8, x1: -0.2, w: 0.32, r: 0.06 }, { x0: -0.74, x1: -0.26, w: 0.25, r: 0.03 }, 0.33, 0.12, k.corner), 'base');
    k.block('dark', -0.78, -0.22, 0.295, 0.33, 0.36, 0.02); k.block('light', -0.66, -0.36, 0.15, 0.35, 0.5, 0.03, 0.04);
    return;
  }
  k.block('light', 0.42, 0.72, 0.13, 0.34, 0.362, 0.05);
  if (variant === 0) { k.cabin(-0.56, 0.36, 0.305, 0.34, 0.17, 0.24, 0.18); k.block('light', -0.8, -0.62, 0.2, 0.34, 0.362, 0.05); }
  else {
    // Estate, with roof rails and a roof box.
    k.cabin(-0.79, 0.34, 0.31, 0.34, 0.18, 0.22, 0.08);
    for (const side of [-1, 1]) k.block('dark', -0.66, 0.06, 0.018, 0.56, 0.6, 0.015, side * 0.2);
    k.block('base', -0.56, -0.1, 0.12, 0.56, 0.66, 0.06);
  }
}

function truck(k, variant) {
  k.wheels([-1.02, -0.68, 0.98], 0.17, 0.335);
  k.block('dark', -1.36, 1.36, 0.31, 0.12, 0.25, 0.05);
  k.add(loft([{ y: 0.16, x0: 0.72, x1: 1.37, w: 0.375, r: 0.09 }, { y: 0.42, x0: 0.72, x1: 1.38, w: 0.38, r: 0.1 }, { y: 0.45, x0: 0.73, x1: 1.36, w: 0.365, r: 0.1 }], k.corner), 'light');
  k.cabin(0.73, 1.35, 0.36, 0.44, 0.2, 0.17, 0.02);
  k.block('dark', 0.82, 1.02, 0.2, 0.67, 0.72, 0.05);
  for (const side of [-1, 1]) { k.ball('lamp', 1.36, 0.3, side * 0.26, 0.04, 0.05, 0.07); k.block('tail', -1.4, -1.34, 0.06, 0.24, 0.34, 0.015, side * 0.27); k.block('dark', 1.12, 1.2, 0.035, 0.46, 0.6, 0.02, side * 0.42); }
  if (variant === 0) {
    // Container, with ribs across the roof and dark corner posts.
    k.block('base', -1.38, 0.64, 0.385, 0.25, 0.82, 0.03);
    for (let x = -1.24; x < 0.55; x += 0.215) k.block('light', x, x + 0.09, 0.35, 0.81, 0.845, 0.02);
    for (const x of [-1.38, 0.58]) k.block('dark', x, x + 0.06, 0.39, 0.25, 0.84, 0.015);
  } else if (variant === 1) {
    // Tanker, with bands and filler caps.
    const tank = k.flat ? new THREE.CylinderGeometry(0.36, 0.36, 1.96, 8).rotateY(Math.PI / 8) : new THREE.CapsuleGeometry(0.36, 1.28, 10, 28);
    k.add(tank.rotateZ(Math.PI / 2), 'base', -0.37, 0.58, 0);
    for (const x of [-0.98, -0.37, 0.24]) k.add(new THREE.CylinderGeometry(0.368, 0.368, 0.055, k.flat ? 8 : 32).rotateY(k.flat ? Math.PI / 8 : 0).rotateZ(Math.PI / 2), 'light', x, 0.58, 0);
    for (const x of [-0.68, -0.07]) k.add(new THREE.CylinderGeometry(0.1, 0.11, 0.08, k.flat ? 8 : 24), 'dark', x, 0.95, 0);
    k.block('dark', -1.2, 0.5, 0.025, 0.92, 0.95, 0.01);
  } else {
    // Tipper, with a load of rubble.
    k.add(surround({ x0: -1.36, x1: 0.62, w: 0.365, r: 0.05 }, { x0: -1.28, x1: 0.54, w: 0.29, r: 0.03 }, 0.25, 0.47, k.corner), 'base');
    k.block('dark', -1.33, 0.59, 0.335, 0.27, 0.5, 0.02);
    for (let i = 0; i < 26; i++) { const x = -1.12 + (i % 9) * 0.19, z = (Math.floor(i / 9) - 1) * 0.17, s = 0.1 + (i * 7 % 5) * 0.012; k.add(new THREE.IcosahedronGeometry(s, 0), i % 4 ? 'light' : 'base', x, 0.54 + (z ? 0 : 0.06), z).rotation.set(i, i * 2, i * 3); }
  }
}

function cabrio(k) {
  const gold = material('gold', k.flat, { color: '#ffc935', metalness: 1, roughness: 0.17, clearcoat: 0.6, clearcoatRoughness: 0.1 });
  const leather = material('leather', k.flat, { color: '#a02c44', roughness: 0.55, clearcoat: 0.2 }), hood = material('hood', k.flat, { color: '#4b2a33', roughness: 0.9, clearcoat: 0 });
  shell(k, gold, false);
  k.add(loft([{ y: 0.17, x0: -0.86, x1: 0.86, w: 0.365, nose: 0.335, r: 0.19 }, { y: 0.22, x0: -0.86, x1: 0.86, w: 0.37, nose: 0.335, r: 0.2 }], k.corner), gold);
  // The cockpit is a real opening, with the seats set down inside it.
  k.add(surround({ x0: -0.84, x1: 0.83, w: 0.35, nose: 0.315, r: 0.2 }, { x0: -0.5, x1: 0.24, w: 0.265, r: 0.07 }, 0.21, 0.15, k.corner), gold);
  // A crowned bonnet and rear deck bend the reflections into streaks, which is what makes the gold look like metal.
  const crown = (x0, x1, w, nose, rise) => k.add(loft(Array.from({ length: k.flat ? 3 : 9 }, (_, i, n = k.flat ? 2 : 8) => { const t = i / n * 0.86, inset = 1 - Math.sqrt(1 - t * t); return { y: 0.345 + rise * t, x0: x0 + inset * (x1 - x0) * 0.55, x1: x1 - inset * (x1 - x0) * 0.35, w: w * (1 - inset * 1.25), nose: nose * (1 - inset * 1.25), r: 0.1 * (1 - inset) }; }), k.corner), gold);
  crown(0.27, 0.81, 0.31, 0.27, 0.075); crown(-0.83, -0.68, 0.29, 0.3, 0.03);
  k.block(hood, -0.5, 0.24, 0.27, 0.2, 0.225, 0.05);
  for (const side of [-1, 1]) { k.block(leather, -0.2, 0.04, 0.1, 0.22, 0.31, 0.04, side * 0.13); k.block(leather, -0.26, -0.18, 0.1, 0.22, 0.45, 0.03, side * 0.13); }
  k.block(leather, -0.47, -0.34, 0.22, 0.22, 0.33, 0.04); k.block(hood, -0.68, -0.49, 0.27, 0.35, 0.43, 0.06);
  k.add(new THREE.TorusGeometry(0.065, 0.013, 8, k.flat ? 8 : 24).rotateY(Math.PI / 2).rotateZ(0.5), hood, 0.13, 0.37, 0.13);
  const screen = material('screen', k.flat, { color: '#cdefff', roughness: 0.05, transparent: true, opacity: 0.55 });
  k.add(new THREE.BoxGeometry(0.018, 0.2, 0.56).rotateZ(0.75), screen, 0.21, 0.42, 0);
  k.add(new THREE.CylinderGeometry(0.016, 0.016, 0.58, 8).rotateX(Math.PI / 2), gold, 0.142, 0.495, 0);
}

function cone(k) {
  const orange = material('cone', k.flat, { color: '#ff7a24', roughness: 0.55 }), white = material('band', k.flat, { color: '#ffffff', roughness: 0.4 }), sides = k.flat ? 8 : 32;
  k.block(orange, -0.34, 0.34, 0.34, 0.02, 0.09, 0.08);
  [[0.25, 0.195, 0.09, 0.25, orange], [0.195, 0.135, 0.25, 0.42, white], [0.135, 0.09, 0.42, 0.55, orange], [0.09, 0.05, 0.55, 0.67, white]].forEach(([r0, r1, y0, y1, mat]) => k.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, sides), mat, 0, (y0 + y1) / 2, 0));
}

const prototypes = new Map();
/** Returns a copy of a model. Copies share geometry and materials, so repeats cost almost nothing. */
function model(kind, variant, color, look) {
  const key = [kind, variant, color, look.model, look.palette].join('|');
  if (!prototypes.has(key)) {
    const k = kit(look.model === 'F2', color < 0 ? { base: '#e8ad2e', light: '#ffe08a', dark: '#6b4a10' } : shades(color, look.palette));
    ({ car, truck, cabrio, cone })[kind](k, variant);
    prototypes.set(key, k.group);
  }
  return prototypes.get(key).clone();
}

// --- Surroundings -----------------------------------------------------------------------------------------------

function barriers() {
  const group = new THREE.Group(), profile = new THREE.Shape([[-0.17, 0], [-0.17, 0.06], [-0.105, 0.16], [-0.06, 0.46], [0.06, 0.46], [0.105, 0.16], [0.17, 0.06], [0.17, 0]].map(p => new THREE.Vector2(...p)));
  const concrete = ['#dedbd3', '#d3d0c8', '#e6e3dc'].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.92 })), reflector = new THREE.MeshStandardMaterial({ color: '#ffb300', emissive: '#ff9a00', emissiveIntensity: 0.4 });
  let count = 0;
  const run = (x, z, length, pieces, along) => {
    const each = length / pieces;
    for (let i = 0; i < pieces; i++) {
      const piece = new THREE.Group(), body = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: each - 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).translate(0, 0.012, 0.035 - each / 2), concrete[count++ % 3]);
      piece.add(body); for (const at of [-0.28, 0.28]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.1), reflector); r.position.set(0, 0.485, at * each); piece.add(r); }
      piece.traverse(o => { o.castShadow = o.receiveShadow = true; });
      const at = (i + 0.5) * each; piece.position.set(along ? x + at : x, 0, along ? z : z + at); if (along) piece.rotation.y = Math.PI / 2; group.add(piece);
    }
  };
  // The right side leaves the cabrio's lane open, and 2 more pieces line the way out.
  run(-0.38, -0.21, 6.76, 4, true); run(-0.38, N + 0.21, 6.76, 4, true); run(-0.21, -0.03, 6.06, 4, false);
  run(N + 0.21, -0.03, LANE - 0.02, 1, false); run(N + 0.21, LANE + 1.05, N - LANE - 1.02, 2, false);
  run(N + 0.38, LANE - 0.22, 1.9, 1, true); run(N + 0.38, LANE + 1.22, 1.9, 1, true);
  return group;
}

const grounds = new Map();
function ground(marks) {
  if (grounds.has(marks)) return grounds.get(marks);
  const { x, z, w, h, scale: s } = GROUND, canvas = Object.assign(document.createElement('canvas'), { width: w * s, height: h * s }), c = canvas.getContext('2d');
  c.scale(s, s); c.translate(-x, -z);
  let seed = 7; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const speckle = (n, colors, x0, z0, sw, sh) => { for (let i = 0; i < n; i++) { c.fillStyle = colors[i % colors.length]; c.globalAlpha = 0.1 + random() * 0.3; const d = 0.012 + random() * 0.026; c.fillRect(x0 + random() * sw, z0 + random() * sh, d, d); } c.globalAlpha = 1; };
  c.fillStyle = '#c9c5ba'; c.fillRect(x, z, w, h); c.strokeStyle = '#aeaa9e'; c.lineWidth = 0.018; c.beginPath();
  for (let i = x; i < x + w; i += 0.5) { c.moveTo(i, z); c.lineTo(i, z + h); } for (let i = z; i < z + h; i += 0.5) { c.moveTo(x, i); c.lineTo(x + w, i); } c.stroke();
  c.fillStyle = '#4d5158'; c.fillRect(-0.38, -0.38, N + 0.76, N + 0.76); c.fillRect(N, LANE - 0.4, 9, 1.8);
  speckle(9000, ['#8d939c', '#2c2f34', '#6b7079'], -0.38, -0.38, N + 0.76, N + 0.76); speckle(2400, ['#8d939c', '#2c2f34'], N + 0.38, LANE - 0.4, 5, 1.8);
  // The cabrio's lane is hatched from end to end, with solid edges that lead through the opening.
  c.strokeStyle = '#ffc91f'; c.lineWidth = 0.055; c.save(); c.beginPath(); c.rect(0, LANE, N, 1); c.clip(); c.beginPath();
  for (let i = -1; i <= N; i++) { c.moveTo(i, LANE); c.lineTo(i + 1, LANE + 1); c.moveTo(i + 1, LANE); c.lineTo(i, LANE + 1); } c.stroke(); c.restore();
  c.lineWidth = 0.09; c.beginPath(); c.moveTo(N + 0.4, LANE + 0.045); c.lineTo(0.045, LANE + 0.045); c.lineTo(0.045, LANE + 0.955); c.lineTo(N + 0.4, LANE + 0.955); c.stroke();
  c.setLineDash([0.24, 0.16]); c.beginPath(); for (const at of [0.045, 0.955]) { c.moveTo(N + 0.5, LANE + at); c.lineTo(N + 6, LANE + at); } c.stroke(); c.setLineDash([]);
  if (marks === 'J2') { c.strokeStyle = 'rgba(255,255,255,.42)'; c.lineWidth = 0.035; c.beginPath(); for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) if (j !== LANE && j !== LANE + 1) { c.moveTo(i - 0.09, j); c.lineTo(i + 0.09, j); c.moveTo(i, j - 0.09); c.lineTo(i, j + 0.09); } c.stroke(); }
  c.fillStyle = '#ffc91f'; c.font = '800 0.64px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(N + 0.96, LANE + 0.53); c.scale(0.92, 1.08); c.fillText('EXIT', 0, 0); c.restore();
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(x + w / 2, 0, z + h / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.95 })); mesh.receiveShadow = true;
  grounds.set(marks, mesh); return mesh;
}

// --- Rendering --------------------------------------------------------------------------------------------------
// 1 hidden WebGL canvas draws every board on the page, and each result is copied to an ordinary canvas. Browsers
// limit how many WebGL canvases can exist at once, so this lets the page show as many boards as it needs.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// A bright, uneven sky gives the gold something to reflect.
const sky = (() => {
  const s = new THREE.Scene(); s.background = new THREE.Color('#7f8ea0');
  for (const [x, y, z, w, h, d, power] of [[0, 9, 0, 1.3, 0.2, 14, 1.5], [-1.9, 9, 0, 0.8, 0.2, 14, 9], [2.3, 9, 0, 0.9, 0.2, 14, 7], [0, 9, -2.6, 14, 0.2, 0.7, 8], [0, 9, 3, 14, 0.2, 0.6, 6], [-5.5, 7, -3, 1.6, 0.2, 7, 8], [7, 8, 2, 1.6, 0.2, 8, 5], [0, 7, 7, 8, 0.2, 1.2, 5], [0, 7, -8, 9, 0.2, 1.4, 4], [0, -4, 0, 20, 0.2, 20, 0.25]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power * 0.95) })); m.position.set(x, y, z); s.add(m); }
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.02).texture;
})();

export class Stage {
  /** `parts` places models freely for a close-up; otherwise the stage shows a level inside its barriers. */
  constructor(parts = null, area = { x0: -MARGIN, x1: N + EXIT_ROAD, z0: -MARGIN, z1: N + MARGIN }) {
    Object.assign(this, { parts, area, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(24, 1, 1, 80), movable: new Map() });
    this.scene.environment = sky; this.scene.environmentIntensity = 0.62;
    const cx = (area.x0 + area.x1) / 2, cz = (area.z0 + area.z1) / 2, sun = new THREE.DirectionalLight('#fff4e2', 2.5);
    this.centre = new THREE.Vector3(cx, 0, cz); sun.position.set(cx - 5, 10, cz - 5.5); sun.target.position.copy(this.centre); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 }); sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
    this.models = new THREE.Group(); this.scene.add(sun, sun.target, new THREE.HemisphereLight('#eaf3ff', '#8d8a80', 0.75), this.models);
    if (!parts) this.scene.add(barriers());
  }

  set(level, look) {
    this.models.clear(); this.movable.clear(); this.look = look;
    if (this.floor) this.scene.remove(this.floor);
    if (this.parts) this.floor = this.floor ?? Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5a5f67', roughness: 0.95 })), { receiveShadow: true });
    // A mesh can only belong to 1 scene, so each stage takes its own copy of the shared ground.
    else this.floor = ground(look.marks).clone();
    this.scene.add(this.floor);
    if (this.parts) { for (const p of this.parts) { const m = model(p.kind, p.variant, p.color, look); m.position.set(p.x, 0, p.z); this.models.add(m); } return; }
    for (const i of level.cones) { const m = model('cone', 0, 0, look); m.position.set(i % N + 0.5, 0, Math.floor(i / N) + 0.5); this.models.add(m); }
    for (const v of level.vehicles) { const m = model(v.kind, v.variant, v.color, look); m.rotation.y = (v.vertical ? -Math.PI / 2 : 0) + (v.flip ? Math.PI : 0); this.models.add(m); this.movable.set(v.id, { v, m }); }
  }

  place(at, active) {
    for (const [id, { v, m }] of this.movable) { const along = (at[id] ?? v.pos) + v.len / 2, across = v.line + 0.5; m.position.set(v.vertical ? across : along, id === active ? 0.14 : 0, v.vertical ? along : across); }
  }

  /** Moves the camera just far enough back that the whole area fits. */
  frame(ratio) {
    const { x0, x1, z0, z1 } = this.area, tilt = this.look.camera === 'G2' ? 0.6 : 0, { camera, centre } = this;
    camera.aspect = ratio; camera.up.set(0, 0, -1); camera.updateProjectionMatrix();
    const p = new THREE.Vector3(), aim = centre.clone(), corners = () => [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => { p.set(x, 0, z).project(camera); return [p.x, p.y]; });
    for (let round = 0; round < 6; round++) {
      let near = 5, far = 70;
      for (let i = 0; i < 18; i++) {
        const d = (near + far) / 2; camera.position.set(aim.x, d * Math.cos(tilt), aim.z + d * Math.sin(tilt)); camera.lookAt(aim); camera.updateMatrixWorld();
        if (corners().every(([x, y]) => Math.abs(x) <= 1 && Math.abs(y) <= 1)) far = d; else near = d;
      }
      // A tilted view is not symmetrical, so aim again at the middle of what is actually visible.
      const ys = corners().map(c => c[1]); aim.z -= (Math.max(...ys) + Math.min(...ys)) * (z1 - z0) / 4;
    }
  }

  draw(canvas, { at = {}, active = null } = {}) {
    const width = canvas.clientWidth; if (!width) return;
    const { x0, x1, z0, z1 } = this.area, pixels = Math.round(width * Math.min(devicePixelRatio || 1, 2)), ratio = (x1 - x0) / ((z1 - z0) * (this.look.camera === 'G2' ? 0.75 : 1)), height = Math.round(pixels / ratio);
    if (canvas.width !== pixels || canvas.height !== height) { canvas.width = pixels; canvas.height = height; }
    const size = renderer.getSize(new THREE.Vector2()); if (size.x !== pixels || size.y !== height) renderer.setSize(pixels, height, false);
    if (this.framed !== ratio) { this.frame(ratio); this.framed = ratio; }
    this.place(at, active); renderer.render(this.scene, this.camera);
    canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
  }

  ray(canvas, event) {
    const r = canvas.getBoundingClientRect(), caster = new THREE.Raycaster();
    caster.setFromCamera(new THREE.Vector2((event.clientX - r.left) / r.width * 2 - 1, 1 - (event.clientY - r.top) / r.height * 2), this.camera); return caster.ray;
  }
  /** Finds the point under the pointer, at the height of a typical bonnet. */
  point(canvas, event) { return this.ray(canvas, event).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), new THREE.Vector3()); }
  /** Finds the vehicle nearest the camera under the pointer, treating each as a box that fills its cells. */
  pick(canvas, event) {
    const ray = this.ray(canvas, event), hit = new THREE.Vector3(); let best = null, nearest = Infinity;
    for (const { v, m } of this.movable.values()) {
      const half = new THREE.Vector3(v.vertical ? 0.48 : v.len / 2, 0, v.vertical ? v.len / 2 : 0.48), box = new THREE.Box3(m.position.clone().sub(half), m.position.clone().add(half)); box.max.y = v.len === 3 ? 0.7 : 0.4;
      if (ray.intersectBox(box, hit) && hit.distanceTo(ray.origin) < nearest) { nearest = hit.distanceTo(ray.origin); best = v; }
    }
    return best;
  }
}
