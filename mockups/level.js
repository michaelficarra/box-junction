// The board model and the colour sequence, shared by the 3D scene and the page.
export const N = 6;
// The cabrio's position once it has left. It finishes with its front half through the gap in the barriers.
export const EXIT_AT = N - 1;

// Vehicles take these colours in reading order of the start position, so a level always looks the same.
// The set was spread as far apart as the pastel range allows, then ordered so that neighbours contrast.
export const SEQUENCE = [
  ['Lagoon', '#62c3e8'], ['Lemon', '#feda77'], ['Coral', '#e88575'], ['Ice', '#a4ebfe'], ['Fern', '#66ba7a'],
  ['Periwinkle', '#989af1'], ['Apricot', '#fcad6a'], ['Mint', '#a0f6b2'], ['Candyfloss', '#feabea'], ['Aqua', '#74dccf'],
  ['Latte', '#d9b99b'], ['Orchid', '#d585c2'], ['Blush', '#fed2ce'], ['Mist', '#b8bfe2'], ['Pistachio', '#b9ca89'],
];

/** Adjusts a colour's lightness and strength in OKLCH, which keeps its hue steady to the eye. */
function adjust(hex, lightness, strength) {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  const L = lightness(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s);
  const A = strength * (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s), B = strength * (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
  const [x, y, z] = [L + 0.3963377774 * A + 0.2158037573 * B, L - 0.1055613458 * A - 0.0638541728 * B, L - 0.0894841775 * A - 1.291485548 * B].map(v => v ** 3);
  return '#' + [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z]
    .map(v => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('');
}

/** Returns a colour with its light and dark variants. H3 spreads the variants further apart than H1. */
export function shades(index, palette) {
  const base = SEQUENCE[index % SEQUENCE.length][1], [lift, wash, drop, depth] = palette === 'H3' ? [0.82, 0.42, 0.33, 1.12] : [0.6, 0.55, 0.24, 1.05];
  return { base, light: adjust(base, L => L + (0.985 - L) * lift, wash), dark: adjust(base, L => L - drop, depth) };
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
  // `order` counts vehicles of the same kind, so that a level cycles evenly through the models on offer.
  let next = 0;
  const order = { cabrio: 0, car: 0, truck: 0 };
  for (const v of vehicles.values()) {
    v.kind = v.id === 'A' ? 'cabrio' : v.len === 3 ? 'truck' : 'car';
    v.name = v.kind === 'cabrio' ? 'Gold' : SEQUENCE[next % SEQUENCE.length][0];
    v.order = order[v.kind]++;
    v.color = v.kind === 'cabrio' ? -1 : next++;
    // Some vehicles face the other way, for variety. The cabrio always faces the exit.
    v.flip = v.kind !== 'cabrio' && (v.line + v.pos + next) % 2 === 1;
  }
  return { vehicles: [...vehicles.values()], cones };
}
