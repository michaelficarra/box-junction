// Turns the accents of a colour scheme into the sequence of 15 that the vehicles of a level work through.

/** A colour scheme as its author published it. */
export interface Scheme {
  id: string;
  name: string;
  /** Every accent colour, starting with the ones that matter the most. */
  accents: readonly string[];
  /** The colour of ordinary text. */
  light: string;
}

/** A place in the OKLab colour space, where the distance between 2 colours is close to how different they look. */
type Lab = readonly [lightness: number, a: number, b: number];

const toLab = (hex: string): Lab => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};

const toHex = ([L, a, b]: Lab): string => {
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map(value => value ** 3);
  return `#${[4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map(value => (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055))
    .map(value => Math.round(255 * Math.min(1, Math.max(0, value))).toString(16).padStart(2, '0')).join('')}`;
};

const distance = (one: string, other: string): number => {
  const [p, q] = [toLab(one), toLab(other)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/** What the vehicles have to stand out from: the road, and the gold of the cabrio. */
const ROAD = '#4d5158';
const GOLD = '#ebba30';
/** How much more different the cabrio looks than its colour alone says, because it is the only vehicle made of metal. */
const POLISH = 2;
/** The darkest that a vehicle can be without sinking into the road. */
const DARKEST = 0.5;
/** The lightest that a yellow can be and still pass for the cabrio, and the lightness that it gets instead. */
const GOLDEN = 0.86;
const PALE = 0.9;
/** How far apart 2 accents have to be to count as different colours. */
const APART = 0.05;

const lighter = (hex: string): string => {
  const [L, a, b] = toLab(hex);
  return toHex([L + (0.95 - L) * 0.6, a * 0.55, b * 0.55]);
};
const deeper = (hex: string): string => {
  const [L, a, b] = toLab(hex);
  return toHex([Math.max(DARKEST, L - 0.17), a * 0.95, b * 0.95]);
};

/** Changes an accent only if it would be hard to see on the road, or if it would pass for the cabrio's gold. */
const usable = (hex: string): string => {
  const [L, a, b] = toLab(hex);
  const [, goldA, goldB] = toLab(GOLD);
  const turn = Math.abs(Math.atan2(b, a) - Math.atan2(goldB, goldA));
  if (turn < 0.3 && Math.hypot(a, b) > 0.08 && L < GOLDEN) return toHex([PALE, a * 0.8, b * 0.8]);
  return L < DARKEST ? toHex([DARKEST, a, b]) : hex;
};

/** A colour for a vehicle, and whether it is exactly as the scheme's author published it. */
export interface Swatch {
  hex: string;
  own: boolean;
}

/**
 * Puts a scheme's colours in the order that a level uses them. Each one is the most different from all of those before it,
 * so that even a level with few vehicles gets colours that are easy to tell apart. Most schemes have fewer than 15 accents.
 * Once they run out, the colour of ordinary text follows, along with lighter and deeper shades of the accents.
 */
export function sequence({ accents, light }: Scheme): Swatch[] {
  const colours = accents.map(usable);
  const chosen: string[] = [];
  const choose = (pool: readonly string[], atLeast: number) => {
    while (chosen.length < 15) {
      const ranked = pool.map(hex => ({ hex, room: Math.min(distance(hex, GOLD) * POLISH, ...[ROAD, ...chosen].map(other => distance(hex, other))) })).sort((a, b) => b.room - a.room);
      if (!ranked.length || ranked[0].room < atLeast) return;
      chosen.push(ranked[0].hex);
    }
  };
  choose(colours, APART);
  choose([light, ...colours, ...colours.map(lighter), ...colours.map(deeper).map(usable)], 0);
  return chosen.map(hex => ({ hex, own: hex === light || accents.includes(hex) }));
}
