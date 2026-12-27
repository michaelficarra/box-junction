// The road, the barriers, and the camera, plus drawing and picking. The vehicles themselves are in models.js.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { N } from './level.js';
import { VARIANTS, gold, model } from './models.js';

const LANE = 2;
/** The furthest the view can tilt away from straight down, in radians. */
export const MAX_TILT = 0.6;
// The visible area: the 6x6 play area, its barriers, and enough exit road for the front half of the cabrio.
const BOARD = { x0: -0.5, x1: N + 1.55, z0: -0.5, z1: N + 0.5, h: 0 };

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
  // The right side leaves the cabrio's lane open, and more pieces line the way out.
  run(-0.38, -0.21, 6.76, 4, true); run(-0.38, N + 0.21, 6.76, 4, true); run(-0.21, -0.03, 6.06, 4, false);
  run(N + 0.21, -0.03, LANE - 0.02, 1, false); run(N + 0.21, LANE + 1.05, N - LANE - 1.02, 2, false);
  run(N + 0.38, LANE - 0.22, 6.4, 4, true); run(N + 0.38, LANE + 1.22, 6.4, 4, true);
  return group;
}

const texture = (canvas, repeat = 1) => { const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(repeat, repeat); return map; };
const ground = (w, h, map, y, more) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.95, ...more })); mesh.position.y = y; mesh.receiveShadow = true; return mesh; };

/** Asphalt that reaches far enough to fill the view when it is tilted. It repeats every 5 cells, without a visible seam. */
const asphalt = (() => {
  const size = 1000, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = canvas.getContext('2d');
  let seed = 7; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  c.fillStyle = '#4d5158'; c.fillRect(0, 0, size, size);
  // Specks near an edge are drawn again on the opposite side, which hides the seam.
  for (let i = 0; i < 6000; i++) { c.fillStyle = ['#8d939c', '#2c2f34', '#6b7079'][i % 3]; c.globalAlpha = 0.1 + random() * 0.3; const d = 2.4 + random() * 5.2, x = random() * size, y = random() * size; for (const dx of [0, -size]) for (const dy of [0, -size]) c.fillRect(x + dx, y + dy, d, d); }
  return ground(60, 60, texture(canvas, 12), 0);
})();

/** The painted markings: a dashed line on each side of the cabrio's lane, a cross at each cell corner, and EXIT. */
const markings = (() => {
  const w = N + 7, h = N + 0.8, s = 200, canvas = Object.assign(document.createElement('canvas'), { width: w * s, height: h * s }), c = canvas.getContext('2d');
  c.scale(s, s); c.translate(0.4, 0.4);
  // 1 dash is centred on each cell, so that the gaps line up with the crosses.
  c.strokeStyle = '#ffc91f'; c.lineWidth = 0.085; c.setLineDash([0.56, 0.44]); c.beginPath(); for (const z of [LANE, LANE + 1]) { c.moveTo(0.22, z); c.lineTo(N + 6.5, z); } c.stroke(); c.setLineDash([]);
  c.strokeStyle = 'rgba(255,255,255,.42)'; c.lineWidth = 0.035; c.beginPath(); for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { c.moveTo(i - 0.09, j); c.lineTo(i + 0.09, j); c.moveTo(i, j - 0.09); c.lineTo(i, j + 0.09); } c.stroke();
  c.fillStyle = '#ffc91f'; c.font = '800 0.7px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.translate(N + 0.95, LANE + 0.54); c.scale(0.82, 1.05); c.fillText('EXIT', 0, 0);
  const mesh = ground(w, h, texture(canvas), 0.002, { transparent: true, depthWrite: false }); mesh.position.x = w / 2 - 0.4; mesh.position.z = h / 2 - 0.4; return mesh;
})();

// 1 hidden WebGL canvas draws every picture on the page, and each result is copied to an ordinary canvas. Browsers
// limit how many WebGL canvases can exist at once, so this lets the page show as many pictures as it needs.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

/** Builds surroundings for shiny surfaces to reflect, from panels of [x, y, z, width, height, depth, brightness, turn]. `blur` is in radians. */
function surroundings(background, panels, blur = 0.01) {
  const s = new THREE.Scene(); s.background = new THREE.Color(background);
  for (const [x, y, z, w, h, d, power, turn = 0] of panels) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power * 0.95) })); m.position.set(x, y, z); m.rotation.y = turn; s.add(m); }
  return new THREE.PMREMGenerator(renderer).fromScene(s, blur).texture;
}
// Paint, glass, and chrome reflect a bright sky, with panels round the horizon for when the view is tilted.
const sky = surroundings('#7f8ea0', [[0, 9, 0, 1.3, 0.2, 14, 1.5], [-1.9, 9, 0, 0.8, 0.2, 14, 9], [2.3, 9, 0, 0.9, 0.2, 14, 7], [-5.5, 7, -3, 1.6, 0.2, 7, 8], [7, 8, 2, 1.6, 0.2, 8, 5], [0, 7, 7, 8, 0.2, 1.2, 5], [0, 7, -8, 9, 0.2, 1.4, 4], [0, 2.5, 11, 16, 3, 0.2, 2.4], [0, 2.5, -11, 16, 3, 0.2, 2.4], [12, 2.5, 0, 0.2, 3, 16, 2.4], [-12, 2.5, 0, 0.2, 3, 16, 2.4], [0, -4, 0, 20, 0.2, 20, 0.25]]);
// The gold has a warm, dim studio to itself, with 1 broad and 1 narrow light slanting overhead. A smooth panel gathers in a
// wide sweep of its surroundings, so more lights than this would look like wood grain. Reflections depend on where the
// cabrio is, so the highlights slide across it as it drives.
gold.envMap = surroundings('#a5997f', [[0, 9.4, 0, 12, 0.2, 14, 0.62], [-2.3, 9, 0, 1.7, 0.2, 18, 2.6, 0.6], [2.6, 9, 0, 0.6, 0.2, 18, 4.5, 0.6], [0, 3.2, 11, 18, 1.8, 0.2, 5], [0, 3.2, -11, 18, 1.8, 0.2, 5], [12, 3, 0, 0.2, 1.6, 16, 4], [-12, 3, 0, 0.2, 1.6, 16, 4]], 0.05);

/** A white outline on the road, which marks the vehicle that was chosen from the keyboard. */
const outlines = Object.fromEntries([2, 3].map(length => {
  const path = (Type, inset, r) => { const x = length / 2 - inset, y = 0.5 - inset, p = new Type(); p.moveTo(-x + r, -y); for (const [cx, cy, from] of [[x - r, r - y, -0.5], [x - r, y - r, 0], [r - x, y - r, 0.5], [r - x, r - y, 1]]) p.absarc(cx, cy, r, from * Math.PI, (from + 0.5) * Math.PI); return p; };
  const shape = path(THREE.Shape, 0.01, 0.14); shape.holes.push(path(THREE.Path, 0.06, 0.1));
  return [length, new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, 0.004, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }))];
}));

/** A lit scene. When `single`, it shows a single model on bare tarmac; otherwise it shows a whole level. */
export class Stage {
  constructor(single = false) {
    Object.assign(this, { single, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(24, 1, 1, 90), movable: new Map(), models: new THREE.Group(), area: BOARD });
    this.scene.environment = sky; this.scene.environmentIntensity = 0.62;
    const cx = single ? 0 : 3.5, cz = single ? 0 : 3, reach = single ? 2.6 : 7, sun = new THREE.DirectionalLight('#fff4e2', 2.5);
    sun.position.set(cx - 5, 10, cz + (single ? 5 : -5.5)); sun.target.position.set(cx, 0, cz); sun.castShadow = true; sun.shadow.mapSize.setScalar(single ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 30 }); sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
    this.scene.add(sun, sun.target, new THREE.HemisphereLight('#eaf3ff', '#8d8a80', 0.75), this.models);
    if (single) { const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5a5f67', roughness: 0.95 })); floor.receiveShadow = true; this.scene.add(floor); }
    else this.scene.add(barriers(), asphalt.clone(), markings.clone());
  }

  show(kind, variant, color) {
    const half = kind === 'truck' ? 1.42 : 0.95; this.models.clear(); this.models.add(model(kind, variant, color)); this.area = { x0: -half, x1: half, z0: -0.46, z1: 0.46, h: 0.62 };
  }

  /** Places a level's cones and vehicles. `shift` varies which variant comes first, so that levels differ. */
  set(level, shift = 0) {
    this.models.clear(); this.movable.clear();
    for (const i of level.cones) { const m = model('cone', 0, 0); m.position.set(i % N + 0.5, 0, Math.floor(i / N) + 0.5); this.models.add(m); }
    for (const v of level.vehicles) { const m = model(v.kind, (v.order + shift) % VARIANTS[v.kind].length, v.color); m.rotation.y = (v.vertical ? -Math.PI / 2 : 0) + (v.flip ? Math.PI : 0); this.models.add(m); this.movable.set(v.id, { v, m }); }
  }

  /** Points the camera from `tilt` radians away from vertical, `turn` radians round, at just the distance that fits. */
  frame(ratio, tilt, turn) {
    const key = [ratio.toFixed(3), tilt, turn, this.area.x1, this.area.h].join(); if (key === this.framed) return; this.framed = key;
    const { camera, area: { x0, x1, z0, z1, h } } = this, aim = new THREE.Vector3((x0 + x1) / 2, h / 2, (z0 + z1) / 2), p = new THREE.Vector3(), away = new THREE.Vector3(Math.sin(tilt) * Math.sin(turn), Math.cos(tilt), Math.sin(tilt) * Math.cos(turn)), up = new THREE.Vector3(-Math.sin(turn), 0, -Math.cos(turn)), right = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    camera.aspect = ratio; camera.up.copy(up); camera.updateProjectionMatrix();
    // A single model is seen from a fixed distance, so that it stays the same size while it is being turned.
    if (this.single) { aim.set(0, 0.3, 0); camera.position.copy(aim).addScaledVector(away, x1 * 1.2 / (Math.tan(camera.fov * Math.PI / 360) * ratio)); camera.lookAt(aim); camera.updateMatrixWorld(); return; }
    const corners = () => [x0, x1].flatMap(x => [z0, z1].flatMap(z => (h ? [0, h] : [0]).map(y => { p.set(x, y, z).project(camera); return [p.x, p.y]; })));
    for (let round = 0; round < 6; round++) {
      let near = 2, far = 80;
      for (let i = 0; i < 18; i++) { const d = (near + far) / 2; camera.position.copy(aim).addScaledVector(away, d); camera.lookAt(aim); camera.updateMatrixWorld(); if (corners().every(([x, y]) => Math.abs(x) <= 1 && Math.abs(y) <= 1)) far = d; else near = d; }
      // A tilted view is not symmetrical, so aim again at the middle of what is actually visible.
      const seen = corners(), mid = i => (Math.max(...seen.map(c => c[i])) + Math.min(...seen.map(c => c[i]))) / 2; aim.addScaledVector(up, mid(1) * (z1 - z0) / 2).addScaledVector(right, mid(0) * (x1 - x0) / 2);
    }
  }

  draw(canvas, { at = {}, active = null, tilt = 0, turn = 0, ratio = (BOARD.x1 - BOARD.x0) / (BOARD.z1 - BOARD.z0) } = {}) {
    const width = canvas.clientWidth; if (!width) return;
    const pixels = Math.round(width * Math.min(devicePixelRatio || 1, 2)), height = Math.round(pixels / ratio);
    if (canvas.width !== pixels || canvas.height !== height) { canvas.width = pixels; canvas.height = height; }
    const size = renderer.getSize(new THREE.Vector2()); if (size.x !== pixels || size.y !== height) renderer.setSize(pixels, height, false);
    this.frame(ratio, tilt, turn);
    for (const [id, { v, m }] of this.movable) { const along = (at[id] ?? v.pos) + v.len / 2, across = v.line + 0.5; m.position.set(v.vertical ? across : along, 0, v.vertical ? along : across); }
    const chosen = this.movable.get(active), outline = chosen && outlines[chosen.v.len].clone();
    if (outline) { outline.position.copy(chosen.m.position); outline.rotation.copy(chosen.m.rotation); this.scene.add(outline); }
    renderer.render(this.scene, this.camera); if (outline) this.scene.remove(outline); canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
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
