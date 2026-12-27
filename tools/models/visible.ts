import { facing, numberPoints, pointAt, type DraftMesh } from './mesh.ts';

/** A part of a vehicle. Whatever is behind a clear part can be seen through it. */
export interface Solid {
  mesh: DraftMesh;
  clear: boolean;
}

/**
 * How far from straight down the game ever looks at a vehicle, in radians. This is the furthest that the view tilts,
 * along with the furthest that a corner of the board is from the middle of the view, and a little to spare.
 */
const STEEPEST = 50 * Math.PI / 180;
/** The directions to look from: how far each ring of them leans away from straight down, and how many it has. */
const RINGS = [[0, 1], [0.25, 6], [0.5, 10], [0.75, 14], [1, 18]] as const;
/** The size of the picture for each direction, and of a cell within it, in pixels. A cell is about twice as large as it is on a sharp screen. */
const [WIDTH, HEIGHT, CELL] = [1500, 1100, 400];

/** Leaves out the triangles that the game can never show, because they face the road or are hidden by the rest of the vehicle. */
export function onlyVisible(solids: readonly Solid[]): DraftMesh[] {
  const starts = solids.map((_, i) => solids.slice(0, i).reduce((sum, { mesh }) => sum + mesh.indices.length / 3, 0));
  const total = solids.reduce((sum, { mesh }) => sum + mesh.indices.length / 3, 0);
  const seen = new Uint8Array(total);
  RINGS.forEach(([lean, count]) => {
    for (let i = 0; i < count; i++) look(solids, starts, lean * STEEPEST, (i + lean) / count * Math.PI * 2, seen);
  });

  return solids.map(({ mesh }, solid) => {
    // A triangle can be too thin to cover the middle of any pixel, so keep everything that touches a triangle that was seen.
    const points = numberPoints(mesh.positions);
    const touched = new Set<number>();
    mesh.indices.forEach((vertex, corner) => { if (seen[starts[solid] + Math.floor(corner / 3)]) touched.add(points[vertex]); });
    const indices: number[] = [];
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const triangle = [...mesh.indices.subarray(i, i + 3)];
      const [, up] = facing(pointAt(mesh.positions, triangle[0]), pointAt(mesh.positions, triangle[1]), pointAt(mesh.positions, triangle[2]));
      if (up > -Math.sin(STEEPEST) && triangle.some(vertex => touched.has(points[vertex]))) indices.push(...triangle);
    }
    return { ...mesh, indices: Uint32Array.from(indices) };
  });
}

/** Draws a vehicle from 1 direction, and marks each triangle that shows up in the picture. */
function look(solids: readonly Solid[], starts: readonly number[], lean: number, turn: number, seen: Uint8Array): void {
  // `towards` points at the viewer, and the other 2 run across and down the picture.
  const towards = [Math.sin(lean) * Math.cos(turn), Math.cos(lean), Math.sin(lean) * Math.sin(turn)];
  const across = [Math.cos(lean) * Math.cos(turn), -Math.sin(lean), Math.cos(lean) * Math.sin(turn)];
  const down = [-Math.sin(turn), 0, Math.cos(turn)];
  const along = ([x, y, z]: readonly number[], axis: readonly number[]) => x * axis[0] + y * axis[1] + z * axis[2];

  const depths = new Float32Array(WIDTH * HEIGHT).fill(-Infinity);
  const nearest = new Int32Array(WIDTH * HEIGHT).fill(-1);
  // Clear parts come last, when it is known what is in front of them, and they hide nothing.
  for (const pass of [false, true]) {
    solids.forEach(({ mesh: { positions, indices }, clear }, solid) => {
      if (clear !== pass) return;
      for (let i = 0; i < indices.length; i += 3) {
        const triangle = starts[solid] + i / 3;
        const corners = [pointAt(positions, indices[i]), pointAt(positions, indices[i + 1]), pointAt(positions, indices[i + 2])];
        if (along(facing(corners[0], corners[1], corners[2]), towards) <= 0) continue;
        const [a, b, c] = corners.map(corner => ({ x: along(corner, across) * CELL + WIDTH / 2, y: along(corner, down) * CELL + HEIGHT / 2, depth: along(corner, towards) }));
        const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        if (!area) continue;
        const [left, right] = [Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))), Math.min(WIDTH - 1, Math.max(a.x, b.x, c.x))];
        const [top, bottom] = [Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))), Math.min(HEIGHT - 1, Math.max(a.y, b.y, c.y))];
        for (let y = top; y <= bottom; y++) {
          for (let x = left; x <= right; x++) {
            // How much of the way this pixel is from the first corner to each of the others.
            const toB = ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / area;
            const toC = ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / area;
            if (toB < 0 || toC < 0 || toB + toC > 1) continue;
            const depth = a.depth + toB * (b.depth - a.depth) + toC * (c.depth - a.depth);
            const pixel = y * WIDTH + x;
            if (depth <= depths[pixel]) continue;
            if (clear) seen[triangle] = 1;
            else [depths[pixel], nearest[pixel]] = [depth, triangle];
          }
        }
      }
    });
  }
  for (const triangle of nearest) if (triangle >= 0) seen[triangle] = 1;
}
