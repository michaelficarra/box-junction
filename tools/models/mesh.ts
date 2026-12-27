import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import type { Mesh } from '../../src/render/format.ts';

/** A mesh that is still being worked on, so it can have more vertices than fit in a vehicle's file. */
export type DraftMesh = Omit<Mesh, 'indices'> & { indices: Uint32Array };

type Vector = readonly number[];

/** How close together corners have to be to count as the same point, in cells. */
const SAME = 1e-5;
/** Surfaces that meet at more than this angle have a crease between them, and any others are rounded off, in radians. */
const CREASE = 32 * Math.PI / 180;

/** What a sliver that has nothing to lie against is taken to face. It is too thin to be seen anyway. */
const UP: Vector = [0, 1, 0];

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const subtract = (a: Vector, b: Vector) => a.map((value, axis) => value - b[axis]);
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vector) => {
  const length = Math.hypot(...a) || 1;
  return a.map(value => value / length);
};

/** Reads 1 of the points in a list of coordinates. */
export const pointAt = (list: Float32Array, i: number): Vector => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]];
/** Returns which way a triangle faces, given its corners. */
export const facing = (a: Vector, b: Vector, c: Vector) => unit(cross(subtract(b, a), subtract(c, a)));

/** Gives each different point a number, and returns the number of the point at every place in a list. */
export function numberPoints(list: Float32Array): number[] {
  const known = new Map<string, number>();
  return Array.from({ length: list.length / 3 }, (_, i) => {
    const key = pointAt(list, i).map(value => Math.round(value / SAME)).join();
    if (!known.has(key)) known.set(key, known.size);
    return known.get(key)!;
  });
}

/** Joins loose triangles into a mesh that is smooth everywhere except across creases. */
export function smooth(corners: Float32Array): DraftMesh {
  const count = corners.length / 3;
  const points = numberPoints(corners);
  const place = (corner: number) => pointAt(corners, corner);
  /** The next corner around the same triangle. */
  const next = (corner: number) => (corner % 3 === 2 ? corner - 2 : corner + 1);
  const edges = new Map(points.map((point, corner) => [`${point},${points[next(corner)]}`, corner]));
  /** The same edge as the one that starts at a corner, but in the triangle on its other side, which goes along it in the opposite direction. */
  const across = (corner: number) => edges.get(`${points[next(corner)]},${points[corner]}`);

  // A sliver is too thin to tell which way it faces, but it lies flat against the triangle across its longest edge.
  const faces = Array.from({ length: count / 3 }, (_, i): Vector => {
    const tried = new Set<number>();
    for (let triangle = i; !tried.has(triangle);) {
      tried.add(triangle);
      const corners = [triangle * 3, triangle * 3 + 1, triangle * 3 + 2];
      const lengths = corners.map(corner => Math.hypot(...subtract(place(next(corner)), place(corner))));
      const longest = Math.max(...lengths);
      const [a, b, c] = corners.map(place);
      if (Math.hypot(...cross(subtract(b, a), subtract(c, a))) > longest * SAME) return facing(a, b, c);
      const other = across(corners[lengths.indexOf(longest)]);
      if (other !== undefined) triangle = Math.floor(other / 3);
    }
    return UP;
  });
  const face = (corner: number) => faces[Math.floor(corner / 3)];

  // Corners at the same point become 1 vertex if the triangles around that point lead from 1 to the other without a
  // crease. Each group of corners is a tree, and its root stands for the whole group.
  const parents = Array.from({ length: count }, (_, corner) => corner);
  const root = (corner: number) => {
    while (parents[corner] !== corner) corner = parents[corner] = parents[parents[corner]];
    return corner;
  };
  for (let corner = 0; corner < count; corner++) {
    const other = across(corner);
    if (other === undefined || dot(face(corner), face(other)) < Math.cos(CREASE)) continue;
    parents[root(corner)] = root(next(other));
    parents[root(next(corner))] = root(other);
  }

  // A wide corner counts for more than a narrow one, so that it makes no difference how a surface is cut into triangles.
  // Even the point of a sliver counts for something, in case a vertex has nothing else.
  const normals = new Map<number, Vector>();
  for (let corner = 0; corner < count; corner++) {
    const [ahead, behind] = [next(corner), next(next(corner))].map(other => unit(subtract(place(other), place(corner))));
    const angle = Math.max(SAME, Math.acos(Math.max(-1, Math.min(1, dot(ahead, behind)))));
    const sum = normals.get(root(corner)) ?? [0, 0, 0];
    normals.set(root(corner), face(corner).map((value, axis) => sum[axis] + value * angle));
  }

  const vertices = [...normals.keys()];
  const numbers = new Map(vertices.map((corner, i) => [corner, i]));
  const triangles = faces.map((_, i) => [i * 3, i * 3 + 1, i * 3 + 2]).filter(triangle => new Set(triangle.map(corner => points[corner])).size === 3);
  return {
    positions: Float32Array.from(vertices.flatMap(place)),
    normals: Float32Array.from(vertices.flatMap(corner => unit(normals.get(corner)!))),
    indices: Uint32Array.from(triangles.flat(), corner => numbers.get(root(corner))!),
  };
}

/** Merges triangles wherever that moves the surface by no more than `error`, in cells. */
export function simplify({ positions, normals, indices }: DraftMesh, error: number): DraftMesh {
  // A change of direction matters far less than a change of place, but it settles which of 2 equally good merges to make.
  const weights = [0.001, 0.001, 0.001];
  const [simpler] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, normals, 3, weights, null, 0, error, ['ErrorAbsolute']);
  return { positions, normals, indices: simpler };
}

/** Puts triangles in an order that is quick to draw and that compresses well, and numbers the vertices to match. */
export function order({ positions, normals, indices }: DraftMesh): Mesh {
  const ordered = indices.slice();
  const [numbers, count] = MeshoptEncoder.reorderMesh(ordered, true, true);
  const move = (list: Float32Array) => {
    const moved = new Float32Array(count * 3);
    // Vertices that no triangle uses get a number that is out of range.
    numbers.forEach((number, i) => { if (number < count) moved.set(pointAt(list, i), number * 3); });
    return moved;
  };
  return { positions: move(positions), normals: move(normals), indices: Uint16Array.from(ordered) };
}
