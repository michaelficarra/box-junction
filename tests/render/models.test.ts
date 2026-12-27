import { Box3, Mesh, type Material } from 'three';
import { describe, expect, test } from 'vitest';
import { buildModel, VARIANTS } from '../../src/render/models.ts';

const every = (['cabrio', 'car', 'truck', 'cone'] as const).flatMap(kind => VARIANTS[kind].map((variant, i) => [variant.name, kind, i] as const));

describe.each(every)('the %s', (_, kind, variant) => {
  const model = buildModel(kind, variant, kind === 'cabrio' ? null : 3);
  const box = new Box3().setFromObject(model);

  test('stays inside the cells that it takes up', () => {
    const length = { cabrio: 2, car: 2, truck: 3, cone: 1 }[kind];
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(length / 2);
    expect(Math.max(-box.min.z, box.max.z)).toBeLessThan(0.5);
  });

  test('stands on the road', () => {
    expect(box.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(box.min.y).toBeLessThan(0.05);
  });

  test('is drawn once for each material, to keep drawing quick', () => {
    const materials = model.children.map(child => (child as Mesh).material as Material);
    expect(new Set(materials).size).toBe(materials.length);
  });
});

test("the cone's lamp and battery stand clear of its handle", () => {
  const cone = buildModel('cone', 0, 0);
  const [handle, lamp, battery] = ['handle', 'beacon', 'battery'].map(name => new Box3().setFromObject(cone.getObjectByName(name)!));
  expect(handle.isEmpty()).toBe(false);
  expect(handle.intersectsBox(lamp)).toBe(false);
  expect(handle.intersectsBox(battery)).toBe(false);
});

test('there are 4 cars and 4 trucks', () => {
  expect(VARIANTS.car.map(v => v.name)).toEqual(['saloon', 'estate', 'pickup', 'coupé']);
  expect(VARIANTS.truck.map(v => v.name)).toEqual(['tanker', 'semi truck', 'cement mixer', 'tipper']);
});
