import { Box3, Texture, Vector3, type Mesh, type MeshPhysicalMaterial, type Object3D } from 'three';
import { describe, expect, test } from 'vitest';
import { EXIT_ROW, parseBoard, SIZE, type Board } from '../src/engine/board.ts';
import { BoardCamera, MAX_TILT, PIVOT, WAY_OUT, type Area } from '../src/render/camera.ts';
import { COLOURS } from '../src/render/colours.ts';
import { buildCone } from '../src/render/cone.ts';
import { buildVehicle, loadVehicles, putOnBoard, VEHICLES, type Spot } from '../src/render/models.ts';
import { barriers } from '../src/render/scenery.ts';
import { readPublic } from './fixtures.ts';
import { Grip } from '../src/ui/grip.ts';

await loadVehicles(readPublic);

const models = (['cabrio', 'car', 'truck'] as const).flatMap(kind => VEHICLES[kind].map(({ name }, variant) => ({ name, kind, variant })));
const boxOf = (object: Object3D) => new Box3().setFromObject(object, true);

const blank = new Texture();
const edge = barriers({ steel: blank, sheeting: blank });
edge.updateMatrixWorld();

describe('the edge of the board', () => {
  const boxes = edge.children.map(boxOf);

  test('8.1: leaves every cell and the way out clear, with a strip of road beside them', () => {
    const strip = new Vector3(0.1, 0, 0.1);
    const board = new Box3(new Vector3(0, -1, 0), new Vector3(SIZE, 1, SIZE)).expandByVector(strip);
    const wayOut = new Box3(new Vector3(SIZE, -1, EXIT_ROW), new Vector3(SIZE + 3, 1, EXIT_ROW + 1)).expandByVector(strip);
    expect(boxes.filter(box => box.intersectsBox(board) || box.intersectsBox(wayOut))).toEqual([]);
  });

  test('8.1: has no gap that a car could fit through, apart from the exit', () => {
    // Look along the middle of the barriers on each side, from 1 corner to the next.
    const [before, after] = [-0.31, SIZE + 0.31];
    const sides = [{ along: 'x', over: 'z', at: before }, { along: 'x', over: 'z', at: after }, { along: 'z', over: 'x', at: before }, { along: 'z', over: 'x', at: after }] as const;
    const gaps = sides.flatMap(({ along, over, at }) => {
      const spans = boxes.filter(box => box.min[over] < at && box.max[over] > at).map(box => [box.min[along], box.max[along]]).sort(([a], [b]) => a - b);
      // Anything beyond the corners is not part of this side.
      const edges = [[-Infinity, 0], ...spans, [SIZE, Infinity]];
      return edges.slice(1).map(([from], i) => ({ along, at, from: edges[i][1], width: from - edges[i][1] }));
    });
    const wide = gaps.filter(({ width }) => width > 0.5);
    expect(wide).toHaveLength(1);
    const [{ along, at, from, width }] = wide;
    expect({ along, at }).toEqual({ along: 'z', at: after });
    // It is wide enough for the cabrio's row, but not for 2 rows.
    expect(from).toBeLessThan(EXIT_ROW);
    expect(from + width).toBeGreaterThan(EXIT_ROW + 1);
    expect(width).toBeLessThan(1.5);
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

/** A canvas with nothing in front of it. */
const whole: Area = { left: 0, top: 0, width: 800, height: 800 };
/** Some windows, which have controls beside the board where they are wide, and above and below it where they are tall. */
const windows = [
  { shape: 'a square', clear: whole, canvas: whole },
  { shape: 'a wide', clear: { left: 182, top: 0, width: 916, height: 860 }, canvas: { width: 1280, height: 860 } },
  { shape: 'a tall', clear: { left: 0, top: 110, width: 390, height: 380 }, canvas: { width: 390, height: 664 } },
];

/** Returns the cells that each vehicle takes up. */
const spotsOn = ({ vehicles, positions }: Board): Spot[] => vehicles.map((vehicle, i) => ({ ...vehicle, position: positions[i] }));

/** Builds a level's vehicles where they belong. Each one is the first of its kind, unless `variant` says otherwise. */
function build(board: Board, variant: (vehicle: number) => number = () => 0): Object3D[] {
  const spots = spotsOn(board);
  return board.vehicles.map((vehicle, i) => {
    const model = buildVehicle(vehicle.kind, variant(i), i || null);
    if (vehicle.vertical) model.rotation.y = -Math.PI / 2;
    putOnBoard(model, spots[i]);
    model.updateMatrixWorld();
    return model;
  });
}

/**
 * Finds the parts of vehicles that could be the first to go out of view. Every model goes in every corner of the board, facing
 * both ways, and only what is furthest from the middle counts, at each height and in each corner.
 */
function extremes(): Vector3[] {
  const furthest = new Map<string, Vector3>();
  const reach = ({ x, z }: Vector3) => Math.hypot(x - SIZE / 2, z - SIZE / 2);
  for (const corners of ['BBooCCooooooAAooooooooooooooooDDooEE', 'BooooCBooooCAAooooooooooDooooEDooooE', 'BBBCCCooooooAAooooooooooooooooDDDEEE', 'BooooCBooooCBAAooCDooooEDooooEDooooE']) {
    for (let variant = 0; variant < 4; variant++) {
      for (const model of build(parseBoard(corners), i => (i ? variant : 0))) {
        model.traverse(part => {
          const places = (part as Partial<Mesh>).geometry?.getAttribute('position');
          for (let i = 0; i < (places?.count ?? 0); i++) {
            const place = new Vector3().fromBufferAttribute(places!, i).applyMatrix4(part.matrixWorld);
            const key = `${place.x > SIZE / 2} ${place.z > SIZE / 2} ${place.y.toFixed(1)}`;
            if (!furthest.has(key) || reach(place) > reach(furthest.get(key)!)) furthest.set(key, place);
          }
        });
      }
    }
  }
  return [...furthest.values()];
}

const tilts = [0, 0.2, MAX_TILT];
// These include every way that the board can be straight, and a few in between.
const turns = [0, 0.3, 0.5, 1, 1.5, 2, 2.8, 3];
const vehicleParts = extremes();
describe.each(tilts.flatMap(tilt => turns.map(turn => ({ tilt, turn }))))('with the view tilted by $tilt, and the board turned by $turn quarters', ({ tilt, turn }) => {
  const view = new BoardCamera();
  view.frame(whole, whole, tilt, turn);

  test.each(windows)('8.5: the whole board, its exit, and everything on it are in the clear part of $shape window', ({ clear, canvas }) => {
    const view = new BoardCamera();
    view.frame(clear, canvas, tilt, turn);
    const road = [[0, 0], [SIZE, 0], [0, SIZE], [SIZE, SIZE], [SIZE + 1, EXIT_ROW], [SIZE + 1, EXIT_ROW + 1], [SIZE + WAY_OUT, EXIT_ROW + 0.5]].map(([x, z]) => new Vector3(x, 0, z));
    for (const place of [...road, ...vehicleParts]) {
      const { x: across, y: up } = place.clone().project(view.camera);
      const [left, top] = [(1 + across) / 2 * canvas.width - clear.left, (1 - up) / 2 * canvas.height - clear.top];
      expect(Math.min(left, top, clear.width - left, clear.height - top)).toBeGreaterThanOrEqual(0);
    }
  });

  test.each(windows)('8.10: the board is the same size and in the same place as when it is straight, in $shape window', ({ clear, canvas }) => {
    /** Finds where the middle of the board is on the screen, and how wide a cell there looks, both in pixels. */
    const look = (turn: number) => {
      const view = new BoardCamera();
      view.frame(clear, canvas, tilt, turn);
      const angle = turn * Math.PI / 2;
      const [left, middle, right] = [-0.5, 0, 0.5].map(cells => {
        const { x, y } = new Vector3(SIZE / 2 + cells * Math.cos(angle), 0, SIZE / 2 + cells * Math.sin(angle)).project(view.camera);
        return { x: x / 2 * canvas.width, y: y / 2 * canvas.height };
      });
      return { middle, cell: Math.hypot(right.x - left.x, right.y - left.y) };
    };
    const [straight, turned] = [look(0), look(turn)];
    expect(Math.abs(turned.cell / straight.cell - 1)).toBeLessThan(0.02);
    expect(Math.hypot(turned.middle.x - straight.middle.x, turned.middle.y - straight.middle.y)).toBeLessThan(straight.cell / 4);
  });

  test('8.8: a place on the road is at the same angle around the middle of the board, however it is seen', () => {
    for (const quarters of [-1.9, -1, -0.4, 0, 0.5, 1, 1.7]) {
      for (const cells of [0.5, 2, 4.5]) {
        const angle = quarters * Math.PI / 2;
        const place = new Vector3(PIVOT.x + cells * Math.cos(angle), 0, PIVOT.z - cells * Math.sin(angle));
        expect(view.angleAt(place.project(view.camera))).toBeCloseTo(quarters, 6);
      }
    }
    expect(view.angleAt(PIVOT.clone().project(view.camera))).toBeNull();
  });

  test('8.8: everything from the barriers outwards counts as outside, and the road between them does not', () => {
    const outside = (x: number, y: number, z: number) => view.isOutside(new Vector3(x, y, z).project(view.camera), edge);
    for (const [x, z] of [[0.5, 0.5], [3, 3], [5.5, 0.5], [0.5, 5.5], [5.5, 5.5]]) expect(outside(x, 0, z)).toBe(false);
    for (const [x, z] of [[-0.8, 3], [3, -0.8], [3, 6.9], [7, 4.4], [7, EXIT_ROW + 0.5]]) expect(outside(x, 0, z)).toBe(true);
    // The top of a barrier can be in front of the road inside.
    for (const [x, z] of [[-0.31, 2.2], [2.2, -0.31], [2.2, SIZE + 0.31], [SIZE + 0.31, 5]]) expect(outside(x, 0.48, z)).toBe(true);
  });

  test('2.5: pointing at the middle of a vehicle finds that vehicle', () => {
    const board = parseBoard('IKBBCCIKDDooAAMNooJLMNEEJLFFOPGGHHOP');
    const vehicles = build(board);
    board.vehicles.forEach(({ vertical, line, length }, i) => {
      const [along, across] = [board.positions[i] + length / 2, line + 0.5];
      const middle = new Vector3(vertical ? across : along, 0.3, vertical ? along : across).project(view.camera);
      expect(view.partAt(middle, vehicles, spotsOn(board))).toBe(i);
    });
  });
});

describe.each(tilts)('with the view tilted by %f', tilt => {
  const view = new BoardCamera();
  view.frame(whole, whole, tilt, 0);

  test('2.6: pointing at the road in the cells of a vehicle finds that vehicle, and pointing outside them does not', () => {
    const board = parseBoard('ooooooooooooAAoooooooooooooooooooooo');
    const vehicles = build(board);
    const at = (x: number, z: number) => view.partAt(new Vector3(x, 0, z).project(view.camera), vehicles, spotsOn(board));
    expect(at(0.5, 2.98)).toBe(0);
    expect(at(0.5, 3.02)).toBeNull();
    expect(at(2.5, 2.5)).toBeNull();
  });
});

// This is where a vehicle hides the most of what is behind it, including the far edge of its own cells.
describe('with the view tilted all the way', () => {
  const view = new BoardCamera();
  view.frame(whole, whole, MAX_TILT, 0);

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
    expect(view.partAt({ x: across, y: top + 0.006 }, scenery, spotsOn(scene))).toBe(behind);
    expect(view.partAt({ x: across, y: top - 0.03 }, scenery, spotsOn(scene))).toBe(front);
  });
});

describe('dragging the road', () => {
  test.each([0, 0.5, 1, -1.3])('8.8: the board turns as far as the pointer goes around it, from %f quarters', turn => {
    const grip = new Grip(turn, 0.25);
    // The first of these leaves the notch where the board is straight, if it began in one.
    for (const [angle, expected] of [[0.65, turn + 0.4], [-0.05, turn - 0.3], [0.45, turn + 0.2]]) {
      if (Math.abs(expected - Math.round(expected)) > 0.15) expect(grip.follow(angle)).toBeCloseTo(expected, 6);
      else grip.follow(angle);
    }
  });

  test('8.8: the board holds wherever it is straight, and then catches up with the pointer', () => {
    const grip = new Grip(0, 0);
    for (const [angle, turn] of [[0.05, 0], [-0.05, 0], [0.96, 1], [1.04, 1], [2.05 - 4, 2]]) expect(grip.follow(angle)).toBeCloseTo(turn, 6);
    // It never goes backwards on the way out of a notch, or turns further than the pointer.
    const steps = Array.from({ length: 41 }, (_, i) => i / 200);
    const turns = steps.map(step => new Grip(0, 0).follow(step));
    turns.forEach((turn, i) => {
      expect(turn).toBeGreaterThanOrEqual(turns[i - 1] ?? 0);
      expect(turn).toBeLessThanOrEqual(steps[i]);
    });
    expect(turns.at(-1)).toBe(steps.at(-1));
  });

  test('8.8: taking hold of the board does not turn it', () => {
    for (let turn = -2; turn <= 2; turn += 0.01) expect(new Grip(turn, 1.2).follow(1.2)).toBeCloseTo(turn, 6);
  });

  test('8.8: the pointer can go around the board any number of times', () => {
    const grip = new Grip(0, 1.5);
    let turn = 0;
    // Angles on the screen start again from -2 quarters after 2.
    for (let around = 0.3; around < 9.4; around += 0.3) turn = grip.follow((1.5 + around + 2) % 4 - 2);
    expect(turn).toBeCloseTo(9.3, 6);
  });
});
