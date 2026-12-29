import { BoardError, cellAt, CELLS, parseBoard, SIZE, type Board, type Kind, type Reason } from '../engine/board.ts';

// The rules of the level editor, which can put a part anywhere that a level could have one.

/** A vehicle or a cone, and the cells that it takes up: `length` of them from `position`, along a row or a column. */
export interface Part {
  kind: Kind | 'cone';
  vertical: boolean;
  /** The row of a part that points along one, or the column of a vertical one. */
  line: number;
  length: number;
  position: number;
}

/** A place on the board, in cells from the top left. A pointer can also be outside the board. */
export interface Cell { row: number; column: number }

/** Why a part cannot go somewhere: it would be outside the board, or on top of something, or against the rules in some other way. */
export type Problem = 'outside' | 'taken' | Reason;

/** The kind of part that is drawn across each number of cells. */
const KINDS = [null, 'cone', 'car', 'truck'] as const;
const LONGEST = KINDS.length - 1;

/** Everything that can be added to a board, apart from where it goes. */
export const SHAPES: readonly Part[] = [
  { kind: 'cone', vertical: false, line: 0, length: 1, position: 0 },
  ...[false, true].flatMap(vertical => [
    { kind: 'car' as const, vertical, line: 0, length: 2, position: 0 },
    { kind: 'truck' as const, vertical, line: 0, length: 3, position: 0 },
  ]),
];

export function cellsOf(part: Part): number[] {
  return Array.from({ length: part.length }, (_, i) => cellAt(part, part.position + i));
}

/** Takes a board apart. The cabrio comes first, then the other vehicles, and then the cones. */
export function partsOf({ vehicles, cones, positions }: Board): Part[] {
  return [
    ...vehicles.map((vehicle, i) => ({ ...vehicle, position: positions[i] })),
    ...cones.map(cell => ({ kind: 'cone' as const, vertical: false, line: Math.floor(cell / SIZE), length: 1, position: cell % SIZE })),
  ];
}

/** Puts parts together on a board. Throws a `BoardError` if that would break the rules, unless it is because 2 of them overlap. */
export function boardOf(parts: readonly Part[]): Board {
  const cells = Array<string>(CELLS).fill('o');
  let letter = 'B'.charCodeAt(0);
  for (const part of parts) {
    const mark = part.kind === 'cone' ? 'x' : part.kind === 'cabrio' ? 'A' : String.fromCharCode(letter++);
    for (const cell of cellsOf(part)) cells[cell] = mark;
  }
  return parseBoard(cells.join(''));
}

/** Returns what is wrong with adding a part to others, one of which has to be the cabrio unless the part is, or `null` if nothing is. */
export function problemWith(part: Part, others: readonly Part[]): Problem | null {
  if (part.line < 0 || part.line >= SIZE || part.position < 0 || part.position + part.length > SIZE) return 'outside';
  const taken = new Set(others.flatMap(cellsOf));
  if (cellsOf(part).some(cell => taken.has(cell))) return 'taken';
  try {
    boardOf([...others, part]);
    return null;
  } catch (error) {
    if (error instanceof BoardError) return error.reason;
    throw error;
  }
}

/** Finds every place that a part could go without turning it. */
export function placesFor(part: Part, others: readonly Part[]): Part[] {
  return Array.from({ length: CELLS }, (_, cell) => ({ ...part, line: Math.floor(cell / SIZE), position: cell % SIZE })).filter(place => !problemWith(place, others));
}

/** Returns the part that covers a number of cells, from 1 cell in some direction. */
function stretch({ row, column }: Cell, vertical: boolean, backwards: boolean, length: number): Part {
  const [line, from] = vertical ? [column, row] : [row, column];
  return { kind: KINDS[length]!, vertical: vertical && length > 1, line: length > 1 ? line : row, length, position: length > 1 ? from - (backwards ? length - 1 : 0) : column };
}

/**
 * Turns a drag across empty cells into a new part. It is as long as the drag, or as long as there is room for, but a drag to
 * another cell never makes a cone. If there is no such part, the problem is that of the shortest one.
 */
export function drawPart(from: Cell, to: Cell, others: readonly Part[]): { part: Part; problem: null } | { part: null; problem: Problem } {
  const [down, across] = [to.row - from.row, to.column - from.column];
  const vertical = Math.abs(down) > Math.abs(across);
  const reach = vertical ? down : across;
  const shortest = reach ? 2 : 1;
  for (let length = Math.min(LONGEST, Math.abs(reach) + 1); ; length--) {
    const part = stretch(from, vertical, reach < 0, length);
    const problem = problemWith(part, others);
    if (!problem) return { part, problem };
    if (length === shortest) return { part: null, problem };
  }
}

/** Finds the empty cells beside the start of a drag that it cannot draw across, although there is nothing in the way. */
export function hatchDrawing(from: Cell, others: readonly Part[]): ReadonlySet<number> {
  const hatched = new Set<number>();
  for (const vertical of [false, true]) {
    for (const backwards of [false, true]) {
      for (let length = 2; length <= LONGEST; length++) {
        const part = stretch(from, vertical, backwards, length);
        const problem = problemWith(part, others);
        if (problem === 'outside' || problem === 'taken') break;
        if (problem) hatched.add(cellAt(part, backwards ? part.position : part.position + length - 1));
      }
    }
  }
  return hatched;
}

/** Finds the empty cells that a part cannot cover, wherever it goes. */
export function hatchMoving(part: Part, others: readonly Part[]): ReadonlySet<number> {
  const covered = new Set([...others, ...placesFor(part, others)].flatMap(cellsOf));
  return new Set(Array.from({ length: CELLS }, (_, cell) => cell).filter(cell => !covered.has(cell)));
}

/** Finds the middle of a part, in cells from the top left. */
export function middleOf({ vertical, line, length, position }: Part): { x: number; z: number } {
  const [along, across] = [position + length / 2, line + 0.5];
  return vertical ? { x: across, z: along } : { x: along, z: across };
}

/** Puts a part on the cells that are the nearest to a place for its middle. They can be off the board. */
export function partNear(part: Part, { x, z }: { x: number; z: number }): Part {
  const [along, across] = part.vertical ? [z, x] : [x, z];
  return { ...part, line: Math.floor(across), position: Math.round(along - part.length / 2) };
}

/**
 * Moves the vehicles to where another arrangement of the same board has them. They stay in the same order, and so does
 * everything else about them. Vehicles cannot pass each other, so those on each line are the same ones from one end to the other.
 */
export function rearrange<Piece extends Part>(parts: readonly Piece[], { vehicles, positions }: Board): Piece[] {
  const beside = (one: Pick<Part, 'vertical' | 'line'>, other: Pick<Part, 'vertical' | 'line'>) => one.vertical === other.vertical && one.line === other.line;
  return parts.map(part => {
    if (part.kind === 'cone') return part;
    const place = parts.filter(other => other.kind !== 'cone' && beside(other, part) && other.position < part.position).length;
    const ends = positions.filter((_, i) => beside(vehicles[i], part)).sort((a, b) => a - b);
    return { ...part, position: ends[place] };
  });
}
