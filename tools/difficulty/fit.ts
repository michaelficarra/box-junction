import { averageMoves, HABITS, inTheWay, type Habits } from '../../src/engine/difficulty.ts';
import { Explorer, type Network } from '../../src/engine/solver.ts';
import { readGames, type Puzzle } from './games.ts';

// Works out the habits of the simulated player behind the difficulty, and how well it predicts where people struggle:
// `npm run fit -- ROSETTE`. That is a copy of https://github.com/WeiJiMaLab/ROSETTE, which has the games of 42 people.

const NAMES = Object.keys(HABITS) as (keyof Habits)[];

/** A move that someone made, as the habits that spoke for each move that they could have made, and the one that they chose. */
interface Choice {
  options: number[][];
  chosen: number;
}

/** Finds the choices in every game of a puzzle. */
function choicesIn({ start, games }: Puzzle): Choice[] {
  const { network } = new Explorer().explore(start);
  const { distances, stops, tracks, movers, crossings, crossingsFrom, position } = network;
  const way = inTheWay(network);
  const choices: Choice[] = [];
  for (const { play } of games) {
    let state = 0;
    let last = -1;
    for (const { vehicle, to } of play.history) {
      const options: number[][] = [];
      let [chosen, next] = [-1, -1];
      for (const track of crossings.subarray(crossingsFrom[state], crossingsFrom[state + 1])) {
        if (movers[track] === last) continue;
        const [from, end] = [tracks[track], tracks[track + 1] - 1];
        for (let stop = from; stop <= end; stop++) {
          const other = stops[stop];
          if (other === state) continue;
          if (movers[track] === vehicle && position(other, vehicle) === to) [chosen, next] = [options.length, other];
          const near = 1 / Math.max(1, distances[state]);
          const [closer, further] = [Number(distances[other] < distances[state]), Number(distances[other] > distances[state])];
          const reasons: Habits = {
            closer, closerNear: closer * near, further, furtherNear: further * near,
            fullSlide: Number(stop === from || stop === end), elsewhere: Number(!(way[state] >> movers[track] & 1)),
          };
          options.push(NAMES.map(name => reasons[name]));
        }
      }
      if (chosen < 0) throw new Error('A game has a move that its puzzle does not allow');
      choices.push({ options, chosen });
      [state, last] = [next, vehicle];
    }
  }
  return choices;
}

/** Finds the habits that make the choices as likely as possible. That has a single best answer, which Newton's method homes in on. */
function fit(choices: readonly Choice[]): Habits {
  const values = NAMES.map(() => 0);
  for (let round = 0; round < 8; round++) {
    const slope = NAMES.map(() => 0);
    const curve = NAMES.map(() => NAMES.map(() => 0));
    for (const { options, chosen } of choices) {
      const weights = options.map(reasons => Math.exp(reasons.reduce((sum, reason, i) => sum + reason * values[i], 0)));
      const total = weights.reduce((a, b) => a + b);
      const mean = NAMES.map((_, i) => options.reduce((sum, reasons, option) => sum + reasons[i] * weights[option] / total, 0));
      NAMES.forEach((_, i) => {
        slope[i] += options[chosen][i] - mean[i];
        NAMES.forEach((_, j) => { curve[i][j] += options.reduce((sum, reasons, option) => sum + weights[option] / total * (reasons[i] - mean[i]) * (reasons[j] - mean[j]), 0); });
      });
    }
    solveLinear(curve, slope).forEach((step, i) => { values[i] += step; });
  }
  return Object.fromEntries(NAMES.map((name, i) => [name, Number(values[i].toFixed(2))])) as unknown as Habits;
}

/** Solves a set of linear equations by elimination. The curve of a likelihood never needs its rows to be swapped. */
function solveLinear(matrix: readonly number[][], right: readonly number[]): number[] {
  const rows = matrix.map((row, i) => [...row, right[i]]);
  rows.forEach((row, i) => {
    const pivot = row[i];
    row.forEach((value, j) => { row[j] = value / pivot; });
    rows.forEach((other, k) => {
      const factor = other[i];
      if (k !== i) other.forEach((value, j) => { other[j] = value - factor * row[j]; });
    });
  });
  return rows.map(row => row.at(-1)!);
}

// --- How well it predicts ---------------------------------------------------------------------------------------

/** Returns the rank of each value, where equal values share the average of their ranks. */
const ranks = (values: readonly number[]) => values.map(value => values.filter(other => other < value).length + (values.filter(other => other === value).length - 1) / 2);

/** Spearman's rank correlation: 1 if 2 lists are in the same order, 0 if they have nothing to do with each other, and -1 if they are in opposite orders. */
function agreement(one: readonly number[], other: readonly number[]): number {
  const [a, b] = [ranks(one), ranks(other)];
  const middle = (a.length - 1) / 2;
  const sum = (x: number[], y: number[]) => x.reduce((total, value, i) => total + (value - middle) * (y[i] - middle), 0);
  return sum(a, b) / Math.sqrt(sum(a, a) * sum(b, b));
}

/**
 * Measures how much people wandered in each puzzle: the logarithm of how many moves they made for each one that they needed.
 * Some people wander more than others in everything, so this separates that from what the puzzles are like.
 */
function wandering(puzzles: readonly Puzzle[], needed: readonly number[]): number[] {
  const games = puzzles.flatMap(({ games }, puzzle) => games.map(({ person, play }) => ({ person, puzzle, amount: Math.log(play.moves / needed[puzzle]) })));
  const people = new Map(games.map(({ person }) => [person, 0]));
  const byPuzzle = puzzles.map(() => 0);
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  for (let round = 0; round < 50; round++) {
    for (const [puzzle, own] of Map.groupBy(games, game => game.puzzle)) byPuzzle[puzzle] = mean(own.map(game => game.amount - people.get(game.person)!));
    for (const [person, own] of Map.groupBy(games, game => game.person)) people.set(person, mean(own.map(game => game.amount - byPuzzle[game.puzzle])));
  }
  return byPuzzle;
}

const [directory = 'ROSETTE'] = process.argv.slice(2);
const puzzles = readGames(directory);
const choices = puzzles.map(choicesIn);
const network = ({ start }: Puzzle): Network => new Explorer().explore(start).network;
const needed = puzzles.map(puzzle => network(puzzle).distances[0]);
const wandered = wandering(puzzles, needed);

const count = (list: readonly unknown[]) => list.length.toLocaleString('en-GB');
console.log(`${count(puzzles.flatMap(puzzle => puzzle.games))} games of ${puzzles.length} puzzles, with ${count(choices.flat())} moves`);
console.log('Habits:', fit(choices.flat()));

// A fifth of the puzzles at a time are left out of the fit, and then predicted from the habits that people had in the others.
const FOLDS = 5;
const predicted: number[] = [];
for (let fold = 0; fold < FOLDS; fold++) {
  const habits = fit(choices.flatMap((own, puzzle) => (puzzle % FOLDS === fold ? [] : own)));
  puzzles.forEach((puzzle, i) => { if (i % FOLDS === fold) predicted[i] = averageMoves(network(puzzle), habits); });
}

console.log('Agreement with how much people wandered, for puzzles that were left out of the fit:');
const within = [...Map.groupBy(puzzles.keys(), puzzle => needed[puzzle])].sort(([a], [b]) => a - b).map(([moves, own]) => {
  const result = agreement(own.map(i => predicted[i]), own.map(i => wandered[i]));
  console.log(`  ${own.length} puzzles that need ${moves} moves: ${result.toFixed(2)}`);
  return result;
});
console.log(`  average of those: ${(within.reduce((a, b) => a + b) / within.length).toFixed(2)}`);
const made = wandered.map((amount, i) => amount + Math.log(needed[i]));
console.log(`  all of the puzzles together: ${agreement(predicted, made).toFixed(2)}, where the number of moves needed gives ${agreement(needed, made).toFixed(2)}`);
