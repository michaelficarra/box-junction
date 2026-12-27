import { Box3, Texture, Vector3, type BufferAttribute, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import { describe, expect, test } from 'vitest';
import { EXIT_ROW, SIZE } from '../../src/engine/board.ts';
import { buildModel } from '../../src/render/models.ts';
import { barriers } from '../../src/render/scenery.ts';

describe('the barriers', () => {
  const pieces = barriers(new Texture()).children;
  const boxes = pieces.map(piece => new Box3().setFromObject(piece, true));
  /** Whether a barrier is around the board itself, and not along the way out. */
  const isAround = (_: unknown, i: number) => pieces[i].position.x < SIZE + 0.5;
  const around = boxes.filter(isAround);
  const carWidth = new Box3().setFromObject(buildModel('car', 0, 0), true).getSize(new Vector3()).z;
  const bodies = pieces.map(piece => piece.children[0] as Mesh<BufferGeometry, MeshStandardMaterial>);

  test('leave every cell and the way out clear', () => {
    const board = new Box3(new Vector3(0, -1, 0), new Vector3(SIZE, 1, SIZE));
    const wayOut = new Box3(new Vector3(SIZE, -1, EXIT_ROW), new Vector3(SIZE + 7, 1, EXIT_ROW + 1));
    expect(boxes.filter(box => box.intersectsBox(board) || box.intersectsBox(wayOut))).toEqual([]);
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
      const spans = around.filter(box => box.min[over] < at && box.max[over] > at).map(box => [box.min[along], box.max[along]]).sort(([a], [b]) => a - b);
      return spans.slice(1).map(([from], i) => ({ from: spans[i][1], width: from - spans[i][1] }));
    });
    const wide = gaps.filter(({ width }) => width > carWidth / 4);
    expect(wide).toHaveLength(1);
    expect(Math.round(wide[0].from)).toBe(EXIT_ROW);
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
      expect(beside.filter(box => box.min.z < first.max.z && box.max.z > first.min.z)).toHaveLength(1);
    }
  });

  test('look the same every time', () => {
    const again = barriers(new Texture()).children;
    expect(again.map(piece => [piece.position.toArray(), piece.rotation.y])).toEqual(pieces.map(piece => [piece.position.toArray(), piece.rotation.y]));
  });
});
