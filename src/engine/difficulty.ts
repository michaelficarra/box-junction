import { CELLS, cellAt, EXIT_ROW, SIZE } from './board.ts';
import { UNSOLVABLE, type Network } from './solver.ts';

// A level is as difficult as it is easy to get lost in. That is measured with a simulated player, who makes the kinds of
// mistakes that people make, and wanders until the cabrio happens to get out.
//
// The catalogue holds the difficulty of every level, so it has to be packed again whenever the result could change.

/**
 * What sways the simulated player. They pick each move at random, but never move the same vehicle twice in a row, unless
 * nothing else can move. A move that adds up to `x` here is `exp(x)` times as likely as one with nothing for or against it.
 *
 * `tools/difficulty/fit.ts` works these out from the games of real people.
 */
export interface Habits {
  /** For a move that leaves the cabrio closer to getting out, in how many more moves that needs. */
  closer: number;
  /** For the same, divided by how many moves are needed. People see the way out more clearly as they get near it. */
  closerNear: number;
  /** For a move that leaves it further away. */
  further: number;
  furtherNear: number;
  /** For sliding a vehicle as far as it goes. */
  fullSlide: number;
  /** For moving a vehicle that is not in the way: not in the lane, not next to one that is, and so on. */
  elsewhere: number;
}

export const HABITS: Habits = { closer: 0.55, closerNear: 6.05, further: 0.89, furtherNear: -8.04, fullSlide: 2.92, elsewhere: -0.47 };

/** The average number of moves at which each difficulty begins, from 2 up to the highest. Each is about 1.5 times the last. */
const STEPS = [6, 9, 14, 20, 30, 45, 70, 100, 150];

/** The highest difficulty. The lowest is 1. */
export const HARDEST = STEPS.length + 1;

const rate = (moves: number) => 1 + STEPS.filter(step => moves >= step).length;

/** Returns how difficult a level is, from 1 to `HARDEST`, given a network that begins with its start. The level has to have a solution. */
export function difficulty(network: Network): number {
  // This can stop as soon as every average that is still possible has the same difficulty, which saves about a third of the work.
  return rate(averageMoves(network, HABITS, (low, high) => rate(low) === rate(high) || close(low, high)));
}

/** Whether 2 averages are too close for the difference to matter. */
const close = (low: number, high: number) => high - low < 1e-4 * low;

/** Most levels take fewer than 10 rounds. */
const MOST_ROUNDS = 1000;

/**
 * Returns how many moves the simulated player takes on average, from the first arrangement in a network. The cabrio has
 * to be able to get out.
 *
 * What the player does next depends on where they are, and on which vehicle moved last. So there is 1 unknown for each
 * crossing in the network: the average number of moves still to come, after arriving in its arrangement along its track.
 * Each one is 1 more than a weighted average of the unknowns that the next move could lead to:
 *
 * ```text
 * unknown = 1 + weighted average of the unknowns that are 1 move away, or 0 once the cabrio is out
 * ```
 *
 * There can be millions of these equations, and the longest levels are very sensitive to small mistakes. BiCGSTAB (H. A.
 * van der Vorst, 1992) copes well with both. It starts with a guess of 0, and each round reduces the errors: how far each
 * equation is from being true. All of the weights are positive, so the average cannot be further off, as a share of
 * itself, than the largest error. `enough` decides whether to stop, given the lowest and highest that it could still be.
 */
export function averageMoves(network: Network, habits = HABITS, enough = close): number {
  const { errors, step } = equations(network, habits);
  const unknowns = errors.length;
  const direction = new Float64Array(unknowns);
  const change = new Float64Array(unknowns);
  const nextChange = new Float64Array(unknowns);
  let average = 1;
  let [product, length, stride] = [1, 1, 1];
  for (let round = 0; round < MOST_ROUNDS; round++) {
    // The method compares each round with a fixed direction, for which the errors of the first guess do well. Those are all
    // 1, apart from equations that never have any error.
    let next = 0;
    for (let i = 0; i < unknowns; i++) next += errors[i];
    const keep = next / product * length / stride;
    product = next;
    for (let i = 0; i < unknowns; i++) direction[i] = errors[i] + keep * (direction[i] - stride * change[i]);
    const gain = step(direction, change);
    let along = 0;
    for (let i = 0; i < unknowns; i++) along += change[i];
    length = product / along;
    for (let i = 0; i < unknowns; i++) errors[i] -= length * change[i];

    const nextGain = step(errors, nextChange);
    let [top, bottom] = [0, 0];
    for (let i = 0; i < unknowns; i++) { top += nextChange[i] * errors[i]; bottom += nextChange[i] * nextChange[i]; }
    stride = bottom ? top / bottom : 0;
    let worst = 0;
    for (let i = 0; i < unknowns; i++) {
      errors[i] -= stride * nextChange[i];
      worst = Math.max(worst, Math.abs(errors[i]));
    }
    average += length * gain + stride * nextGain;
    if (worst < 1 && enough(average / (1 + worst), average / (1 - worst))) return average;
  }
  throw new Error('The average number of moves did not settle');
}

/**
 * Sets up the equations for a network. `errors` holds how far each one is from being true while every unknown is 0. That
 * is 1 move, except where the cabrio is already out, and there are none to come.
 *
 * `step` turns errors into a rough correction for the unknowns, by going through the equations once, from the exit
 * outwards. It writes how much that would take off each error, and returns how much it would add to the average.
 */
function equations(network: Network, habits: Habits): { errors: Float64Array; step: (errors: Float64Array, change: Float64Array) => number } {
  const { board, distances, order, stops, tracks, movers, crossings, crossingsFrom } = network;
  const [closer, further] = leanings(habits, distances[order.at(-1)!]);
  const fullSlide = weight(habits.fullSlide);
  const elsewhere = weight(habits.elsewhere);
  const way = inTheWay(network);

  // 1 move connects all of a track, so its arrangements need either the same number of moves, or 2 numbers that are next to
  // each other. That makes a track 2 groups: 1 for the even number, and then 1 for the odd one. The weight of a move only
  // depends on the groups that it goes between, on where it starts, and on whether it ends at either end of the track.
  const nearest = new Uint8Array(movers.length).fill(UNSOLVABLE);
  const weights = new Float64Array(movers.length * 2);
  for (let track = 0; track < movers.length; track++) {
    const last = tracks[track + 1] - 1;
    for (let stop = tracks[track]; stop <= last; stop++) {
      const distance = distances[stops[stop]];
      nearest[track] = Math.min(nearest[track], distance);
      weights[track * 2 + distance % 2] += stop === tracks[track] || stop === last ? fullSlide : 1;
    }
  }

  // For each crossing: its group, the weight of ending a move there, the weights of a move from there to its own group and to
  // the other one, and 1 divided by the weight of everything that can follow.
  const unknowns = crossings.length;
  const group = new Int32Array(unknowns);
  const end = new Float64Array(unknowns);
  const same = new Float64Array(unknowns);
  const other = new Float64Array(unknowns);
  const share = new Float64Array(unknowns);
  const errors = new Float64Array(unknowns);
  let start = 0;
  for (let state = 0; state < distances.length; state++) {
    const distance = distances[state];
    if (distance === 0) continue;
    const from = crossingsFrom[state];
    const to = crossingsFrom[state + 1];
    errors.fill(1, from, to);
    let all = 0;
    for (let i = from; i < to; i++) {
      const track = crossings[i];
      group[i] = track * 2 + distance % 2;
      end[i] = stops[tracks[track]] === state || stops[tracks[track + 1] - 1] === state ? fullSlide : 1;
      same[i] = way[state] >> movers[track] & 1 ? 1 : elsewhere;
      other[i] = same[i] * (distance === nearest[track] ? further : closer)[distance];
      share[i] = same[i] * (weights[group[i]] - end[i]) + other[i] * weights[group[i] ^ 1];
      all += share[i];
    }
    // The vehicle that has just moved only moves again if nothing else can.
    for (let i = from; i < to; i++) share[i] = 1 / (to - from > 1 ? all - share[i] : all);
    // No vehicle has moved yet in the first arrangement.
    if (state === 0) start = 1 / all;
  }

  let solved = 0;
  while (distances[order[solved]] === 0) solved++;
  const correction = new Float64Array(unknowns);
  const totals = new Float64Array(movers.length * 2);
  const parts = new Float64Array(board.vehicles.length);
  const step = (errors: Float64Array, change: Float64Array) => {
    // Each arrangement only takes account of those that came before it, which are the ones that `totals` has so far.
    totals.fill(0);
    for (let place = solved; place < order.length; place++) {
      const from = crossingsFrom[order[place]];
      const count = crossingsFrom[order[place] + 1] - from;
      let all = 0;
      for (let j = 0; j < count; j++) {
        const i = from + j;
        all += parts[j] = same[i] * totals[group[i]] + other[i] * totals[group[i] ^ 1];
      }
      if (count === 1) parts[0] = 0;
      for (let j = 0; j < count; j++) {
        const i = from + j;
        totals[group[i]] += end[i] * (correction[i] = errors[i] + share[i] * (all - parts[j]));
      }
    }
    // Now that every total is complete, put the correction into the equations.
    let first = 0;
    for (let place = solved; place < order.length; place++) {
      const from = crossingsFrom[order[place]];
      const count = crossingsFrom[order[place] + 1] - from;
      let all = 0;
      for (let j = 0; j < count; j++) {
        const i = from + j;
        all += parts[j] = same[i] * (totals[group[i]] - end[i] * correction[i]) + other[i] * totals[group[i] ^ 1];
      }
      if (order[place] === 0) first = start * all;
      if (count === 1) parts[0] = 0;
      for (let j = 0; j < count; j++) change[from + j] = correction[from + j] - share[from + j] * (all - parts[j]);
    }
    return first;
  };
  return { errors, step };
}

/** The last few digits of `Math.exp` can differ from browser to browser, and the difficulty must not. */
const weight = (leaning: number) => Number(Math.exp(leaning).toPrecision(9));

/** Returns the weights of going closer and of going further, for each number of moves that could be needed. */
function leanings(habits: Habits, furthest: number): [closer: Float64Array, further: Float64Array] {
  const at = (always: number, near: number) => Float64Array.from({ length: furthest + 1 }, (_, distance) => weight(always + near / Math.max(1, distance)));
  return [at(habits.closer, habits.closerNear), at(habits.further, habits.furtherNear)];
}

/**
 * Finds the vehicles that are in the way in each arrangement, as 1 bit each: any that are in the lane ahead of the cabrio,
 * the first thing that would stop each of those on either side, and so on. The cabrio itself counts too.
 */
export function inTheWay({ board: { vehicles, cones }, distances, position }: Network): Int32Array {
  const NOTHING = -1;
  const CONE = -2;
  const taken = new Int8Array(CELLS);
  const at = new Int8Array(vehicles.length);
  const queue = new Int8Array(vehicles.length);
  return Int32Array.from(distances, (_, state) => {
    taken.fill(NOTHING);
    for (const cone of cones) taken[cone] = CONE;
    for (let i = 0; i < vehicles.length; i++) {
      at[i] = position(state, i);
      for (let j = 0; j < vehicles[i].length; j++) taken[cellAt(vehicles[i], at[i] + j)] = i;
    }
    let found = 1;
    let count = 0;
    const add = (vehicle: number) => {
      if (vehicle < 0 || found >> vehicle & 1) return;
      found |= 1 << vehicle;
      queue[count++] = vehicle;
    };
    for (let column = at[0] + vehicles[0].length; column < SIZE; column++) add(taken[EXIT_ROW * SIZE + column]);
    for (let i = 0; i < count; i++) {
      const vehicle = vehicles[queue[i]];
      let before = at[queue[i]] - 1;
      while (before >= 0 && taken[cellAt(vehicle, before)] === NOTHING) before--;
      if (before >= 0) add(taken[cellAt(vehicle, before)]);
      let after = at[queue[i]] + vehicle.length;
      while (after < SIZE && taken[cellAt(vehicle, after)] === NOTHING) after++;
      if (after < SIZE) add(taken[cellAt(vehicle, after)]);
    }
    return found;
  });
}
