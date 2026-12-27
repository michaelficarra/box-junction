import type { Vehicle } from '../engine/board.ts';

// What the page and screen readers say about a game.

export const movesText = (count: number) => `${count} ${count === 1 ? 'move' : 'moves'}`;

const direction = ({ vertical }: Vehicle, forwards: boolean) => (vertical ? ['up', 'down'] : ['left', 'right'])[Number(forwards)];

export function describeMove(name: string, vehicle: Vehicle, from: number, to: number): string {
  return `${name} moved ${direction(vehicle, to > from)} ${Math.abs(to - from)}.`;
}

/** Says where a vehicle is, and how far it can go. Rows and columns are counted from 1. */
export function describeChoice(name: string, vehicle: Vehicle, position: number, [low, high]: readonly [number, number]): string {
  const [line, along] = vehicle.vertical ? ['column', 'rows'] : ['row', 'columns'];
  const options = [
    low < position && `${direction(vehicle, false)} ${position - low}`,
    high > position && `${direction(vehicle, true)} ${high - position}`,
  ].filter(Boolean);
  return `${name}, ${line} ${vehicle.line + 1}, ${along} ${position + 1} to ${position + vehicle.length}. ${options.length ? `It can move ${options.join(' or ')}` : 'It cannot move'}.`;
}
