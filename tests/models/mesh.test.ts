import { BoxGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { describe, expect, test } from 'vitest';
import { order, simplify, smooth } from '../../tools/models/mesh.ts';
import { readStl } from '../../tools/models/stl.ts';
import { onlyVisible } from '../../tools/models/visible.ts';

const corners = (geometry: BufferGeometry) => geometry.toNonIndexed().attributes.position.array as Float32Array;
const cube = (size: number, y = 0) => smooth(corners(new BoxGeometry(size, size, size).translate(0, y, 0)));
const triangles = ({ indices }: { indices: ArrayLike<number> }) => indices.length / 3;

test('an STL file is turned from z pointing up to y pointing up', () => {
  const file = new DataView(new ArrayBuffer(84 + 50));
  file.setUint32(80, 1, true);
  [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach((value, i) => file.setFloat32(84 + 12 + i * 4, value, true));
  expect([...readStl(new Uint8Array(file.buffer))]).toEqual([1, 3, -2, 4, 6, -5, 7, 9, -8]);
  expect(() => readStl(new Uint8Array(file.buffer, 0, 100))).toThrow('STL');
});

describe('smoothing', () => {
  test('keeps the edges of a cube sharp', () => {
    const { positions, normals } = cube(1);
    expect(positions).toHaveLength(24 * 3);
    for (let i = 0; i < normals.length; i += 3) expect(Math.max(...normals.subarray(i, i + 3).map(Math.abs))).toBeCloseTo(1, 5);
  });

  test('rounds off a sphere', () => {
    const { positions, normals } = smooth(corners(new SphereGeometry(1, 32, 16)));
    // Every vertex is shared by all the triangles around it, so there is only 1 at each point.
    expect(positions).toHaveLength((32 * 15 + 2) * 3);
    normals.forEach((value, i) => expect(value).toBeCloseTo(positions[i], 1));
  });
});

test('smoothing runs straight across a triangle that is too thin to face anywhere', () => {
  // A flat square, cut in half from b to c. The upper half has an extra corner, m, in the middle of the cut, which a
  // triangle with no area joins to the lower half.
  const [a, b, c, d, m] = [[0, 0, 0], [0, 0, 1], [1, 0, 0], [1, 0, 1], [0.5, 0, 0.5]];
  const { positions, normals } = smooth(Float32Array.from([a, b, c, c, b, m, c, m, d, m, b, d].flat()));
  expect(positions).toHaveLength(5 * 3);
  for (let i = 0; i < normals.length; i += 3) expect([...normals.subarray(i, i + 3)]).toEqual([0, 1, 0]);
});

describe('simplifying', () => {
  test('merges triangles that lie flat, without moving the surface', () => {
    const flat = smooth(corners(new BoxGeometry(1, 1, 1, 8, 8, 8)));
    const simpler = simplify(flat, 0.0005);
    expect(triangles(flat)).toBe(8 * 8 * 2 * 6);
    expect(triangles(simpler)).toBe(12);
  });

  test('puts vertices in the order that they are first used, and leaves out the rest', () => {
    const { indices, positions } = order(simplify(smooth(corners(new BoxGeometry(1, 1, 1, 8, 8, 8))), 0.0005));
    let next = 0;
    for (const index of indices) {
      expect(index).toBeLessThanOrEqual(next);
      if (index === next) next++;
    }
    expect(positions).toHaveLength(next * 3);
  });
});

describe('leaving out what is never seen', () => {
  test('drops the underside of a cube', () => {
    expect(triangles(onlyVisible([{ mesh: cube(0.4, 0.2), clear: false }])[0])).toBe(10);
  });

  test('drops anything inside something solid, but nothing inside something clear', () => {
    const inner = { mesh: cube(0.2, 0.3), clear: false };
    const outer = cube(0.6, 0.3);
    expect(onlyVisible([{ mesh: outer, clear: false }, inner]).map(triangles)).toEqual([10, 0]);
    expect(onlyVisible([{ mesh: outer, clear: true }, inner]).map(triangles)).toEqual([10, 10]);
  });
});
