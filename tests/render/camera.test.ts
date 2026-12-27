import { Vector3, type Mesh, type Object3D } from 'three';
import { describe, expect, test } from 'vitest';
import { parseBoard, type Board } from '../../src/engine/board.ts';
import { BoardCamera, MAX_TILT, VISIBLE } from '../../src/render/camera.ts';
import { buildVehicle, loadVehicles, putOnBoard, VEHICLES } from '../../src/render/models.ts';
import { readPublic } from '../fixtures.ts';

await loadVehicles(readPublic);

/** Builds a level's vehicles where they belong. Each one is the first of its kind, unless `variant` says otherwise. */
function build({ vehicles, positions }: Board, variant: (vehicle: number) => number = () => 0): Object3D[] {
  return vehicles.map((vehicle, i) => {
    const model = buildVehicle(vehicle.kind, variant(i), i || null);
    if (vehicle.vertical) model.rotation.y = -Math.PI / 2;
    putOnBoard(model, vehicle, positions[i]);
    model.updateMatrixWorld();
    return model;
  });
}

const board = parseBoard('IKBBCCIKDDooAAMNooJLMNEEJLFFOPGGHHOP');
const models = build(board);
const ratio = (VISIBLE.right - VISIBLE.left) / (VISIBLE.bottom - VISIBLE.top);

describe.each([0, 0.2, MAX_TILT])('with the view tilted by %f', tilt => {
  const view = new BoardCamera();
  view.frame(ratio, tilt);

  test('the whole board is in view, and fills the width or the height', () => {
    const edges = [VISIBLE.left, VISIBLE.right].flatMap(x => [VISIBLE.top, VISIBLE.bottom].map(z => new Vector3(x, 0, z).project(view.camera)));
    const furthest = Math.max(...edges.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
    expect(furthest).toBeLessThanOrEqual(1.001);
    expect(furthest).toBeGreaterThan(0.97);
  });

  test('pointing at the middle of a vehicle finds that vehicle', () => {
    board.vehicles.forEach((vehicle, i) => {
      const along = board.positions[i] + vehicle.length / 2;
      const across = vehicle.line + 0.5;
      const middle = new Vector3(vehicle.vertical ? across : along, 0.3, vehicle.vertical ? along : across).project(view.camera);
      expect(view.vehicleAt(middle, models, board)).toBe(i);
    });
  });

  test('pointing at the road beside a vehicle, but still in its cells, finds that vehicle', () => {
    const alone = parseBoard('ooooooooooooAAoooooooooooooooooooooo');
    const beside = new Vector3(0.5, 0, 2.98).project(view.camera);
    expect(view.vehicleAt(beside, build(alone), alone)).toBe(0);
  });

  test('pointing outside the barriers finds nothing', () => {
    const outside = new Vector3(7.2, 0, 5.5).project(view.camera);
    expect(view.vehicleAt(outside, models, board)).toBeNull();
  });

  test('a point on the screen leads back to its place on the board', () => {
    const place = new Vector3(4.25, 0.3, 1.5);
    const { x, z } = view.placeAt(place.clone().project(view.camera))!;
    expect(x).toBeCloseTo(4.25, 3);
    expect(z).toBeCloseTo(1.5, 3);
  });
});

// This is where a vehicle hides the most of what is behind it, including the far edge of its own cells.
describe('with the view tilted all the way', () => {
  const view = new BoardCamera();
  view.frame(ratio, MAX_TILT);

  // Each model stands in front of a car. The cabrio is out of the way.
  const pairs = (['car', 'truck'] as const).flatMap(kind => VEHICLES[kind].map(({ name }, variant) => ({
    name, variant, scene: parseBoard(`ooooooooooooAAoooooBBooo${kind === 'car' ? 'oCCooo' : 'CCCooo'}oooooo`),
  })));
  test.each(pairs)('pointing at the $name finds it, and pointing just past its edge finds the car behind', ({ variant, scene }) => {
    const [behind, front] = [1, 2];
    const scenery = build(scene, i => (i === front ? variant : 0));
    // Find the highest point on the screen of a narrow slice through the middle of the vehicle.
    const across = new Vector3(2, 0, 4.5).project(view.camera).x;
    let top = -Infinity;
    for (const part of scenery[front].children as Mesh[]) {
      const corners = part.geometry.getAttribute('position');
      for (let i = 0; i < corners.count; i++) {
        const { x, y } = new Vector3().fromBufferAttribute(corners, i).applyMatrix4(part.matrixWorld).project(view.camera);
        if (Math.abs(x - across) < 0.02) top = Math.max(top, y);
      }
    }
    // The whole view is 2 units tall, and each cell is about 0.25.
    expect(view.vehicleAt({ x: across, y: top + 0.006 }, scenery, scene)).toBe(behind);
    expect(view.vehicleAt({ x: across, y: top - 0.03 }, scenery, scene)).toBe(front);
  });
});
