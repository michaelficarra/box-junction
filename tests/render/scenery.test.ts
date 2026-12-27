import {
  Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Texture, Vector3, type BufferAttribute, type BufferGeometry, type MeshStandardMaterial, type Object3D,
} from 'three';
import { describe, expect, test } from 'vitest';
import { EXIT_ROW, SIZE } from '../../src/engine/board.ts';
import { buildVehicle, loadVehicles } from '../../src/render/models.ts';
import { barriers } from '../../src/render/scenery.ts';
import { readPublic } from '../fixtures.ts';

await loadVehicles(readPublic);

describe('the barriers', () => {
  const group = barriers(new Texture());
  group.updateMatrixWorld();
  const pieces = group.children;
  /** The concrete of each barrier, which comes first, and then everything that is fixed to it. */
  const bodies = pieces.map(piece => piece.children[0] as Mesh<BufferGeometry, MeshStandardMaterial>);
  const boxes = bodies.map(body => new Box3().setFromObject(body, true));
  /** Whether a barrier is around the board itself, and not along the way out. */
  const isAround = (_: unknown, i: number) => pieces[i].position.x < SIZE + 0.5;
  const around = boxes.filter(isAround);
  const carWidth = new Box3().setFromObject(buildVehicle('car', 0, 0), true).getSize(new Vector3()).z;

  test('leave every cell and the way out clear', () => {
    const board = new Box3(new Vector3(0, -1, 0), new Vector3(SIZE, 1, SIZE));
    const wayOut = new Box3(new Vector3(SIZE, -1, EXIT_ROW), new Vector3(SIZE + 7, 1, EXIT_ROW + 1));
    // This includes whatever is fixed to the barriers.
    const whole = pieces.map(piece => new Box3().setFromObject(piece, true));
    expect(whole.filter(box => box.intersectsBox(board) || box.intersectsBox(wayOut))).toEqual([]);
  });

  test('do not run into each other', () => {
    const touching = boxes.flatMap((box, i) => boxes.slice(i + 1).flatMap((other, j) => (box.intersectsBox(other) ? [[i, i + 1 + j]] : [])));
    expect(touching).toEqual([]);
  });

  test('are all the same length, which is much longer than a car is wide', () => {
    const lengths = bodies.map(body => new Box3().setFromBufferAttribute(body.geometry.getAttribute('position') as BufferAttribute).getSize(new Vector3()).z);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(1e-6);
    expect(lengths[0]).toBeGreaterThan(1.5 * carWidth);
  });

  test('meet at every corner of the board, without sticking out beyond it', () => {
    const middle = 0.21;
    for (const x of [-middle, SIZE + middle]) {
      for (const z of [-middle, SIZE + middle]) expect(around.filter(box => box.containsPoint(new Vector3(x, 0.1, z)))).toHaveLength(1);
    }
    const all = around.reduce((sum, box) => sum.union(box), new Box3());
    expect(Math.min(all.min.x, all.min.z)).toBeGreaterThan(-0.45);
    expect(Math.max(all.max.x, all.max.z)).toBeLessThan(SIZE + 0.45);
  });

  test('leave no gap wider than a quarter of a car, apart from the exit', () => {
    // Look along the middle of each side, from 1 corner to the next.
    const sides = [
      { across: true, at: -0.21 }, { across: true, at: SIZE + 0.21 }, { across: false, at: -0.21 }, { across: false, at: SIZE + 0.21 },
    ];
    const gaps = sides.flatMap(({ across, at }) => {
      const [along, over] = across ? ['x', 'z'] as const : ['z', 'x'] as const;
      const spans = boxes.filter(box => box.min[over] < at && box.max[over] > at).map(box => [box.min[along], box.max[along]]).sort(([a], [b]) => a - b);
      return spans.slice(1).map(([from], i) => ({ from: spans[i][1], width: from - spans[i][1] }));
    });
    const wide = gaps.filter(({ width }) => width > carWidth / 4);
    expect(wide).toHaveLength(1);
    expect(wide[0].from).toBeCloseTo(EXIT_ROW, 1);
    expect(wide[0].width).toBeLessThan(1.2);
  });

  test('each have a tone and an angle of their own, and a stretch of concrete that no other barrier around the board has', () => {
    const distinct = (values: unknown[]) => new Set(values).size;
    expect(distinct(bodies.map(body => body.material.color.toArray().join()))).toBe(pieces.length);
    expect(distinct(pieces.map(piece => (piece.rotation.y % (Math.PI / 2)).toFixed(6)))).toBe(pieces.length);
    expect(distinct(bodies.filter(isAround).map(body => (body.geometry.getAttribute('uv').getX(0) % 1).toFixed(4)))).toBe(around.length);
  });

  test('close the corners on both sides of the exit', () => {
    const wayOut = boxes.filter((_, i) => !isAround(_, i));
    const beside = around.filter(box => box.min.x > SIZE);
    for (const edge of [EXIT_ROW - 0.22, EXIT_ROW + 1.22]) {
      const first = wayOut.filter(box => box.min.z < edge && box.max.z > edge).reduce((a, b) => (a.min.x < b.min.x ? a : b));
      const apart = beside.map(box => Math.hypot(...(['x', 'z'] as const).map(axis => Math.max(0, box.min[axis] - first.max[axis], first.min[axis] - box.max[axis]))));
      expect(Math.min(...apart)).toBeLessThan(0.06);
    }
  });

  test('have 2 slots at the bottom for the forks of a forklift, which go all the way through', () => {
    const { geometry } = bodies[0];
    const body = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
    /** Whether a line across the barrier misses it, at a height and a distance along it. */
    const clear = (y: number, z: number) => new Raycaster(new Vector3(-1, y, z), new Vector3(1, 0, 0)).intersectObject(body).length === 0;
    const steps = Array.from({ length: 151 }, (_, i) => (i - 75) / 100);
    const open = steps.filter(z => clear(0.05, z));
    const starts = open.filter(z => !open.some(other => Math.abs(other - z + 0.01) < 1e-6));
    expect(starts).toHaveLength(2);
    // The slots balance, and leave most of the base standing.
    expect(open.reduce((sum, z) => sum + z, 0)).toBeCloseTo(0);
    expect(open.length).toBeLessThan(steps.length / 3);
    // They are only at the bottom.
    expect(steps.filter(z => clear(0.15, z))).toEqual([]);
  });

  test('are solid, with every face turned outwards', () => {
    // The volume beneath each face adds up to the volume of the whole, and only if they all face the right way.
    const points = bodies[0].geometry.getAttribute('position');
    const at = (i: number) => new Vector3().fromBufferAttribute(points, i);
    let volume = 0;
    for (let i = 0; i < points.count; i += 3) volume += at(i).dot(at(i + 1).cross(at(i + 2))) / 6;
    // Without its slots, a barrier would come to 0.176.
    expect(volume).toBeGreaterThan(0.155);
    expect(volume).toBeLessThan(0.17);
  });

  describe('have steel loops', () => {
    /** Every point on the steel of a barrier, in cells from the middle of its underside. */
    const steel = (piece: Object3D) => piece.getObjectsByProperty('name', 'steel').flatMap(object => {
      const { geometry, matrix } = object as Mesh;
      const points = geometry.getAttribute('position');
      return Array.from({ length: points.count }, (_, i) => new Vector3().fromBufferAttribute(points, i).applyMatrix4(matrix));
    });
    const box = new Box3().setFromBufferAttribute(bodies[0].geometry.getAttribute('position') as BufferAttribute);

    test('at both ends, and in the middle of the top', () => {
      for (const piece of pieces) {
        const points = steel(piece);
        expect(points.some(({ z }) => z > box.max.z + 0.03)).toBe(true);
        expect(points.some(({ z }) => z < box.min.z - 0.03)).toBe(true);
        const above = points.filter(({ y }) => y > box.max.y + 0.02);
        expect(above.length).toBeGreaterThan(0);
        expect(Math.max(...above.map(({ z }) => Math.abs(z)))).toBeLessThan(0.15);
      }
    });

    test('at different heights at each end, so that neighbours can never collide, however they are placed', () => {
      const heights = (points: Vector3[]) => [...new Set(points.map(({ y }) => Number(y.toFixed(4))))];
      for (const piece of pieces) {
        const points = steel(piece);
        const [one, other] = [heights(points.filter(({ z }) => z > box.max.z)), heights(points.filter(({ z }) => z < box.min.z))];
        const clearance = Math.min(...one.flatMap(a => other.map(b => Math.abs(a - b))));
        // This is more than the thickness of the steel itself.
        expect(clearance).toBeGreaterThan(0.03);
      }
    });

    test('that never reach into the concrete of another barrier', () => {
      // A point is inside something solid if a line from it crosses the surface an odd number of times.
      const ray = new Raycaster();
      for (const { material } of bodies) material.side = DoubleSide;
      const inside = pieces.flatMap((piece, i) => steel(piece).filter((_, point) => point % 7 === 0).flatMap(point => {
        const place = point.applyMatrix4(piece.matrixWorld);
        const close = bodies.filter((_, j) => j !== i && boxes[j].containsPoint(place));
        ray.set(place, new Vector3(0.36, 0.8, 0.48));
        return close.filter(body => ray.intersectObject(body).length % 2 === 1).map(() => i);
      }));
      expect(inside).toEqual([]);
    });
  });

  test('look the same every time', () => {
    const again = barriers(new Texture()).children;
    expect(again.map(piece => [piece.position.toArray(), piece.rotation.y])).toEqual(pieces.map(piece => [piece.position.toArray(), piece.rotation.y]));
  });
});
