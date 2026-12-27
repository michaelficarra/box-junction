import { CatalogueError, seal, unseal } from '../catalogue/format.ts';

/** The parts that a vehicle is split into, 1 for each material, in the order that its file holds them. */
export const PARTS = ['paint', 'light', 'dark', 'glass', 'black', 'metal', 'lamp', 'tail', 'amber'] as const;
export type Part = typeof PARTS[number];

/** Triangles that share their vertices, with 3 numbers for each position and normal, and 3 indices for each triangle. */
export interface Mesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
}

/** Where the vehicles' files are, within the site. Its version goes up whenever the format or a model changes, so that no page mixes old files with new code. */
export const MODELS_PATH = 'models/v1';
export const modelPath = (name: string) => `${MODELS_PATH}/${name}.bin`;

/** How many steps a position has in each cell, which are far smaller than a pixel. */
const STEPS = 4096;
/** How many steps a normal has from the middle of its octahedron to a corner. */
const NORMAL_STEPS = 511;
/** The numbers that each vertex has: 3 for its position, and 2 for its normal. */
const FIELDS = 5;

/**
 * Writes a vehicle's file. It holds differences between neighbours instead of the numbers themselves, and keeps similar
 * bytes together, both of which make it compress well. Vertices have to be numbered in the order that triangles first
 * use them.
 *
 * ```text
 * Byte offsets within 1 part; v = vertices, t = triangles, u16s are little-endian. There are always 9 parts, in the
 * order of `PARTS`, and those that a vehicle does not have hold 0 of both.
 *
 * 0       2       4        4 + 2v   4 + 4v   4 + 6v   4 + 8v   4 + 10v         4 + 10v + 6t
 * ┌───────┬───────┬────────┬────────┬────────┬────────┬────────┬───────────────┐
 * │ v     │ t     │ x      │ y      │ z      │ a      │ b      │ indices       │
 * └───────┴───────┴────────┴────────┴────────┴────────┴────────┴───────────────┘
 *
 * 1 run of n numbers, such as x or the indices. Each number is split into its 2 bytes.
 *
 * 0             n              2n
 * ┌─────────────┬──────────────┐
 * │ low bytes   │ high bytes   │
 * └─────────────┴──────────────┘
 *
 * x, y, z   position in steps of 1/4096 of a cell
 * a, b      normal, on an octahedron that is unfolded into a square, in steps of 1/511
 *           These are stored as the difference from the vertex before. Differences of 0, -1, 1, -2, 2, … become
 *           0, 1, 2, 3, 4, …
 * indices   how far each is below the lowest index that has not been used yet, so 0 brings in a new vertex
 * ```
 */
export function encodeModel(parts: Partial<Record<Part, Mesh>>): Promise<Uint8Array<ArrayBuffer>> {
  const bytes: number[] = [];
  const run = (numbers: number[]) => {
    if (!numbers.every(number => number >= 0 && number <= 0xffff)) throw new RangeError('A model has a number that does not fit in its file');
    bytes.push(...numbers.map(number => number & 0xff), ...numbers.map(number => number >> 8));
  };
  for (const part of PARTS) {
    const { positions = [], normals = [], indices = [] } = parts[part] ?? {};
    const vertices = Array.from({ length: positions.length / 3 }, (_, i) => [
      ...[0, 1, 2].map(axis => Math.round(positions[i * 3 + axis] * STEPS)),
      ...unfold(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]).map(value => Math.round(value * NORMAL_STEPS)),
    ]);
    run([vertices.length]);
    run([indices.length / 3]);
    for (let field = 0; field < FIELDS; field++) {
      run(vertices.map((vertex, i) => {
        const change = vertex[field] - (i ? vertices[i - 1][field] : 0);
        return change < 0 ? change * -2 - 1 : change * 2;
      }));
    }
    let unused = 0;
    run(Array.from(indices, index => {
      const below = unused - index;
      if (index === unused) unused++;
      return below;
    }));
  }
  return seal(Uint8Array.from(bytes));
}

/** Reads a vehicle's file, leaving out the parts that it does not have. */
export async function decodeModel(file: Uint8Array<ArrayBuffer>): Promise<Partial<Record<Part, Mesh>>> {
  const bytes = await unseal(file);
  let at = 0;
  const run = (length: number): Uint16Array => {
    if (at + length * 2 > bytes.length) throw new CatalogueError('A model ends too early');
    const numbers = new Uint16Array(length);
    for (let i = 0; i < length; i++) numbers[i] = bytes[at + i] | bytes[at + length + i] << 8;
    at += length * 2;
    return numbers;
  };
  const model: Partial<Record<Part, Mesh>> = {};
  for (const part of PARTS) {
    const [[vertices], [triangles]] = [run(1), run(1)];
    const [x, y, z, a, b] = Array.from({ length: FIELDS }, () => {
      let value = 0;
      return Int16Array.from(run(vertices), change => value += change & 1 ? -(change + 1) / 2 : change / 2);
    });
    let unused = 0;
    const indices = run(triangles * 3).map(below => (below ? unused - below : unused++));
    if (!triangles) continue;
    const [positions, normals] = [new Float32Array(vertices * 3), new Float32Array(vertices * 3)];
    for (let i = 0; i < vertices; i++) {
      positions.set([x[i] / STEPS, y[i] / STEPS, z[i] / STEPS], i * 3);
      normals.set(fold(a[i] / NORMAL_STEPS, b[i] / NORMAL_STEPS), i * 3);
    }
    model[part] = { positions, normals, indices };
  }
  if (at !== bytes.length) throw new CatalogueError('A model has more in it than it should');
  return model;
}

/** Flattens a direction onto an octahedron, and unfolds that into a square from -1 to 1, with straight up in the middle. */
function unfold(x: number, y: number, z: number): [number, number] {
  const size = Math.abs(x) + Math.abs(y) + Math.abs(z);
  const [a, b] = [x / size, z / size];
  return y < 0 ? turnOver(a, b) : [a, b];
}

/** Folds a point on the square back into the direction that it came from. */
function fold(a: number, b: number): [number, number, number] {
  const y = 1 - Math.abs(a) - Math.abs(b);
  const [x, z] = y < 0 ? turnOver(a, b) : [a, b];
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

/** Swaps the lower half of the octahedron with the corners of the square that it unfolds into. */
function turnOver(a: number, b: number): [number, number] {
  return [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)];
}
