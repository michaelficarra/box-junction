import { Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { parseBoard } from '../../src/engine/board.ts';
import { BoardCamera, MAX_TILT, VISIBLE } from '../../src/render/camera.ts';

const board = parseBoard('IKBBCCIKDDooAAMNooJLMNEEJLFFOPGGHHOP');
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
      expect(view.vehicleAt(middle, board.vehicles, board.positions)).toBe(i);
    });
  });

  test('pointing at the far side of a vehicle\'s roof finds that vehicle, and not what is behind it', () => {
    board.vehicles.forEach(({ kind, vertical, line, length }, i) => {
      const across = vertical ? line + 0.5 : board.positions[i] + length / 2;
      const roof = new Vector3(across, kind === 'truck' ? 1 : 0.55, (vertical ? board.positions[i] : line) + 0.1).project(view.camera);
      expect(view.vehicleAt(roof, board.vehicles, board.positions)).toBe(i);
    });
  });

  test('pointing outside the barriers finds nothing', () => {
    const outside = new Vector3(7.2, 0, 5.5).project(view.camera);
    expect(view.vehicleAt(outside, board.vehicles, board.positions)).toBeNull();
  });

  test('a point on the screen leads back to its place on the board', () => {
    const place = new Vector3(4.25, 0.3, 1.5);
    const { x, z } = view.placeAt(place.clone().project(view.camera))!;
    expect(x).toBeCloseTo(4.25, 3);
    expect(z).toBeCloseTo(1.5, 3);
  });
});
