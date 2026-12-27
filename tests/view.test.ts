import { Box3, Texture, Vector3, type Mesh, type MeshPhysicalMaterial, type Object3D } from 'three';
import { describe, expect, test } from 'vitest';
import { EXIT_ROW, parseBoard, SIZE, type Board } from '../src/engine/board.ts';
import { BoardCamera, MAX_TILT, VISIBLE } from '../src/render/camera.ts';
import { COLOURS } from '../src/render/colours.ts';
import { buildCone } from '../src/render/cone.ts';
import { buildVehicle, loadVehicles, putOnBoard, VEHICLES } from '../src/render/models.ts';
import { barriers } from '../src/render/scenery.ts';
import { readPublic } from './fixtures.ts';

await loadVehicles(readPublic);

const models = (['cabrio', 'car', 'truck'] as const).flatMap(kind => VEHICLES[kind].map(({ name }, variant) => ({ name, kind, variant })));
const boxOf = (object: Object3D) => new Box3().setFromObject(object, true);

describe('the edge of the board', () => {
  const group = barriers(new Texture());
  group.updateMatrixWorld();
  const boxes = group.children.map(boxOf);

  test('8.1: leaves every cell and the way out clear', () => {
    const board = new Box3(new Vector3(0, -1, 0), new Vector3(SIZE, 1, SIZE));
    const wayOut = new Box3(new Vector3(SIZE, -1, EXIT_ROW), new Vector3(SIZE + 7, 1, EXIT_ROW + 1));
    expect(boxes.filter(box => box.intersectsBox(board) || box.intersectsBox(wayOut))).toEqual([]);
  });

  test('8.1: has no gap that a car could fit through, apart from the exit', () => {
    // Look along the middle of the barriers on each side, from 1 corner to the next.
    const [before, after] = [-0.21, SIZE + 0.21];
    const sides = [{ along: 'x', over: 'z', at: before }, { along: 'x', over: 'z', at: after }, { along: 'z', over: 'x', at: before }, { along: 'z', over: 'x', at: after }] as const;
    const gaps = sides.flatMap(({ along, over, at }) => {
      const spans = boxes.filter(box => box.min[over] < at && box.max[over] > at).map(box => [box.min[along], box.max[along]]).sort(([a], [b]) => a - b);
      // Anything beyond the corners is not part of this side.
      const edges = [[-Infinity, 0], ...spans, [SIZE, Infinity]];
      return edges.slice(1).map(([from], i) => ({ along, at, from: edges[i][1], width: from - edges[i][1] }));
    });
    const wide = gaps.filter(({ width }) => width > 0.5);
    expect(wide).toEqual([{ along: 'z', at: after, from: expect.closeTo(EXIT_ROW, 1) as number, width: expect.closeTo(1, 0) as number }]);
  });
});

describe('vehicles and cones', () => {
  test.each(models)('8.2: the $name stays within its cells, and fills most of them', ({ kind, variant }) => {
    const { min, max } = boxOf(buildVehicle(kind, variant, 0));
    for (const [low, high, size] of [[min.x, max.x, kind === 'truck' ? 3 : 2], [min.z, max.z, 1]]) {
      expect(Math.max(-low, high)).toBeLessThan(size / 2);
      expect(high - low).toBeGreaterThan(size * 0.75);
    }
  });

  test('8.2: a cone stays within its cell, and fills most of it', () => {
    const { min, max } = boxOf(buildCone());
    expect(Math.max(-min.x, max.x, -min.z, max.z)).toBeLessThan(0.5);
    expect(Math.min(max.x - min.x, max.z - min.z)).toBeGreaterThan(0.75);
  });

  test('8.3: no other vehicle has the same model or the same finish as the cabrio', () => {
    const finish = (vehicle: Object3D) => {
      const { color, metalness } = (vehicle.getObjectByName('paint') as Mesh).material as MeshPhysicalMaterial;
      return `${color.getHexString()} ${metalness}`;
    };
    const others = models.filter(({ kind }) => kind !== 'cabrio');
    expect(others.map(({ name }) => name)).not.toContain(VEHICLES.cabrio[0].name);
    const finishes = others.flatMap(({ kind, variant }) => COLOURS.map((_, colour) => finish(buildVehicle(kind, variant, colour))));
    expect(finishes).not.toContain(finish(buildVehicle('cabrio', 0, null)));
  });
});

const ratio = (VISIBLE.right - VISIBLE.left) / (VISIBLE.bottom - VISIBLE.top);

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

const tallest = Math.max(...models.map(({ kind, variant }) => boxOf(buildVehicle(kind, variant, 0)).max.y));
const tilts = [0, 0.2, MAX_TILT];
// These include every way that the board can be straight, and a few in between.
const turns = [0, 0.3, 0.5, 1, 1.5, 2, 2.8, 3];
describe.each(tilts.flatMap(tilt => turns.map(turn => ({ tilt, turn }))))('with the view tilted by $tilt, and the board turned by $turn quarters', ({ tilt, turn }) => {
  const view = new BoardCamera();
  view.frame(ratio, tilt, turn);

  test('8.5: the whole board and its exit are in view', () => {
    const corners = [[0, 0], [SIZE, 0], [0, SIZE], [SIZE, SIZE], [SIZE + 1, EXIT_ROW], [SIZE + 1, EXIT_ROW + 1]];
    // The tallest vehicle can be in any corner, and leans out of view the most when it is at the back.
    for (const [x, y, z] of corners.flatMap(([x, z]) => [[x, 0, z], [x, tallest, z]])) {
      const { x: across, y: up } = new Vector3(x, y, z).project(view.camera);
      expect(Math.max(Math.abs(across), Math.abs(up))).toBeLessThanOrEqual(1);
    }
  });

  test('2.5: pointing at the middle of a vehicle finds that vehicle', () => {
    const board = parseBoard('IKBBCCIKDDooAAMNooJLMNEEJLFFOPGGHHOP');
    const vehicles = build(board);
    board.vehicles.forEach(({ vertical, line, length }, i) => {
      const [along, across] = [board.positions[i] + length / 2, line + 0.5];
      const middle = new Vector3(vertical ? across : along, 0.3, vertical ? along : across).project(view.camera);
      expect(view.vehicleAt(middle, vehicles, board)).toBe(i);
    });
  });
});

describe.each(tilts)('with the view tilted by %f', tilt => {
  const view = new BoardCamera();
  view.frame(ratio, tilt, 0);

  test('2.6: pointing at the road in the cells of a vehicle finds that vehicle, and pointing outside them does not', () => {
    const board = parseBoard('ooooooooooooAAoooooooooooooooooooooo');
    const vehicles = build(board);
    const at = (x: number, z: number) => view.vehicleAt(new Vector3(x, 0, z).project(view.camera), vehicles, board);
    expect(at(0.5, 2.98)).toBe(0);
    expect(at(0.5, 3.02)).toBeNull();
    expect(at(2.5, 2.5)).toBeNull();
  });
});

// This is where a vehicle hides the most of what is behind it, including the far edge of its own cells.
describe('with the view tilted all the way', () => {
  const view = new BoardCamera();
  view.frame(ratio, MAX_TILT, 0);

  // Each model stands in front of a car. The cabrio is out of the way.
  const pairs = (['car', 'truck'] as const).flatMap(kind => VEHICLES[kind].map(({ name }, variant) => ({
    name, variant, scene: parseBoard(`ooooooooooooAAoooooBBooo${kind === 'car' ? 'oCCooo' : 'CCCooo'}oooooo`),
  })));
  test.each(pairs)('2.5: pointing at the $name finds it, and pointing just past its edge finds the car behind', ({ variant, scene }) => {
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
