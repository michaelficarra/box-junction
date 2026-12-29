import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arrange, SIZE, type Board, type Vehicle } from '../../src/engine/board.ts';
import { Play } from '../../src/game/play.ts';

/** A puzzle that people played, and all of their games of it. */
export interface Puzzle {
  start: Board;
  games: Game[];
}

export interface Game {
  /** A number that stands for whoever played it. */
  person: string;
  play: Play;
}

/** A vehicle as the published puzzles describe it. Its position is the number of its first cell, in reading order from 0. */
interface PublishedVehicle { id: string; player: boolean; orientation: 'horizontal' | 'vertical'; length: number; position: number }

/**
 * Reads the games from a copy of https://github.com/WeiJiMaLab/ROSETTE, which come from research into how people plan. They
 * are anonymous. Each one is played again by this game's rules, which throws if any of its moves is not possible.
 */
export function readGames(directory: string): Puzzle[] {
  const read = (path: string) => readFileSync(join(directory, 'data', path), 'utf8');
  const table = (path: string) => {
    const [names, ...rows] = read(path).trim().split(/\r?\n/).map(line => line.split(','));
    return rows.map(row => Object.fromEntries(row.map((value, i) => [names[i], value])));
  };

  const vehicles: number[][] = [];
  const puzzles = table('published/rh_puzzles.csv').map(({ file }): Puzzle => {
    // Moves give vehicles by number: 1 is the player's own, and the rest follow in the order of their names.
    const { cars } = JSON.parse(read(`problems/${file}.json`)) as { cars: PublishedVehicle[] };
    cars.sort((a, b) => Number(b.player) - Number(a.player) || Number(a.id) - Number(b.id));
    const [parts, positions] = [cars.map(partOf), cars.map(positionOf)];
    const start = arrange(parts, [], positions);
    vehicles.push(parts.map(part => start.vehicles.indexOf(part)));
    return { start, games: [] };
  });

  const games = new Map<string, Game>();
  for (const { task, subject, puzzle, attempt, action_1: vehicle, action_2: distance, terminal } of table('published/choices.csv')) {
    // The rest are of another puzzle, the Tower of London. The last row of each game is not a move.
    if (task !== 'RH' || terminal === 'true') continue;
    const key = [subject, puzzle, attempt].join();
    const number = Number(puzzle) - 1;
    let game = games.get(key);
    if (!game) {
      game = { person: subject, play: new Play(puzzles[number].start) };
      games.set(key, game);
      puzzles[number].games.push(game);
    }
    const moved = vehicles[number][Number(vehicle) - 1];
    game.play.slide(moved, game.play.board.positions[moved] + Number(distance));
  }
  return puzzles;
}

const partOf = ({ player, orientation, length, position }: PublishedVehicle): Vehicle => {
  const vertical = orientation === 'vertical';
  return { kind: player ? 'cabrio' : length === 3 ? 'truck' : 'car', vertical, length, line: vertical ? position % SIZE : Math.floor(position / SIZE) };
};
const positionOf = ({ orientation, position }: PublishedVehicle) => (orientation === 'vertical' ? Math.floor(position / SIZE) : position % SIZE);
