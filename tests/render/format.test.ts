import { describe, expect, test } from 'vitest';
import { seal } from '../../src/catalogue/format.ts';
import { decodeModel, encodeModel, type Mesh } from '../../src/render/format.ts';

/** 2 triangles that share an edge and face up, and 1 that faces mostly down. */
const patch: Mesh = {
  positions: Float32Array.of(-1.5, 0, -0.5, -1.5, 0, 0.5, 1.25, 1.125, 0.5, 1.5, 0.75, -0.5),
  normals: Float32Array.of(0, 1, 0, 0, 1, 0, 0.6, 0.8, 0, 0, -0.6, -0.8),
  indices: Uint16Array.of(0, 1, 2, 0, 2, 3, 3, 2, 1),
};
const nothing: Mesh = { positions: new Float32Array(), normals: new Float32Array(), indices: new Uint16Array() };

describe('a model', () => {
  test('comes back as it was, apart from rounding', async () => {
    const { paint } = await decodeModel(await encodeModel({ paint: patch }));
    expect([...paint!.indices]).toEqual([...patch.indices]);
    for (const part of ['positions', 'normals'] as const) {
      expect(paint![part]).toHaveLength(patch[part].length);
      paint![part].forEach((value, i) => expect(value).toBeCloseTo(patch[part][i], part === 'positions' ? 3 : 2));
    }
  });

  test('keeps its parts apart, and leaves out those that are missing or empty', async () => {
    const model = await decodeModel(await encodeModel({ amber: patch, glass: patch, tail: nothing }));
    expect(Object.keys(model).sort()).toEqual(['amber', 'glass']);
  });

  test('cannot have a vertex without a normal', () => {
    expect(() => encodeModel({ paint: { ...patch, normals: new Float32Array(12) } })).toThrow('number');
  });

  test('is rejected if it is damaged', async () => {
    const file = await encodeModel({ paint: patch });
    file[file.length >> 1] ^= 1;
    await expect(decodeModel(file)).rejects.toThrow('damaged');
  });

  test('is rejected if it ends too early, or has more in it than it should', async () => {
    await expect(decodeModel(await seal(new Uint8Array(7)))).rejects.toThrow('model');
    await expect(decodeModel(await seal(new Uint8Array(200)))).rejects.toThrow('model');
  });
});
