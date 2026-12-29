import { describe, expect, test } from 'vitest';
import { CELLS, cellAt, EXIT_ROW, formatBoard, GOAL, moveVehicle, slideRange, type Board } from '../src/engine/board.ts';
import { averageMoves, difficulty, HABITS } from '../src/engine/difficulty.ts';
import { readBoardId } from '../src/engine/id.ts';
import { Explorer, solve } from '../src/engine/solver.ts';

const explorer = new Explorer();
const score = (id: string) => averageMoves(explorer.explore(readBoardId(id)!).network);
const rate = (id: string) => difficulty(explorer.explore(readBoardId(id)!).network);

/** Levels that need the same number of moves. Someone who played them found the first 2 of each clearly easier than the last 2. */
const JUDGED = [
  { moves: 10, easy: ['W7LVRoe', '6XSTb2M'], tricky: ['0XbL7hh', 'a52wmrw'] },
  { moves: 15, easy: ['Lsrs1gN', 'NKIHKbH'], tricky: ['RvH23IJ', 'Z7s5FZI'] },
  { moves: 25, easy: ['5v1ssDU', 'N2HBc9K'], tricky: ['KcO2cFZ', 'MNfv8Cr'] },
];

describe('the difficulty', () => {
  test.each(JUDGED)('1.4: is lower for levels of $moves moves that are easy to find a way through, and higher for tricky ones', ({ moves, easy, tricky }) => {
    for (const id of [...easy, ...tricky]) expect(solve(readBoardId(id)!)).toHaveLength(moves);
    expect(Math.max(...easy.map(rate))).toBeLessThan(Math.min(...tricky.map(rate)));
  });

  test('1.4: can be higher for a level that needs fewer moves', () => {
    expect(rate('RvH23IJ')).toBeGreaterThan(rate('5v1ssDU'));
  });

  test('1.4: is a whole number from 1 to 10, however easy or tricky the level is', () => {
    // These need 2 moves and 60.
    expect(rate('0g8pKaC')).toBeGreaterThanOrEqual(1);
    expect(rate('V8V182V')).toBe(10);
    for (const { easy, tricky } of JUDGED) for (const id of [...easy, ...tricky]) expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).toContain(rate(id));
  });
});

// --- The simulated player that the difficulty comes from --------------------------------------------------------

/** 1 thing that the simulated player might do next. */
interface Option { board: Board; vehicle: number; weight: number }

/** Finds the vehicles that are in the way: those in the lane, whatever stops those on either side, and so on. The cabrio counts as well. */
function inTheWay({ vehicles, positions }: Board): Set<number> {
  const at = Array<number | undefined>(CELLS);
  vehicles.forEach((vehicle, i) => { for (let j = 0; j < vehicle.length; j++) at[cellAt(vehicle, positions[i] + j)] = i; });
  const found = new Set([0]);
  for (let column = positions[0] + 2; column < 6; column++) found.add(at[EXIT_ROW * 6 + column] ?? 0);
  // A set also visits whatever is added to it on the way.
  for (const i of found) {
    if (i === 0) continue;
    const [low, high] = slideRange({ vehicles, positions, cones: [] }, i);
    if (low > 0) found.add(at[cellAt(vehicles[i], low - 1)]!);
    if (high + vehicles[i].length < 6) found.add(at[cellAt(vehicles[i], high + vehicles[i].length)]!);
  }
  return found;
}

const distances = new Map<string, number>();
function distance(board: Board): number {
  const key = formatBoard(board);
  if (!distances.has(key)) distances.set(key, solve(board)!.length);
  return distances.get(key)!;
}

/** Lists what the player might do, straight from the rules. This is far too slow for the game, but simple enough to trust. */
function options(board: Board, last: number): Option[] {
  const needed = distance(board);
  const way = inTheWay(board);
  const all = board.vehicles.flatMap((_, vehicle) => {
    const [low, high] = slideRange(board, vehicle);
    return Array.from({ length: high - low + 1 }, (_, i) => low + i).filter(to => to !== board.positions[vehicle]).map(to => {
      const next = moveVehicle(board, vehicle, to);
      const change = distance(next) - needed;
      let leaning = change < 0 ? HABITS.closer + HABITS.closerNear / needed : change > 0 ? HABITS.further + HABITS.furtherNear / needed : 0;
      if (to === low || to === high) leaning += HABITS.fullSlide;
      if (!way.has(vehicle)) leaning += HABITS.elsewhere;
      return { board: next, vehicle, weight: Math.exp(leaning) };
    });
  });
  // Nobody would move the same vehicle twice in a row, unless nothing else can move.
  const others = all.filter(({ vehicle }) => vehicle !== last);
  return others.length ? others : all;
}

/** Works out the average number of moves exactly, by eliminating 1 unknown at a time from the equations between them. */
function solveExactly(start: Board): number {
  const places = new Map<string, number>();
  const rows: Map<number, number>[] = [];
  const place = (board: Board, last: number): number => {
    const key = `${formatBoard(board)} ${last}`;
    const known = places.get(key);
    if (known !== undefined) return known;
    const here = places.size;
    places.set(key, here);
    // The average from here, minus the averages from wherever each option leads, comes to 1 move. Column -1 holds that.
    const row = rows[here] = new Map([[here, 1], [-1, 1]]);
    const all = options(board, last);
    const total = all.reduce((sum, { weight }) => sum + weight, 0);
    for (const { board: next, vehicle, weight } of all) {
      if (next.positions[0] === GOAL) continue;
      const there = place(next, vehicle);
      row.set(there, (row.get(there) ?? 0) - weight / total);
    }
    return here;
  };
  place(start, -1);
  for (let i = rows.length - 1; i > 0; i--) {
    for (let j = 0; j < i; j++) {
      const factor = (rows[j].get(i) ?? 0) / rows[i].get(i)!;
      if (factor) for (const [column, value] of rows[i]) rows[j].set(column, (rows[j].get(column) ?? 0) - factor * value);
    }
  }
  return rows[0].get(-1)! / rows[0].get(0)!;
}

// Each of these can only reach a few arrangements.
const SMALL = ['W7LVRoe', 'WArbGbT', '6ZMpJqK', '6XSTb2M', '2gSzuZD', 'Y7pVl1R'];

describe('the average number of moves behind the difficulty', () => {
  test.each(SMALL)('1.4: is what the equations for %s come to', id => {
    expect(score(id) / solveExactly(readBoardId(id)!)).toBeCloseTo(1, 3);
  });

  test('1.4: is what a simulated player needs, over many games', () => {
    let seed = 1;
    const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    const known = new Map<string, Option[]>();
    const games = 20_000;
    let moves = 0;
    for (let game = 0; game < games; game++) {
      let [board, last] = [readBoardId('Y7pVl1R')!, -1];
      while (board.positions[0] !== GOAL) {
        const key = `${formatBoard(board)} ${last}`;
        if (!known.has(key)) known.set(key, options(board, last));
        const all = known.get(key)!;
        let left = random() * all.reduce((sum, { weight }) => sum + weight, 0);
        const choice = all.find(({ weight }) => (left -= weight) < 0) ?? all.at(-1)!;
        [board, last] = [choice.board, choice.vehicle];
        moves++;
      }
    }
    expect(moves / games / score('Y7pVl1R')).toBeCloseTo(1, 1);
  });

  test('1.4: is hardly more than the moves needed when there is hardly any choice', () => {
    expect(score('W7LVRoe')).toBeGreaterThanOrEqual(10);
    expect(score('W7LVRoe')).toBeLessThan(10.1);
  });
});
