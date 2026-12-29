/** Cells along each side of the board. */
export const SIZE = 6;
export const CELLS = SIZE * SIZE;
/** The cabrio's row, counted from the top, which leads out through the right-hand side. */
export const EXIT_ROW = 2;
/** The cabrio's position when it touches the right-hand side, which is what a level's move count is measured to. */
export const GOAL = SIZE - 2;
export const MAX_CONES = 2;

export type Kind = 'cabrio' | 'car' | 'truck';

/** The parts of a vehicle that stay the same as it slides. */
export interface Vehicle {
  kind: Kind;
  vertical: boolean;
  /** The row of a horizontal vehicle, or the column of a vertical one. */
  line: number;
  length: number;
}

/** An arrangement of vehicles and cones that follows the rules of the game. */
export interface Board {
  /** The cabrio, followed by the others in the reading order of the arrangement that the board was created with. */
  vehicles: readonly Vehicle[];
  /** Cell numbers, counted in reading order from 0 at the top left. */
  cones: readonly number[];
  /** Each vehicle's distance from the left or top edge, in the same order as `vehicles`. */
  positions: readonly number[];
}

export type Reason = 'size' | 'character' | 'shape' | 'cabrio' | 'cones' | 'lane';

/** Thrown for a board that breaks the rules of the game. */
export class BoardError extends Error {
  readonly reason: Reason;

  constructor(reason: Reason, message: string) {
    super(message);
    this.name = 'BoardError';
    this.reason = reason;
  }
}

/** The cell that is `offset` cells from the start of a vehicle's line. */
export function cellAt(vehicle: Pick<Vehicle, 'vertical' | 'line'>, offset: number): number {
  return vehicle.vertical ? offset * SIZE + vehicle.line : vehicle.line * SIZE + offset;
}

/** Puts vehicles into the order that `Board` promises, without checking them. */
export function arrange(vehicles: readonly Vehicle[], cones: readonly number[], positions: readonly number[]): Board {
  const order = vehicles.map((_, i) => i).sort((a, b) =>
    Number(vehicles[b].kind === 'cabrio') - Number(vehicles[a].kind === 'cabrio')
    || cellAt(vehicles[a], positions[a]) - cellAt(vehicles[b], positions[b]));
  return { vehicles: order.map(i => vehicles[i]), cones: [...cones].sort((a, b) => a - b), positions: order.map(i => positions[i]) };
}

/** Reads 36 characters in reading order: `o` for empty road, `x` for a cone, `A` for the cabrio, and `B` to `Z` for the others. */
export function parseBoard(text: string): Board {
  if (text.length !== CELLS) throw new BoardError('size', `A board has ${CELLS} cells, not ${text.length}`);
  const cones: number[] = [];
  const cellsByLetter = new Map<string, number[]>();
  [...text].forEach((character, cell) => {
    if (character === 'x') cones.push(cell);
    else if (/[A-Z]/.test(character)) cellsByLetter.set(character, [...cellsByLetter.get(character) ?? [], cell]);
    else if (character !== 'o') throw new BoardError('character', `Unknown character "${character}"`);
  });
  if (cones.length > MAX_CONES) throw new BoardError('cones', `A board has at most ${MAX_CONES} cones`);
  if (!cellsByLetter.has('A')) throw new BoardError('cabrio', 'A board needs a cabrio');

  const vehicles: Vehicle[] = [];
  const positions: number[] = [];
  for (const [letter, cells] of cellsByLetter) {
    const [first] = cells;
    const vertical = cells[1] === first + SIZE;
    const [row, column] = [Math.floor(first / SIZE), first % SIZE];
    const vehicle: Vehicle = {
      kind: letter === 'A' ? 'cabrio' : cells.length === 3 ? 'truck' : 'car',
      vertical, line: vertical ? column : row, length: cells.length,
    };
    const position = vertical ? row : column;
    const straight = position + cells.length <= SIZE && cells.every((cell, i) => cell === cellAt(vehicle, position + i));
    if (letter === 'A' && (vertical || row !== EXIT_ROW || cells.length !== 2 || !straight)) {
      throw new BoardError('cabrio', 'The cabrio takes up 2 cells in the row that leads to the exit');
    }
    if (!straight || cells.length < 2 || cells.length > 3) throw new BoardError('shape', `Vehicle ${letter} is not a straight line of 2 or 3 cells`);
    vehicles.push(vehicle);
    positions.push(position);
  }

  // Anything else that can never leave the cabrio's lane either blocks it for good, or has no effect on it at all.
  const cabrioCell = cellsByLetter.get('A')![0];
  if (vehicles.some(v => v.kind !== 'cabrio' && !v.vertical && v.line === EXIT_ROW)) throw new BoardError('lane', 'Only the cabrio can point along its lane');
  if (cones.some(cell => Math.floor(cell / SIZE) === EXIT_ROW && cell > cabrioCell)) throw new BoardError('lane', 'A cone blocks the cabrio');
  return arrange(vehicles, cones, positions);
}

/** Writes a board in the form that `parseBoard` reads. The letters follow the order of `vehicles`. */
export function formatBoard({ vehicles, cones, positions }: Board): string {
  const cells = Array<string>(CELLS).fill('o');
  for (const cell of cones) cells[cell] = 'x';
  vehicles.forEach((vehicle, i) => {
    for (let j = 0; j < vehicle.length; j++) cells[cellAt(vehicle, positions[i] + j)] = String.fromCharCode(65 + i);
  });
  return cells.join('');
}

/** Returns the lowest and highest positions that a vehicle can reach in 1 slide. */
export function slideRange({ vehicles, cones, positions }: Board, index: number): [low: number, high: number] {
  const taken = new Set(cones);
  vehicles.forEach((other, i) => {
    if (i !== index) for (let j = 0; j < other.length; j++) taken.add(cellAt(other, positions[i] + j));
  });
  const vehicle = vehicles[index];
  let low = positions[index];
  let high = low;
  while (low > 0 && !taken.has(cellAt(vehicle, low - 1))) low--;
  while (high + vehicle.length < SIZE && !taken.has(cellAt(vehicle, high + vehicle.length))) high++;
  return [low, high];
}

/** Returns the board after 1 vehicle slides to a new position. */
export function moveVehicle(board: Board, index: number, to: number): Board {
  const [low, high] = slideRange(board, index);
  if (!Number.isInteger(to) || to < low || to > high) throw new RangeError(`Vehicle ${index} cannot slide to ${to}`);
  return { ...board, positions: board.positions.with(index, to) };
}
