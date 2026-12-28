import { type BufferGeometry, type Group, LatheGeometry, type Mesh, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCone } from '../../src/render/cone.ts';
import { loft, surround } from '../../src/render/shapes.ts';

// The game's cone, with sides that can be more or less steep.

/** Which part of the drum stays as wide as it is today, with its radius there. */
export const KEEPS = { bottom: 0.302, middle: 0.2445, top: 0.187 } as const;
export type Keep = keyof typeof KEEPS;

/** The heights and radii of the side of today's drum, from the top of its foot to just under its lid. */
const SIDE = { rise: 0.565 - 0.095, narrowing: 0.302 - 0.187 };
/** Returns how far the side leans away from upright, in degrees, given its slope as a part of today's. */
export const leaning = (slope: number) => Math.atan(slope * SIDE.narrowing / SIDE.rise) * 180 / Math.PI;

/** A point on the edge of the drum: its height, its radius today, and how far it would stand out from the side of an upright drum. */
type Point = readonly [y: number, today: number, out: number];

const PLASTIC: readonly (readonly Point[])[] = [
  [[0.05, 0.315, 0.013], [0.065, 0.32, 0.018], [0.085, 0.312, 0.01], [0.095, 0.302, 0], [0.18, 0.297, 0], [0.186, 0.29, -0.007]],
  [[0.284, 0.246, -0.007], [0.288, 0.254, 0.004], [0.296, 0.254, 0.004], [0.302, 0.246, 0], [0.38, 0.242, 0], [0.386, 0.236, -0.007]],
  [[0.484, 0.191, -0.007], [0.488, 0.199, 0.004], [0.496, 0.199, 0.004], [0.502, 0.191, 0], [0.565, 0.187, 0], [0.579, 0.178, -0.009], [0.585, 0.162, -0.025]],
];
const BANDS: readonly (readonly Point[])[] = [[[0.184, 0.287, -0.006], [0.29, 0.247, -0.006]], [[0.384, 0.232, -0.006], [0.49, 0.192, -0.006]]];
const RUBBER: readonly (readonly [radius: number, y: number])[] = [[0.41, 0], [0.42, 0.012], [0.415, 0.03], [0.33, 0.05], [0.3, 0.055], [0.1, 0.055]];

/** Returns a new cone, given its slope as a part of today's. */
export function buildSloped(slope: number, keep: Keep): Group {
  const parts = new Map<string, BufferGeometry[]>();
  const add = (finish: string, geometry: BufferGeometry, x = 0, y = 0, z = 0) => {
    const part = (geometry.index ? geometry.toNonIndexed() : geometry).translate(x, y, z);
    if (finish !== 'band' && finish !== 'lens') part.deleteAttribute('uv');
    parts.set(finish, [...parts.get(finish) ?? [], part]);
  };
  const radius = ([, today, out]: Point) => (KEEPS[keep] + out) * (1 - slope) + today * slope;
  const round = (finish: string, edge: readonly (readonly [radius: number, y: number])[], tiles: readonly [number, number] = [1, 1]) => {
    const surface = new LatheGeometry(edge.map(([r, y]) => new Vector2(r, y)), 56);
    const { uv } = surface.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tiles[0], uv.getY(i) * tiles[1]);
    add(finish, surface);
  };
  round('rubber', RUBBER);
  for (const [i, points] of PLASTIC.entries()) round('plastic', [...points.map((point): [number, number] => [radius(point), point[0]]), ...i === 2 ? [[0, 0.585] as const] : []]);
  for (const points of BANDS) {
    // The diamonds stay about the same size, however wide the band is.
    const wider = points.reduce((sum, point) => sum + radius(point), 0) / points.reduce((sum, [, today]) => sum + today, 0);
    round('band', points.map(point => [radius(point), point[0]]), [Math.round(18 * wider), 1.5]);
  }

  // The handle still goes from edge to edge.
  const lid = radius(PLASTIC[2][4]) - 0.187;
  const [end, hole] = [0.165 + lid, 0.138 + lid];
  add('handle', surround({ rear: -end, front: end, half: 0.048, radius: 0.03 }, { rear: -hole, front: hole, half: 0.037, radius: 0.02 }, -0.029, 0.058, 0.006).rotateX(Math.PI / 2), 0, 0.585);
  const [along, beside] = [-0.055, 0.074];
  add('battery', loft([
    { y: 0.575, rear: -0.065, front: 0.065, half: 0.036, radius: 0.025 }, { y: 0.63, rear: -0.065, front: 0.065, half: 0.036, radius: 0.025 },
    { y: 0.645, rear: -0.05, front: 0.05, half: 0.021, radius: 0.0115 },
  ]), along, 0, beside);
  const lens = new SphereGeometry(1, 32, 16).scale(0.092, 0.092, 0.04);
  const { position, uv } = lens.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 0.09, position.getY(i) / 0.075);
  add('lens', lens, along, 0.74, beside);
  add('battery', new TorusGeometry(0.09, 0.013, 10, 40), along, 0.74, beside);

  const cone = buildCone();
  for (const mesh of cone.children as Mesh[]) mesh.geometry = mergeGeometries(parts.get(mesh.name)!);
  return cone;
}
