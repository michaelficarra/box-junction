import { Box3, Mesh, type Group, type Material } from 'three';
import { describe, expect, test } from 'vitest';
import { buildCone } from '../../src/render/cone.ts';
import { modelPath } from '../../src/render/format.ts';
import { buildVehicle, gold, loadVehicles, VEHICLES } from '../../src/render/models.ts';
import { readPublic } from '../fixtures.ts';

const meshes = (model: Group) => model.children as Mesh[];
const every = (['cabrio', 'car', 'truck'] as const).flatMap(kind => VEHICLES[kind].map(({ name, file }, variant) => ({ name, file, kind, variant })));

describe('loading the vehicles', () => {
  // This has to come first, because the vehicles only need to be loaded once.
  test('can be tried again after it fails, without repeating what worked', async () => {
    const missing = modelPath('tanker');
    const asked: string[] = [];
    const attempt = (broken: boolean) => loadVehicles(path => {
      asked.push(path);
      return broken && path === missing ? Promise.reject(new Error('Offline')) : readPublic(path);
    });
    await expect(attempt(true)).rejects.toThrow('Offline');
    expect(asked).toHaveLength(9);
    await attempt(false);
    expect(asked.slice(9)).toEqual([missing]);
    await attempt(false);
    expect(asked).toHaveLength(10);
  });
});

describe.each(every)('the $name', ({ file, kind, variant }) => {
  const model = async () => {
    await loadVehicles(readPublic);
    return buildVehicle(kind, variant, kind === 'cabrio' ? null : 3);
  };

  test('fills most of its cells, but leaves a gap around it', async () => {
    const [length, box] = [kind === 'truck' ? 3 : 2, new Box3().setFromObject(await model())];
    for (const [low, high, size] of [[box.min.x, box.max.x, length], [box.min.z, box.max.z, 1]]) {
      expect(Math.max(-low, high)).toBeLessThan(size / 2 - 0.02);
      expect(high - low).toBeGreaterThan(size * 0.85);
    }
  });

  test('stands on the road', async () => {
    const { min } = new Box3().setFromObject(await model());
    expect(min.y).toBeGreaterThanOrEqual(-0.001);
    expect(min.y).toBeLessThan(0.05);
  });

  test('is drawn once for each material, to keep drawing quick', async () => {
    const materials = meshes(await model()).map(mesh => mesh.material as Material);
    expect(new Set(materials).size).toBe(materials.length);
  });

  test('is quick to load and to draw', async () => {
    expect((await readPublic(modelPath(file))).length).toBeLessThan(200_000);
    const triangles = meshes(await model()).reduce((sum, { geometry }) => sum + geometry.index!.count / 3, 0);
    expect(triangles).toBeLessThan(36_000);
  });
});

test('there are 4 cars and 4 trucks', () => {
  expect(VEHICLES.car.map(v => v.name)).toEqual(['saloon', 'estate', 'pickup', 'coupé']);
  expect(VEHICLES.truck.map(v => v.name)).toEqual(['tanker', 'semi truck', 'cement mixer', 'tipper']);
});

test('only the cabrio is gold', async () => {
  await loadVehicles(readPublic);
  const isGold = (model: Group) => meshes(model).some(mesh => mesh.material === gold);
  expect(isGold(buildVehicle('cabrio', 0, null))).toBe(true);
  expect(isGold(buildVehicle('car', 0, 0))).toBe(false);
});

test('vehicles of the same colour share their materials, and those of different colours do not', async () => {
  await loadVehicles(readPublic);
  const paint = (variant: number, colour: number) => (buildVehicle('car', variant, colour).getObjectByName('paint') as Mesh).material;
  expect(paint(0, 5)).toBe(paint(1, 5));
  expect(paint(0, 5)).not.toBe(paint(0, 6));
});

describe('a cone', () => {
  const cone = buildCone();

  test('stands on the road, inside its cell', () => {
    const box = new Box3().setFromObject(cone);
    expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)).toBeLessThan(0.5);
    expect(box.min.y).toBeCloseTo(0, 3);
  });

  test('has a lamp and a battery that stand clear of its handle', () => {
    const [handle, lens, battery] = ['handle', 'lens', 'battery'].map(name => new Box3().setFromObject(cone.getObjectByName(name)!));
    expect(handle.isEmpty()).toBe(false);
    expect(handle.intersectsBox(lens)).toBe(false);
    expect(handle.intersectsBox(battery)).toBe(false);
  });
});
