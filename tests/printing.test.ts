import { describe, expect, test } from 'vitest';
import { FILTER_LIMITS, shuffleLevels, type Bucket, type Filters } from '../src/catalogue/search.ts';
import { cellAt, parseBoard, SIZE } from '../src/engine/board.ts';
import { drawMap } from '../src/ui/map.ts';
import { rows } from './fixtures.ts';

const buckets: Bucket[] = [
  { cones: 0, moves: 1, difficulty: 1, trucks: 0, cars: 3, count: 3 },
  { cones: 1, moves: 9, difficulty: 4, trucks: 2, cars: 7, count: 4 },
  { cones: 1, moves: 9, difficulty: 5, trucks: 4, cars: 9, count: 2 },
];
const filters: Filters = { ...FILTER_LIMITS, difficulty: [4, 10] };
const everyPlace = [1, 2].flatMap(i => Array.from({ length: buckets[i].count }, (_, offset) => `${i}, ${offset}`));
/** Goes through the levels in the order that some random numbers put them in. The last number is used again from then on. */
const shuffle = (numbers: readonly number[]) => {
  let used = 0;
  const random = () => numbers[Math.min(used++, numbers.length - 1)];
  return [...shuffleLevels(buckets, filters, random)].map(({ bucket, offset }) => `${buckets.indexOf(bucket)}, ${offset}`);
};

describe('the levels on a sheet', () => {
  test.each([[[0]], [[0.999]], [[0.5]], [[0.9, 0.1, 0.7, 0.3]]])('12.4, 12.5: are all of those that match, once each, if there are too few to fill it (%j)', numbers => {
    expect(shuffle(numbers).sort()).toEqual(everyPlace);
  });

  test('12.4: come first, second, and third equally often', () => {
    const steps = (count: number) => Array.from({ length: count }, (_, i) => (i + 0.5) / count);
    // Every choice that there is for the first 3 of the 6 levels.
    const orders = steps(6).flatMap(a => steps(5).flatMap(b => steps(4).map(c => shuffle([a, b, c]).slice(0, 3).join('; '))));
    expect(new Set(orders).size).toBe(6 * 5 * 4);
    for (const place of [0, 1, 2]) {
      const counts = Map.groupBy(orders, order => order.split('; ')[place]);
      expect([...counts.values()].map(({ length }) => length)).toEqual(everyPlace.map(() => 20));
    }
  });
});

describe('a map', () => {
  const boards = rows.slice(0, 40).map(({ text }) => parseBoard(text));

  test('12.2: has every vehicle in the cells where it starts', () => {
    for (const board of boards) {
      const drawn = [...drawMap(board, '').matchAll(/<rect x="(.+?)" y="(.+?)" width="(.+?)" height="(.+?)"/g)].map(([, ...sides]) => {
        const [x, y, width, height] = sides.map(Number);
        // The edges are a little way inside the cells.
        return [Math.floor(x), Math.floor(y), Math.ceil(x + width), Math.ceil(y + height)];
      });
      expect(drawn).toEqual(board.vehicles.map((vehicle, i) => {
        const cell = cellAt(vehicle, board.positions[i]);
        const [x, y] = [cell % SIZE, Math.floor(cell / SIZE)];
        return vehicle.vertical ? [x, y, x + 1, y + vehicle.length] : [x, y, x + vehicle.length, y + 1];
      }));
    }
  });

  test('12.2: tells the parts apart without any colour', () => {
    for (const board of boards) {
      const map = drawMap(board, '');
      const count = (part: string) => map.split(`class="${part}"`).length - 1;
      expect({ stars: count('star'), hatched: count('hatch'), triangles: count('cone') })
        .toEqual({ stars: 1, hatched: board.vehicles.filter(({ kind }) => kind === 'truck').length, triangles: board.cones.length });
      const inks = [...map.matchAll(/#[0-9a-f]+/gi)].map(([ink]) => ink);
      expect(inks.length).toBeGreaterThan(0);
      for (const ink of inks) expect(ink).toMatch(/^#(.)\1\1$|^#(..)\2\2$/);
    }
  });
});
