// Canvas artwork for the mockups: 3 vehicle styles (A1-A3) and 3 board treatments (B1-B3).
// All artwork is original and drawn from code. Lengths are fractions of `s`, the size of 1 cell in pixels.

// The fixed colour sequence. Vehicles take these in reading order of the start position, so a level always
// looks the same. Dark and light alternate, so consecutive vehicles differ in lightness as well as hue. The
// sequence leaves out greys, black, and brown, which blend into the road, and yellow and orange, which compete
// with the cabrio, the road paint, and the cones. No level has more than 15 vehicles besides the cabrio.
export const SEQUENCE = [
  ['Cobalt', '#1f5ae0'], ['Mint', '#8fe3c4'], ['Crimson', '#c81e3a'], ['Sky', '#6fc3f7'], ['Forest', '#138a4e'],
  ['Pink', '#f79ac6'], ['Violet', '#7a3fd0'], ['Pearl', '#f7f6f2'], ['Teal', '#0b8f9c'], ['Lilac', '#c4a6f5'],
  ['Magenta', '#c41a8c'], ['Lime', '#a4d63c'], ['Rust', '#a34a28'], ['Coral', '#f5806e'], ['Turquoise', '#2fd0cf'],
];
export const GOLD = '#d9a832';
const GOLD_BANDS = [[0, '#8a6414'], [0.18, '#e2b84a'], [0.36, '#fff2bf'], [0.52, '#d9a832'], [0.74, '#93690f'], [1, '#f0cf6e']];
const CONE = '#f26a1b';
const YELLOW = '#f5c400';

export const N = 6;
const EXIT_ROW = 2;
// Pavement around the junction, and the length of the exit road, in cells.
export const MARGIN = 0.42;
export const EXIT_ROAD = 1.5;
export const BOARD_W = MARGIN + N + EXIT_ROAD;
export const BOARD_H = N + MARGIN * 2;

/** Mixes a hex colour towards white (amount > 0) or black (amount < 0). */
function shade(hex, amount) {
  const target = amount > 0 ? 255 : 0, k = Math.abs(amount);
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + target * k).toString(16).padStart(2, '0')).join('');
}

/** A small seeded generator, so textures are identical on every redraw. */
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Reads a 36-character board: `o` empty, `x` cone, `A` the cabrio, and other letters for other vehicles. */
export function parse(board) {
  const vehicles = new Map(), cones = [];
  [...board].forEach((c, i) => {
    if (c === 'x') cones.push(i);
    if (c === 'x' || c === 'o') return;
    if (vehicles.has(c)) { vehicles.get(c).len++; return; }
    const vertical = i % N === N - 1 || board[i + 1] !== c;
    vehicles.set(c, { id: c, vertical, line: vertical ? i % N : Math.floor(i / N), pos: vertical ? Math.floor(i / N) : i % N, len: 1 });
  });
  let next = 0;
  for (const v of vehicles.values()) {
    v.kind = v.id === 'A' ? 'cabrio' : v.len === 3 ? 'truck' : 'car';
    v.variant = next % 3;
    v.color = v.kind === 'cabrio' ? GOLD : SEQUENCE[next++ % SEQUENCE.length][1];
    // Some vehicles face the other way, for variety. The cabrio always faces the exit.
    v.flip = v.kind !== 'cabrio' && (v.line + v.pos + next) % 2 === 1;
  }
  return { vehicles: [...vehicles.values()], cones };
}

// --- Vehicles -------------------------------------------------------------------------------------------------
// Each painter draws at the origin, with the vehicle's front towards +x. `lit` is the side (-1 or +1 in local y)
// that faces the light at the top left of the board, so that shading stays consistent for every rotation.

function box(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

function paint(c, v, hl, hw, lit, metallic = true) {
  if (v.kind === 'cabrio' && metallic) {
    const g = c.createLinearGradient(-hl, lit * hw, hl, -lit * hw);
    GOLD_BANDS.forEach(([at, color]) => g.addColorStop(at, color));
    return g;
  }
  const g = c.createLinearGradient(0, lit * hw, 0, -lit * hw);
  g.addColorStop(0, shade(v.color, 0.42)); g.addColorStop(0.3, v.color); g.addColorStop(1, shade(v.color, -0.32));
  return g;
}

function glass(c, points) {
  c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
}

/** A1: glossy scale models with soft shading. */
function dieCast(c, v, s, lit) {
  const hl = v.len * s / 2 - s * 0.08, hw = s * (v.kind === 'truck' ? 0.4 : 0.37), dark = shade(v.color, -0.55);
  c.fillStyle = '#15181c';
  for (const x of v.kind === 'truck' ? [-0.72, -0.45, 0.68] : [-0.58, 0.56]) for (const side of [-1, 1]) { box(c, x * hl - s * 0.12, side * hw - s * 0.05, s * 0.24, s * 0.1, s * 0.03); c.fill(); }
  const windows = c.createLinearGradient(-hl, -hw, hl, hw);
  windows.addColorStop(0, '#5f7c90'); windows.addColorStop(0.5, '#1d2a35'); windows.addColorStop(1, '#3d5566');
  const lamps = (front, rear) => {
    for (const side of [-1, 1]) {
      c.fillStyle = '#fff7d6'; c.beginPath(); c.ellipse(front, side * hw * 0.68, s * 0.035, s * 0.075, 0, 0, 7); c.fill();
      c.fillStyle = '#e0203a'; box(c, rear, side * hw * 0.68 - s * 0.07, s * 0.04, s * 0.14, s * 0.015); c.fill();
    }
  };
  c.lineWidth = Math.max(1, s * 0.018); c.strokeStyle = dark;

  if (v.kind === 'truck') {
    const cab = s * 0.68;
    c.fillStyle = '#2a2e34'; box(c, -hl, -hw * 0.6, hl * 2 - s * 0.1, hw * 1.2, s * 0.04); c.fill();
    // Load body: ribbed box, tarpaulin, or tanker.
    const bx = -hl, bw = hl * 2 - cab - s * 0.07;
    c.fillStyle = paint(c, v, hl, hw, lit); box(c, bx, -hw, bw, hw * 2, v.variant === 2 ? s * 0.3 : s * 0.06); c.fill(); c.stroke();
    c.globalAlpha = 0.35; c.strokeStyle = shade(v.color, -0.6);
    if (v.variant === 0) for (let x = bx + s * 0.2; x < bx + bw - s * 0.08; x += s * 0.2) { c.beginPath(); c.moveTo(x, -hw * 0.9); c.lineTo(x, hw * 0.9); c.stroke(); }
    if (v.variant === 1) for (let x = bx + s * 0.32; x < bx + bw; x += s * 0.36) { c.beginPath(); c.moveTo(x, -hw); c.quadraticCurveTo(x + s * 0.12, 0, x, hw); c.stroke(); }
    if (v.variant === 2) for (const at of [0.25, 0.5, 0.75]) { c.beginPath(); c.arc(bx + bw * at, 0, s * 0.1, 0, 7); c.stroke(); }
    c.globalAlpha = 1; c.strokeStyle = dark;
    c.fillStyle = paint(c, v, hl, hw, lit); box(c, hl - cab, -hw * 0.94, cab, hw * 1.88, [s * 0.06, s * 0.16, s * 0.16, s * 0.06]); c.fill(); c.stroke();
    c.fillStyle = windows; glass(c, [[hl - s * 0.3, -hw * 0.7], [hl - s * 0.13, -hw * 0.8], [hl - s * 0.13, hw * 0.8], [hl - s * 0.3, hw * 0.7]]);
    c.fillStyle = shade(v.color, 0.25); box(c, hl - cab + s * 0.08, -hw * 0.6, s * 0.22, hw * 1.2, s * 0.05); c.fill();
    lamps(hl - s * 0.05, -hl);
    return;
  }

  c.fillStyle = paint(c, v, hl, hw, lit); box(c, -hl, -hw, hl * 2, hw * 2, [s * 0.18, s * 0.27, s * 0.27, s * 0.18]); c.fill(); c.stroke();
  // Bonnet creases.
  c.globalAlpha = 0.4; for (const side of [-1, 1]) { c.beginPath(); c.moveTo(hl * 0.42, side * hw * 0.5); c.lineTo(hl * 0.88, side * hw * 0.32); c.stroke(); } c.globalAlpha = 1;
  lamps(hl - s * 0.06, -hl + s * 0.01);

  if (v.kind === 'cabrio') {
    c.fillStyle = '#3a1620'; box(c, -hl * 0.56, -hw * 0.76, hl * 0.92, hw * 1.52, s * 0.1); c.fill(); c.stroke();
    c.fillStyle = '#8c2a3c'; box(c, -hl * 0.52, -hw * 0.64, hl * 0.2, hw * 1.28, s * 0.05); c.fill();
    for (const side of [-1, 1]) {
      c.fillStyle = '#b53a4f'; box(c, -hl * 0.22, side * hw * 0.38 - s * 0.12, hl * 0.3, s * 0.24, s * 0.06); c.fill();
      c.fillStyle = '#d95a6e'; box(c, -hl * 0.25, side * hw * 0.38 - s * 0.09, hl * 0.09, s * 0.18, s * 0.03); c.fill();
    }
    c.strokeStyle = '#111'; c.lineWidth = s * 0.03; c.beginPath(); c.ellipse(hl * 0.2, hw * 0.38, s * 0.03, s * 0.085, 0, 0, 7); c.stroke();
    // Folded roof, then the windscreen.
    c.fillStyle = '#2c2226'; box(c, -hl * 0.76, -hw * 0.72, hl * 0.17, hw * 1.44, s * 0.06); c.fill();
    c.fillStyle = 'rgba(190,226,240,.85)'; glass(c, [[hl * 0.3, -hw * 0.76], [hl * 0.44, -hw * 0.66], [hl * 0.44, hw * 0.66], [hl * 0.3, hw * 0.76]]);
    return;
  }

  c.fillStyle = windows; box(c, -hl * 0.66, -hw * 0.82, hl * 1.08, hw * 1.64, [s * 0.1, s * 0.16, s * 0.16, s * 0.1]); c.fill();
  c.fillStyle = paint(c, { ...v, color: shade(v.color, 0.08) }, hl, hw, lit); box(c, -hl * 0.46, -hw * 0.68, hl * 0.62, hw * 1.36, s * 0.08); c.fill();
  c.strokeStyle = shade(v.color, -0.4);
  if (v.variant === 1) for (const side of [-1, 1]) { c.beginPath(); c.moveTo(-hl * 0.42, side * hw * 0.52); c.lineTo(hl * 0.1, side * hw * 0.52); c.stroke(); }
  if (v.variant === 2) { c.fillStyle = windows; box(c, -hl * 0.24, -hw * 0.36, hl * 0.3, hw * 0.72, s * 0.04); c.fill(); }
}

/** Traces a box with cut corners, the outline shared by every A2 shape. */
function cut(c, x, y, w, h, k) {
  c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + w - k, y); c.lineTo(x + w, y + k); c.lineTo(x + w, y + h - k);
  c.lineTo(x + w - k, y + h); c.lineTo(x + k, y + h); c.lineTo(x, y + h - k); c.lineTo(x, y + k); c.closePath();
}

/** A2: flat, chunky pictograms with a white outline, like the vehicles on a road sign. */
function signage(c, v, s) {
  const hl = v.len * s / 2 - s * 0.09, hw = s * 0.39, ink = '#1b2027';
  c.fillStyle = '#fff'; cut(c, -hl, -hw, hl * 2, hw * 2, s * 0.17); c.fill();
  const e = s * 0.05, body = () => cut(c, -hl + e, -hw + e, (hl - e) * 2, (hw - e) * 2, s * 0.14);
  c.save(); body(); c.fillStyle = v.color; c.fill(); c.clip();
  if (v.kind === 'cabrio') {
    // Hard-edged reflections stand in for a metallic finish.
    for (const [x, w, color] of [[-0.9, 0.28, '#f9e39b'], [-0.42, 0.12, '#f9e39b'], [0.42, 0.3, '#f9e39b'], [0.86, 0.3, '#a87a17']]) { c.fillStyle = color; glass(c, [[x * hl, -hw], [(x + w) * hl, -hw], [(x + w - 0.3) * hl, hw], [(x - 0.3) * hl, hw]]); }
  } else { c.fillStyle = shade(v.color, -0.22); c.fillRect(-hl, hw * 0.45, hl * 2, hw); }
  c.restore();
  c.fillStyle = ink;
  if (v.kind === 'truck') {
    cut(c, hl - s * 0.36, -hw * 0.68, s * 0.19, hw * 1.36, s * 0.05); c.fill();
    c.fillRect(hl - s * 0.7, -hw + e, s * 0.07, (hw - e) * 2);
    c.fillStyle = shade(v.color, 0.45);
    if (v.variant === 0) c.fillRect(-hl * 0.84, -s * 0.05, hl * 1.2, s * 0.1);
    if (v.variant === 1) for (const x of [-0.72, -0.34, 0.04]) c.fillRect(x * hl, -hw * 0.55, s * 0.24, hw * 1.1);
    if (v.variant === 2) for (const x of [-0.6, -0.2, 0.2]) { c.beginPath(); c.arc(x * hl, 0, s * 0.12, 0, 7); c.fill(); }
  } else if (v.kind === 'cabrio') {
    cut(c, -hl * 0.6, -hw * 0.68, hl * 0.98, hw * 1.36, s * 0.09); c.fill();
    c.fillStyle = '#fff'; cut(c, hl * 0.24, -hw * 0.6, hl * 0.13, hw * 1.2, s * 0.03); c.fill();
    // Driver and passenger, seen from above.
    for (const [side, hair] of [[-1, '#e9b48f'], [1, '#a3623e']]) { c.fillStyle = hair; c.beginPath(); c.arc(-hl * 0.06, side * hw * 0.34, s * 0.095, 0, 7); c.fill(); }
  } else {
    cut(c, hl * 0.12, -hw * 0.68, hl * 0.28, hw * 1.36, s * 0.06); c.fill();
    cut(c, -hl * 0.72, -hw * 0.62, hl * 0.18, hw * 1.24, s * 0.04); c.fill();
    c.fillStyle = shade(v.color, 0.45);
    if (v.variant === 1) c.fillRect(-hl * 0.46, -s * 0.05, hl * 0.5, s * 0.1);
    if (v.variant === 2) for (const side of [-1, 1]) c.fillRect(-hl * 0.46, side * hw * 0.36 - s * 0.03, hl * 0.5, s * 0.06);
  }
}

/** A3: worn stencils, as if each vehicle were painted onto the road. Gaps are cut right through to the surface. */
function stencil(c, v, s) {
  const hl = v.len * s / 2 - s * 0.1, hw = s * 0.37;
  c.fillStyle = v.kind === 'cabrio' ? paint(c, v, hl, hw, -1) : v.color;
  box(c, -hl, -hw, hl * 2, hw * 2, v.kind === 'truck' ? s * 0.07 : [s * 0.16, s * 0.26, s * 0.26, s * 0.16]); c.fill();
  c.globalCompositeOperation = 'destination-out';
  const gap = s * 0.055;
  if (v.kind === 'truck') {
    c.fillRect(hl - s * 0.68, -hw, gap, hw * 2);
    box(c, hl - s * 0.4, -hw * 0.7, s * 0.2, hw * 1.4, s * 0.04); c.fill();
    if (v.variant === 0) c.fillRect(-hl * 0.86, -gap / 2, hl * 1.2, gap);
    if (v.variant === 1) for (const x of [-0.56, -0.16]) c.fillRect(x * hl, -hw * 0.8, gap, hw * 1.6);
    if (v.variant === 2) for (const x of [-0.6, -0.2, 0.2]) { c.beginPath(); c.arc(x * hl, 0, s * 0.1, 0, 7); c.fill(); }
  } else {
    // Windscreen, with a bridge down the middle to hold the stencil together.
    for (const side of [-1, 1]) { box(c, hl * 0.2, side > 0 ? gap / 2 : -hw * 0.74, hl * 0.2, hw * 0.74 - gap / 2, s * 0.03); c.fill(); }
    if (v.kind === 'cabrio') for (const side of [-1, 1]) { box(c, -hl * 0.3, side * hw * 0.38 - s * 0.1, hl * 0.32, s * 0.2, s * 0.06); c.fill(); box(c, -hl * 0.62, side * hw * 0.38 - s * 0.1, hl * 0.18, s * 0.2, s * 0.04); c.fill(); }
    else {
      box(c, -hl * 0.7, -hw * 0.66, hl * 0.14, hw * 1.32, s * 0.03); c.fill();
      if (v.variant === 1) c.fillRect(-hl * 0.42, -gap / 2, hl * 0.5, gap);
      if (v.variant === 2) for (const side of [-1, 1]) c.fillRect(-hl * 0.42, side * hw * 0.66, hl * 0.5, gap * 0.7);
    }
    for (const side of [-1, 1]) { c.beginPath(); c.arc(hl * 0.86, side * hw * 0.62, s * 0.05, 0, 7); c.fill(); }
  }
  const r = random(v.line * 7 + v.pos + v.len * 31);
  for (let i = 0; i < 70 * v.len; i++) { c.globalAlpha = 0.25 + r() * 0.6; c.beginPath(); c.arc((r() * 2 - 1) * hl, (r() * 2 - 1) * hw, s * (0.005 + r() * 0.014), 0, 7); c.fill(); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}

function cone(c, style, s) {
  const ring = (r, color) => { c.fillStyle = color; c.beginPath(); c.arc(0, 0, r * s, 0, 7); c.fill(); };
  if (style === 'A1') {
    c.fillStyle = '#d9540c'; box(c, -s * 0.35, -s * 0.35, s * 0.7, s * 0.7, s * 0.1); c.fill(); c.strokeStyle = '#ff9a55'; c.lineWidth = s * 0.03; box(c, -s * 0.325, -s * 0.325, s * 0.65, s * 0.65, s * 0.08); c.stroke();
    const body = c.createRadialGradient(-s * 0.09, -s * 0.11, s * 0.02, 0, 0, s * 0.29); body.addColorStop(0, '#ffb37a'); body.addColorStop(0.5, CONE); body.addColorStop(1, '#a83c05');
    ring(0.28, body); ring(0.205, '#f4f1ea'); ring(0.145, body); ring(0.08, '#ffc79b'); ring(0.04, '#5b2404');
  } else if (style === 'A2') {
    c.fillStyle = '#fff'; cut(c, -s * 0.36, -s * 0.36, s * 0.72, s * 0.72, s * 0.2); c.fill();
    c.fillStyle = CONE; cut(c, -s * 0.31, -s * 0.31, s * 0.62, s * 0.62, s * 0.17); c.fill();
    ring(0.21, '#fff'); ring(0.14, CONE); ring(0.05, '#1b2027');
  } else {
    c.strokeStyle = CONE; c.lineWidth = s * 0.075;
    box(c, -s * 0.31, -s * 0.31, s * 0.62, s * 0.62, s * 0.06); c.stroke();
    c.beginPath(); c.arc(0, 0, s * 0.18, 0, 7); c.stroke(); ring(0.07, CONE);
  }
}

// Vehicles are drawn once per size and rotation, and then copied, so dragging stays smooth. A3 also needs its own
// layer, because its gaps must cut through the vehicle without cutting through the board.
const sprites = new Map();
function sprite(style, v, s) {
  const key = [style, v.kind, v.len, v.color, v.variant, v.vertical, v.flip, v.kind === 'cone' ? 0 : v.line * 7 + v.pos, s.toFixed(2)].join('|');
  if (sprites.has(key)) return sprites.get(key);
  const size = Math.ceil(v.len * s + s * 0.2), canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), c = canvas.getContext('2d');
  c.translate(size / 2, size / 2);
  if (v.kind === 'cone') cone(c, style, s);
  else {
    c.rotate((v.vertical ? Math.PI / 2 : 0) + (v.flip ? Math.PI : 0));
    ({ A1: dieCast, A2: signage, A3: stencil })[style](c, v, s, v.vertical === v.flip ? -1 : 1);
  }
  if (sprites.size > 900) sprites.clear();
  sprites.set(key, canvas);
  return canvas;
}

// --- Boards ---------------------------------------------------------------------------------------------------

function speckle(c, x, y, w, h, s, colors, seed) {
  const r = random(seed);
  for (let i = 0; i < w * h / (s * s) * 34; i++) { c.fillStyle = colors[i % colors.length]; c.globalAlpha = 0.1 + r() * 0.28; const d = s * (0.012 + r() * 0.022); c.fillRect(x + r() * w, y + r() * h, d, d); }
  c.globalAlpha = 1;
}

function exitWord(c, s, x, y, color, size = 0.66) {
  c.fillStyle = color; c.font = `800 ${s * size}px "Barlow Condensed", "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.save(); c.translate(x, y + s * 0.04); c.scale(1, 1.18); c.fillText('EXIT', 0, 0); c.restore();
}

/** Diagonal hatching clipped to an area. Lines meet at the corners and the centre of every cell. */
function hatch(c, x, y, w, h, s, width) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.lineWidth = width; c.beginPath();
  for (let k = -N * 2; k <= N * 2; k++) { c.moveTo(x + k * s, y); c.lineTo(x + k * s + h, y + h); c.moveTo(x + k * s, y); c.lineTo(x + k * s - h, y + h); }
  c.stroke(); c.restore();
}

function drawBoard(c, style, s) {
  const x = MARGIN * s, y = MARGIN * s, side = N * s, W = BOARD_W * s, H = BOARD_H * s, ey = y + EXIT_ROW * s, detail = s > 22;
  const road = grow => { c.beginPath(); c.roundRect(x - grow, y - grow, side + grow * 2, side + grow * 2, s * 0.12); c.rect(x + side, ey - grow, W, s + grow * 2); };
  const ex = x + side + EXIT_ROAD * s * 0.5;
  c.lineCap = 'butt';

  if (style === 'B1') {
    c.fillStyle = '#cfccc4'; c.fillRect(0, 0, W, H);
    if (detail) { c.strokeStyle = '#b5b2a9'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < W; i += s * 0.42) { c.moveTo(i, 0); c.lineTo(i, H); } for (let i = 0; i < H; i += s * 0.42) { c.moveTo(0, i); c.lineTo(W, i); } c.stroke(); }
    c.fillStyle = '#f0eee8'; road(s * 0.1); c.fill();
    c.save(); c.fillStyle = '#565b62'; road(0); c.fill(); c.clip(); if (detail) speckle(c, 0, 0, W, H, s, ['#8b9098', '#2f3338'], 5);
    c.strokeStyle = YELLOW; hatch(c, x, y, side, side, s, s * 0.05);
    c.lineWidth = s * 0.09; c.strokeRect(x + s * 0.045, y + s * 0.045, side - s * 0.09, side - s * 0.09);
    // Dashed lane edges lead out of the junction.
    c.lineWidth = s * 0.06; c.setLineDash([s * 0.24, s * 0.16]); c.beginPath(); for (const at of [0.1, 0.9]) { c.moveTo(x + side + s * 0.1, ey + s * at); c.lineTo(W, ey + s * at); } c.stroke(); c.setLineDash([]);
    c.restore(); exitWord(c, s, ex, ey + s / 2, YELLOW);
  } else if (style === 'B2') {
    c.fillStyle = '#3b3354'; c.fillRect(0, 0, W, H); if (detail) speckle(c, 0, 0, W, H, s, ['#57507a', '#2a2440'], 9);
    c.fillStyle = '#8379a6'; road(s * 0.07); c.fill();
    c.save(); c.fillStyle = '#4a4468'; road(0); c.fill(); c.clip(); if (detail) speckle(c, 0, 0, W, H, s, ['#7d76a0', '#2d2845'], 7);
    // Pools of light from 2 street lamps.
    for (const [lx, ly, r] of [[1.4, 0.9, 3.6], [6.4, 4.4, 4.2]]) { const g = c.createRadialGradient(x + lx * s, y + ly * s, 0, x + lx * s, y + ly * s, r * s); g.addColorStop(0, 'rgba(255,196,140,.5)'); g.addColorStop(1, 'rgba(255,170,120,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    c.strokeStyle = '#ffd23d'; c.lineWidth = s * 0.055; c.setLineDash([s * 0.36, s * 0.64]); c.lineDashOffset = -s * 0.32;
    c.beginPath(); for (let i = 1; i < N; i++) { c.moveTo(x, y + i * s); c.lineTo(x + side, y + i * s); c.moveTo(x + i * s, y); c.lineTo(x + i * s, y + side); } c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
    c.fillStyle = '#5c5272'; c.fillRect(x + side - s * 2, ey, s * 2, s); hatch(c, x + side - s * 2, ey, s * 2, s, s / 2, s * 0.05); c.strokeRect(x + side - s * 2, ey, s * 2, s);
    c.restore(); exitWord(c, s, ex, ey + s / 2, '#ffd23d');
  } else {
    c.fillStyle = '#0f57a8'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#ffffff'; road(s * 0.08); c.fill();
    c.save(); c.fillStyle = '#dedcd6'; road(0); c.fill(); c.clip(); if (detail) speckle(c, 0, 0, W, H, s, ['#ffffff', '#aaa79e'], 3);
    // The exit lane is painted solid, with chevrons that point the way out.
    c.fillStyle = '#f7ce2e'; c.fillRect(x, ey, W, s);
    c.strokeStyle = '#e2b400'; c.lineWidth = s * 0.13; c.beginPath(); for (let i = 0; i < N; i++) { const cx = x + (i + 0.38) * s; c.moveTo(cx, ey + s * 0.22); c.lineTo(cx + s * 0.26, ey + s * 0.5); c.lineTo(cx, ey + s * 0.78); } c.stroke();
    c.strokeStyle = '#d9a400'; c.lineWidth = s * 0.06; c.beginPath();
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { c.moveTo(x + i * s - s * 0.13, y + j * s); c.lineTo(x + i * s + s * 0.13, y + j * s); c.moveTo(x + i * s, y + j * s - s * 0.13); c.lineTo(x + i * s, y + j * s + s * 0.13); }
    c.stroke(); c.restore(); exitWord(c, s, ex, ey + s / 2, '#23272d');
  }
}

const boards = new Map();
function boardLayer(style, s) {
  const key = style + s.toFixed(2);
  if (!boards.has(key)) {
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(BOARD_W * s), height: Math.ceil(BOARD_H * s) });
    drawBoard(canvas.getContext('2d'), style, s);
    if (boards.size > 24) boards.clear();
    boards.set(key, canvas);
  }
  return boards.get(key);
}
/** Discards cached artwork, which is needed once the lettering font has loaded. */
export function forget() { boards.clear(); sprites.clear(); }

/** Draws 1 vehicle or cone, centred on (cx, cy), with the shadow that suits its style. */
export function drawPart(c, style, v, s, cx, cy, lifted = false) {
  const lift = lifted ? 1.9 : 1, w = (v.vertical ? 1 : v.len) * s, h = (v.vertical ? v.len : 1) * s, inset = s * 0.12;
  if (style !== 'A3') {
    c.fillStyle = style === 'A1' ? 'rgba(10,12,20,.34)' : 'rgba(10,12,20,.5)';
    box(c, cx - w / 2 + inset + s * 0.05 * lift, cy - h / 2 + inset + s * 0.07 * lift, w - inset * 2, h - inset * 2, s * (v.kind === 'truck' ? 0.1 : 0.2)); c.fill();
  }
  const image = sprite(style, v, s);
  c.drawImage(image, Math.round(cx - image.width / 2), Math.round(cy - image.height / 2 - (lifted ? s * 0.03 : 0)));
}

/** Draws a whole level. `at` maps a vehicle's ID to its position, which may be fractional while it moves. */
export function drawLevel(canvas, level, { vehicles, board, at = {}, active = null, width }) {
  const ratio = Math.min(globalThis.devicePixelRatio || 1, 3), px = Math.round(width * ratio), s = px / BOARD_W;
  const height = Math.round(BOARD_H * s);
  if (canvas.width !== px || canvas.height !== height) { canvas.width = px; canvas.height = height; }
  const c = canvas.getContext('2d'), o = MARGIN * s;
  c.clearRect(0, 0, px, height); c.drawImage(boardLayer(board, s), 0, 0);
  for (const i of level.cones) drawPart(c, vehicles, { kind: 'cone', len: 1 }, s, o + (i % N + 0.5) * s, o + (Math.floor(i / N) + 0.5) * s);
  for (const v of [...level.vehicles].sort((a, b) => (a.id === active) - (b.id === active))) {
    const p = at[v.id] ?? v.pos, along = o + (p + v.len / 2) * s, across = o + (v.line + 0.5) * s;
    drawPart(c, vehicles, v, s, v.vertical ? across : along, v.vertical ? along : across, v.id === active);
  }
}
