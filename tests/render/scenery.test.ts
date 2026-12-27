import { Box3, Texture, Vector3, type BufferAttribute, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import { describe, expect, test } from 'vitest';
import { EXIT_ROW, SIZE } from '../../src/engine/board.ts';
import { buildModel } from '../../src/render/models.ts';
import { barriers } from '../../src/render/scenery.ts';

describe('the barriers', () => {
  const pieces = barriers(new Texture()).children;
  const boxes = pieces.map(piece => new Box3().setFromObject(piece, true));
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
    const car = new Box3().setFromObject(buildModel('car', 0, 0), true).getSize(new Vector3());
    expect(lengths[0]).toBeGreaterThan(1.5 * car.z);
  });

  test('each have a tone and an angle of their own, and a stretch of concrete that no other barrier around the board has', () => {
    const distinct = (values: unknown[]) => new Set(values).size;
    expect(distinct(bodies.map(body => body.material.color.toArray().join()))).toBe(pieces.length);
    expect(distinct(pieces.map(piece => (piece.rotation.y % (Math.PI / 2)).toFixed(6)))).toBe(pieces.length);
    const around = bodies.filter((_, i) => pieces[i].position.x < SIZE + 0.5);
    expect(distinct(around.map(body => (body.geometry.getAttribute('uv').getX(0) % 1).toFixed(4)))).toBe(around.length);
  });

  test('look the same every time', () => {
    const again = barriers(new Texture()).children;
    expect(again.map(piece => [piece.position.toArray(), piece.rotation.y])).toEqual(pieces.map(piece => [piece.position.toArray(), piece.rotation.y]));
  });
});
