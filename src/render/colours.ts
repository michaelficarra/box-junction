/**
 * The name and body colour of each vehicle, in the order that a level uses them. The set was spread as far apart as the
 * pastel range allows, and then ordered so that neighbours contrast.
 */
export const COLOURS: readonly (readonly [name: string, hex: string])[] = [
  ['Lagoon', '#62c3e8'], ['Lemon', '#feda77'], ['Coral', '#e88575'], ['Ice', '#a4ebfe'], ['Fern', '#66ba7a'],
  ['Periwinkle', '#989af1'], ['Apricot', '#fcad6a'], ['Mint', '#a0f6b2'], ['Candyfloss', '#feabea'], ['Aqua', '#74dccf'],
  ['Latte', '#d9b99b'], ['Orchid', '#d585c2'], ['Blush', '#fed2ce'], ['Mist', '#b8bfe2'], ['Pistachio', '#b9ca89'],
];

/** The shades that 1 vehicle is painted in. */
export interface Paint {
  light: string;
  base: string;
  dark: string;
}

/** Returns a colour from the sequence, along with its light and dark shades. */
export function shades(index: number): Paint {
  const base = COLOURS[index % COLOURS.length][1];
  return {
    base,
    light: adjust(base, lightness => lightness + (0.985 - lightness) * 0.82, 0.42),
    dark: adjust(base, lightness => lightness - 0.33, 1.12),
  };
}

/** Changes a colour's lightness and strength in the OKLab colour space, where its hue looks the same afterwards. */
function adjust(hex: string, lightness: (from: number) => number, strength: number): string {
  const [red, green, blue] = [1, 3, 5].map(i => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [l, m, s] = [
    0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue,
    0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue,
    0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue,
  ].map(Math.cbrt);
  const L = lightness(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s);
  const a = strength * (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s);
  const b = strength * (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
  const [x, y, z] = [
    L + 0.3963377774 * a + 0.2158037573 * b,
    L - 0.1055613458 * a - 0.0638541728 * b,
    L - 0.0894841775 * a - 1.291485548 * b,
  ].map(value => value ** 3);
  const channels = [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ].map(value => {
    const encoded = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
    return Math.round(255 * Math.min(1, Math.max(0, encoded))).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}
