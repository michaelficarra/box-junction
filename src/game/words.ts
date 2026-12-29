import type { Vehicle } from '../engine/board.ts';
import { HARDEST } from '../engine/difficulty.ts';
import type { Part, Problem } from './draft.ts';

// What the page and screen readers say about a game, or about a level that is being edited.

export const movesText = (count: number) => `${count} ${count === 1 ? 'move' : 'moves'}`;
export const difficultyText = (difficulty: number) => `${difficulty} of ${HARDEST}`;

/** Congratulates the player, with special words for a win that took no more moves than it had to. */
export function describeWin(moves: number, fewest: number): { perfect: boolean; title: string; detail: string } {
  const perfect = moves === fewest;
  return perfect
    ? { perfect, title: 'A perfect run!', detail: `You did it in ${movesText(moves)}, the fewest possible.` }
    : { perfect, title: 'You made it out!', detail: `You did it in ${movesText(moves)}. The fewest possible is ${fewest}.` };
}

/** Names the direction that a vehicle goes in on the screen, once the board has turned anticlockwise by some number of quarters. */
function direction({ vertical }: Vehicle, forwards: boolean, quarters: number): string {
  const clockwise = ['right', 'down', 'left', 'up'];
  return clockwise[(Number(vertical) + (forwards ? 0 : 2) + 4 - quarters) % 4];
}

export function describeMove(name: string, vehicle: Vehicle, from: number, to: number, quarters: number): string {
  return `${name} moved ${direction(vehicle, to > from, quarters)} ${Math.abs(to - from)}.`;
}

/** Says which cells something takes up. Rows and columns are counted from 1. */
export function describePlace({ vertical, line, length, position }: Pick<Part, 'vertical' | 'line' | 'length' | 'position'>): string {
  if (length === 1) return `row ${line + 1}, column ${position + 1}`;
  const [across, along] = vertical ? ['column', 'rows'] : ['row', 'columns'];
  return `${across} ${line + 1}, ${along} ${position + 1} to ${position + length}`;
}

/** Says where a vehicle is, and how far it can go. */
export function describeChoice(name: string, vehicle: Vehicle, position: number, [low, high]: readonly [number, number], quarters: number): string {
  const options = [
    low < position && `${direction(vehicle, false, quarters)} ${position - low}`,
    high > position && `${direction(vehicle, true, quarters)} ${high - position}`,
  ].filter(Boolean);
  return `${name}, ${describePlace({ ...vehicle, position })}. ${options.length ? `It can move ${options.join(' or ')}` : 'It cannot move'}.`;
}

/** Says why something cannot go where someone tried to put it. */
export function describeProblem(problem: Problem, kind: Part['kind']): string {
  switch (problem) {
    case 'outside': return 'That is off the board.';
    case 'taken': return 'Something is in the way.';
    case 'cones': return 'A level has 2 cones at the most.';
    case 'lane': return kind === 'cone' ? 'A cone there would block the cabrio for good.'
      : kind === 'cabrio' ? 'The cone would block the cabrio for good.' : 'Only the cabrio can point along that row.';
    default: return 'The cabrio has to stay in its row.';
  }
}
