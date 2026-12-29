import { arrange, cellAt, CELLS, EXIT_ROW, MAX_CONES, SIZE, type Board, type Kind, type Vehicle } from './board.ts';

/** How many of each part a board has. The cabrio is not counted, because there is always 1. */
export interface Parts {
  cones: number;
  trucks: number;
  cars: number;
}

export function partsOf({ vehicles, cones }: Board): Parts {
  const trucks = vehicles.filter(vehicle => vehicle.kind === 'truck').length;
  return { cones: cones.length, trucks, cars: vehicles.length - trucks - 1 };
}

/** What can begin in a cell, in the order that decides which boards are numbered first. */
const PIECES = [
  { kind: 'empty', length: 1, vertical: false },
  { kind: 'cone', length: 1, vertical: false },
  { kind: 'car', length: 2, vertical: false },
  { kind: 'truck', length: 3, vertical: false },
  { kind: 'car', length: 2, vertical: true },
  { kind: 'truck', length: 3, vertical: true },
  { kind: 'cabrio', length: 2, vertical: false },
] as const satisfies readonly { kind: Kind | 'empty' | 'cone'; length: number; vertical: boolean }[];
const EMPTY = 0;
const CONE = 1;

/** What a column holds at the current cell: open road above it, something above it, or 1 or 2 more cells of a vehicle that began above. */
const OPEN = 0;
const BLOCKED = 1;
const ONE_MORE = 2;
const TWO_MORE = 3;

/**
 * A state holds everything about the cells read so far that affects what can follow, packed into 32 bits. The parts are
 * those that are left to place, `across` is how many more cells the vehicle on the left covers, `left` is whether the
 * cell on the left holds something, and `cell` is the next cell to read.
 *
 * ```text
 * Bit offsets, least significant bit first. `columns` has 2 bits for each column: OPEN, BLOCKED, ONE_MORE, or TWO_MORE.
 *
 * 0         12       14     15       16      18       21     25  26     32
 * ┌─────────┬────────┬──────┬────────┬───────┬────────┬──────┬───┬──────┐
 * │ columns │ across │ left │ cabrio │ cones │ trucks │ cars │ 0 │ cell │
 * └─────────┴────────┴──────┴────────┴───────┴────────┴──────┴───┴──────┘
 * ```
 */
type State = number;
const ACROSS = 12;
const LEFT = 1 << 14;
const CABRIO = 1 << 15;
const CONES = 16;
const TRUCKS = 18;
const CARS = 21;
const CELL = 26;
const PARTS = (1 << CELL) - (1 << CONES);

/** How many ways there are to fill the rest of a pushed board from each state. A state holds the parts that are left, so this serves them all. */
const pushedCounts = new Map<State, number>();
/**
 * How many cells apart the states are whose counts are kept. Those in between are quick to work out again, and keeping
 * them all would take 3 times the memory.
 */
const KEPT_EVERY = 3;

/**
 * Gives every board a number, from 0 up to `total`, with no gaps.
 *
 * A board is read 1 cell at a time. Each cell that is not already covered offers a choice of what begins there, and
 * the number is how many boards take an earlier choice at the first cell that differs. Those counts depend only on the
 * state, so many of them are kept.
 *
 * Without `parts`, the boards are all those that the rules allow. With `parts`, they are only those that have exactly
 * those parts, and that have every vehicle pushed in: against a wall, a cone, or another vehicle on its left or top
 * side. The lowest arrangement of a cluster is always pushed in, so the catalogue can use these much smaller numbers.
 */
export class Numbering {
  readonly total: number;
  readonly #first: State;
  readonly #pushed: boolean;
  readonly #counts: Map<State, number>;
  /** The choices at each cell, as written by `#choose`. Only 1 state is being read at each cell at any time, so each cell has 1 set. */
  readonly #pieces = new Uint8Array(CELLS * PIECES.length);
  readonly #nexts = new Int32Array(CELLS * PIECES.length);

  constructor(parts?: Parts) {
    this.#pushed = parts !== undefined;
    this.#counts = parts ? pushedCounts : new Map<State, number>();
    const { cones, trucks, cars } = parts ?? { cones: MAX_CONES, trucks: 0, cars: 0 };
    this.#first = cones << CONES | trucks << TRUCKS | cars << CARS;
    this.total = this.#count(this.#first);
  }

  /** Returns the board with a number. */
  board(number: number): Board {
    if (!Number.isInteger(number) || number < 0 || number >= this.total) throw new RangeError(`There is no board number ${number}`);
    const vehicles: Vehicle[] = [];
    const positions: number[] = [];
    const cones: number[] = [];
    let state = this.#first;
    for (let cell = 0; cell < CELLS; cell++) {
      this.#choose(state);
      let choice = cell * PIECES.length;
      for (let count = this.#count(this.#nexts[choice]); number >= count; count = this.#count(this.#nexts[++choice])) number -= count;
      state = this.#nexts[choice];
      const { kind, vertical, length } = PIECES[this.#pieces[choice]];
      if (kind === 'empty') continue;
      if (kind === 'cone') { cones.push(cell); continue; }
      const [row, column] = [Math.floor(cell / SIZE), cell % SIZE];
      vehicles.push({ kind, vertical, length, line: vertical ? column : row });
      positions.push(vertical ? row : column);
    }
    return arrange(vehicles, cones, positions);
  }

  /** Returns the number of a board. */
  number(board: Board): number {
    // The piece that begins in each cell. A covered cell only offers the choice to carry on, which counts as empty.
    const pieces = new Uint8Array(CELLS).fill(EMPTY);
    for (const cell of board.cones) pieces[cell] = CONE;
    board.vehicles.forEach((vehicle, i) => {
      pieces[cellAt(vehicle, board.positions[i])] = PIECES.findIndex(p => p.kind === vehicle.kind && p.vertical === vehicle.vertical);
    });
    let number = 0;
    let state = this.#first;
    for (let cell = 0; cell < CELLS; cell++) {
      const first = cell * PIECES.length;
      const end = first + this.#choose(state);
      let choice = first;
      while (choice < end && this.#pieces[choice] !== pieces[cell]) number += this.#count(this.#nexts[choice++]);
      if (choice === end) throw new RangeError('The board is not one that this numbering covers');
      state = this.#nexts[choice];
    }
    if (!this.#count(state)) throw new RangeError('The board is not one that this numbering covers');
    return number;
  }

  /** Counts the ways to fill the rest of the board. */
  #count(state: State): number {
    const cell = state >>> CELL;
    // A finished board needs its cabrio, and has to have used all the parts that it was given.
    if (cell === CELLS) return Number((state & CABRIO) !== 0 && (!this.#pushed || (state & PARTS) === 0));
    if (cell >= (EXIT_ROW + 1) * SIZE && !(state & CABRIO)) return 0;
    // Stopping as soon as the remaining parts cannot fit avoids visiting a large share of the states.
    if (this.#pushed && (state >> CONES & 3) + (state >> TRUCKS & 7) * 3 + (state >> CARS & 15) * 2 > CELLS - cell) return 0;
    const kept = cell % KEPT_EVERY === 0;
    let count = kept ? this.#counts.get(state) : undefined;
    if (count === undefined) {
      count = 0;
      const first = cell * PIECES.length;
      const end = first + this.#choose(state);
      for (let choice = first; choice < end; choice++) count += this.#count(this.#nexts[choice]);
      if (kept) this.#counts.set(state, count);
    }
    return count;
  }

  /** Works out what can begin at the current cell, and the state that each choice leads to. Returns how many choices there are. */
  #choose(state: State): number {
    const cell = state >>> CELL;
    const row = Math.floor(cell / SIZE);
    const column = cell % SIZE;
    const first = cell * PIECES.length;
    let end = first;
    const offer = (piece: number, next: State) => { this.#pieces[end] = piece; this.#nexts[end++] = next; };

    const above = state >> column * 2 & 3;
    const across = state >> ACROSS & 3;
    // Only pushed boards need to know what is next to a cell, so the others leave it out to keep fewer states.
    const left = this.#pushed && column < SIZE - 1 ? LEFT : 0;
    const open = (state & ~(3 << column * 2 | LEFT)) + (1 << CELL) | 0;
    const filled = open | left | (this.#pushed ? BLOCKED : OPEN) << column * 2;
    if (above >= ONE_MORE) {
      if (!across) offer(EMPTY, above === TWO_MORE ? open | left | ONE_MORE << column * 2 : filled);
      return end - first;
    }
    if (across) {
      offer(EMPTY, filled - (1 << ACROSS));
      return 1;
    }

    const inLane = row === EXIT_ROW;
    const againstLeft = !this.#pushed || column === 0 || (state & LEFT) !== 0;
    const againstTop = !this.#pushed || row === 0 || above === BLOCKED;
    for (let piece = 0; piece < PIECES.length; piece++) {
      const { kind, length, vertical } = PIECES[piece];
      if (kind === 'empty') { offer(piece, open); continue; }
      if (kind === 'cone') {
        // A cone in the lane can only be behind the cabrio.
        if (state >> CONES & 3 && !(inLane && state & CABRIO)) offer(piece, filled - (1 << CONES));
        continue;
      }
      if (vertical ? row + length > SIZE || !againstTop : column + length > SIZE || !againstLeft) continue;
      if (kind === 'cabrio' ? !inLane || state & CABRIO : inLane && !vertical) continue;
      let next = vertical ? open | left | (length === 3 ? TWO_MORE : ONE_MORE) << column * 2 : filled | length - 1 << ACROSS;
      if (kind === 'cabrio') next |= CABRIO;
      else if (this.#pushed) {
        const [shift, mask] = kind === 'truck' ? [TRUCKS, 7] : [CARS, 15];
        if (!(state >> shift & mask)) continue;
        next -= 1 << shift;
      }
      offer(piece, next);
    }
    return end - first;
  }
}
