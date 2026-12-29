import { arrange, CELLS, cellAt, GOAL, SIZE, type Board } from './board.ts';

/** 1 vehicle sliding to a new position, across any distance. */
export interface Move {
  vehicle: number;
  to: number;
}

/** Everything that the vehicles of a board can reach by sliding. */
export interface Cluster {
  /** How many arrangements there are. */
  size: number;
  /** The most moves that any arrangement needs, or `null` if the cabrio can never leave. */
  moves: number | null;
  /** The arrangement that needs the most moves, which is where the level starts. */
  start: Board | null;
  /** The arrangement with every vehicle furthest left and up. It identifies the cluster, and is what the catalogue stores. */
  lowest: Board;
  /** How the arrangements are connected. It shares the explorer's memory, so it is only good until the next board. */
  network: Network;
}

/**
 * The arrangements of a cluster, numbered from 0, which is the one that it was explored from. Those that differ only in
 * where 1 vehicle is, along a stretch of road that it has to itself, are a track. The vehicle can slide between any 2 of
 * them in 1 move, so the tracks hold every move that there is.
 */
export interface Network {
  board: Board;
  /** How many moves each arrangement needs, or `UNSOLVABLE`. */
  distances: Uint8Array;
  /** The arrangements that can be solved, with those that need the fewest moves first. */
  order: Int32Array;
  /** The arrangements on each track in turn, in order of the vehicle's position. Each of these is a stop. */
  stops: Int32Array;
  /** The first stop of each track, followed by the number of stops. */
  tracks: Int32Array;
  /** The vehicle that moves along each track. */
  movers: Uint8Array;
  /** The tracks that each arrangement is on, 1 arrangement after another. Each can be on 1 for each of its vehicles. */
  crossings: Int32Array;
  /** The first crossing of each arrangement, followed by the number of crossings. */
  crossingsFrom: Int32Array;
  /** Returns the position of a vehicle in an arrangement. */
  position: (state: number, vehicle: number) => number;
}

export const UNSOLVABLE = 255;

/** Vehicles whose positions fit in 1 word of a state. The board has room for 18 vehicles, so 2 words are enough. */
const PER_WORD = 10;
const HALF = CELLS / 2;

/**
 * Finds every arrangement that a board can reach. Each one is a state of 2 words, which hold the vehicles' positions:
 *
 * ```text
 * Bit offsets, least significant bit first. `a` holds vehicles 0 to 9, and `b` holds vehicles 10 to 17 in the same way.
 *
 * 0           3           6             27          30       32
 * ┌───────────┬───────────┬─────────────┬───────────┬────────┐
 * │ vehicle 0 │ vehicle 1 │ vehicles 2… │ vehicle 9 │ unused │
 * └───────────┴───────────┴─────────────┴───────────┴────────┘
 * ```
 *
 * Occupied cells are kept in 2 halves of 18 bits, because bitwise operators work on 32 bits at most. An explorer can be
 * used again for any number of boards, and keeps its buffers between them.
 */
export class Explorer {
  /** Every state found so far, in order of discovery. */
  #a = new Int32Array(1024);
  #b = new Int32Array(1024);
  #count = 0;
  /** An open-addressed hash table of 1 more than each state's index. Its length is a power of 2, and at least half of it stays empty. */
  #table = new Int32Array(2048);

  #lengths: number[] = [];
  /** The cells that each vehicle covers at each position, as `vehicle * SIZE + position`. */
  #coverLow = new Int32Array(0);
  #coverHigh = new Int32Array(0);
  /** The single cell at each offset along each vehicle's line, in the same arrangement. */
  #cellLow = new Int32Array(0);
  #cellHigh = new Int32Array(0);
  #conesLow = 0;
  #conesHigh = 0;

  explore(board: Board): Cluster {
    this.#prepare(board);
    this.#discover();
    const network = this.#connect(board);
    const { distances, order } = network;
    const all = Array.from({ length: board.vehicles.length }, (_, i) => i);
    const across = all.filter(i => !board.vehicles[i].vertical);
    const down = all.filter(i => board.vehicles[i].vertical);
    const toBoard = (state: number) => arrange(board.vehicles, board.cones, all.map(i => this.#position(state, i)));

    // Ties go to the lowest horizontal mask, and then to the lowest vertical mask, where the last cell is the highest bit.
    // The code behind the published database compares boards in the same way, so this finds the same start for every level:
    // https://github.com/fogleman/rush
    const mask = (state: number, vehicles: readonly number[], cover: Int32Array) => vehicles.reduce((bits, i) => bits | cover[i * SIZE + this.#position(state, i)], 0);
    const compare = (x: number, y: number) => {
      for (const group of [across, down]) {
        for (const cover of [this.#coverHigh, this.#coverLow]) {
          const difference = mask(x, group, cover) - mask(y, group, cover);
          if (difference) return difference;
        }
      }
      return 0;
    };
    let lowest = 0;
    for (let state = 1; state < this.#count; state++) if (compare(state, lowest) < 0) lowest = state;
    const result = { size: this.#count, lowest: toBoard(lowest), network };
    if (order.length === 0) return { ...result, moves: null, start: null };

    let hardest = order.at(-1)!;
    const moves = distances[hardest];
    for (let i = order.length - 2; i >= 0 && distances[order[i]] === moves; i--) if (compare(order[i], hardest) < 0) hardest = order[i];
    return { ...result, moves, start: toBoard(hardest) };
  }

  /** Returns a shortest list of moves that takes the cabrio to the exit, or `null` if there is none. */
  solve(board: Board): Move[] | null {
    this.#prepare(board);
    // `parents` holds the state that each state was first reached from. States are found in order of distance.
    const parents = [-1];
    for (let state = 0; state < this.#count; state++) {
      if (this.#position(state, 0) === GOAL) {
        const moves: Move[] = [];
        for (let at = state; parents[at] >= 0; at = parents[at]) {
          const vehicle = board.vehicles.findIndex((_, i) => this.#position(at, i) !== this.#position(parents[at], i));
          moves.unshift({ vehicle, to: this.#position(at, vehicle) });
        }
        return moves;
      }
      this.#slides(state, (a, b) => { if (this.#add(a, b)) parents.push(state); });
    }
    return null;
  }

  /** Sets up the tables for a board, and makes its arrangement the only known state. */
  #prepare({ vehicles, cones, positions }: Board) {
    this.#lengths = vehicles.map(v => v.length);
    const size = vehicles.length * SIZE;
    [this.#coverLow, this.#coverHigh, this.#cellLow, this.#cellHigh] = Array.from({ length: 4 }, () => new Int32Array(size));
    const bit = (cell: number, high: boolean) => (cell >= HALF === high ? 1 << (cell % HALF) : 0);
    vehicles.forEach((vehicle, i) => {
      for (let p = 0; p < SIZE; p++) {
        this.#cellLow[i * SIZE + p] = bit(cellAt(vehicle, p), false);
        this.#cellHigh[i * SIZE + p] = bit(cellAt(vehicle, p), true);
      }
      for (let p = 0; p + vehicle.length <= SIZE; p++) {
        for (let j = p; j < p + vehicle.length; j++) {
          this.#coverLow[i * SIZE + p] |= this.#cellLow[i * SIZE + j];
          this.#coverHigh[i * SIZE + p] |= this.#cellHigh[i * SIZE + j];
        }
      }
    });
    this.#conesLow = cones.reduce((bits, cell) => bits | bit(cell, false), 0);
    this.#conesHigh = cones.reduce((bits, cell) => bits | bit(cell, true), 0);

    // A small table is quicker to clear, and most clusters are small. It grows again when it has to.
    this.#table = this.#table.length > 2048 ? new Int32Array(2048) : this.#table.fill(0);
    this.#count = 0;
    let [a, b] = [0, 0];
    positions.forEach((p, i) => { if (i < PER_WORD) a |= p << (i * 3); else b |= p << ((i - PER_WORD) * 3); });
    this.#add(a, b);
  }

  #position(state: number, vehicle: number): number {
    return vehicle < PER_WORD ? (this.#a[state] >> (vehicle * 3)) & 7 : (this.#b[state] >> ((vehicle - PER_WORD) * 3)) & 7;
  }

  /** Returns the slot that holds a state, or the empty slot where it belongs. */
  #slot(a: number, b: number): number {
    const mask = this.#table.length - 1;
    let hash = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b);
    hash ^= hash >>> 15;
    let slot = hash & mask;
    for (let entry = this.#table[slot]; entry && (this.#a[entry - 1] !== a || this.#b[entry - 1] !== b); entry = this.#table[slot]) slot = (slot + 1) & mask;
    return slot;
  }

  /** Records a state, and returns whether it is new. */
  #add(a: number, b: number): boolean {
    const slot = this.#slot(a, b);
    if (this.#table[slot]) return false;
    if (this.#count === this.#a.length) {
      const [grownA, grownB] = [new Int32Array(this.#count * 2), new Int32Array(this.#count * 2)];
      grownA.set(this.#a);
      grownB.set(this.#b);
      [this.#a, this.#b] = [grownA, grownB];
    }
    this.#a[this.#count] = a;
    this.#b[this.#count] = b;
    this.#table[slot] = ++this.#count;
    if (this.#count * 2 > this.#table.length) {
      this.#table = new Int32Array(this.#table.length * 2);
      for (let i = 0; i < this.#count; i++) this.#table[this.#slot(this.#a[i], this.#b[i])] = i + 1;
    }
    return true;
  }

  /** Returns both halves of the cells that are taken in a state. */
  #occupied(a: number, b: number): [low: number, high: number] {
    let low = this.#conesLow;
    let high = this.#conesHigh;
    for (let i = 0; i < this.#lengths.length; i++) {
      const at = i * SIZE + (i < PER_WORD ? (a >> (i * 3)) & 7 : (b >> ((i - PER_WORD) * 3)) & 7);
      low |= this.#coverLow[at];
      high |= this.#coverHigh[at];
    }
    return [low, high];
  }

  /** Calls `visit` with every state that is 1 slide away. With `step`, slides stop after 1 cell. */
  #slides(state: number, visit: (a: number, b: number) => void, step = false) {
    const a = this.#a[state];
    const b = this.#b[state];
    const vehicles = this.#lengths.length;
    const [low, high] = this.#occupied(a, b);
    const cellLow = this.#cellLow;
    const cellHigh = this.#cellHigh;
    for (let i = 0; i < vehicles; i++) {
      const inA = i < PER_WORD;
      const shift = (inA ? i : i - PER_WORD) * 3;
      const from = ((inA ? a : b) >> shift) & 7;
      const line = i * SIZE;
      const length = this.#lengths[i];
      for (let p = from - 1; p >= 0 && !(low & cellLow[line + p] || high & cellHigh[line + p]); p--) {
        const change = (p - from) << shift;
        if (inA) visit(a + change, b); else visit(a, b + change);
        if (step) break;
      }
      for (let p = from + 1; p + length <= SIZE && !(low & cellLow[line + p + length - 1] || high & cellHigh[line + p + length - 1]); p++) {
        const change = (p - from) << shift;
        if (inA) visit(a + change, b); else visit(a, b + change);
        if (step) break;
      }
    }
  }

  /** Finds the whole cluster. Any slide is a series of steps of 1 cell, so following those is enough, and quicker. */
  #discover() {
    const add = (a: number, b: number) => { this.#add(a, b); };
    for (let state = 0; state < this.#count; state++) this.#slides(state, add, true);
  }

  /** Finds every track, and then how many moves each arrangement is from the nearest one with the cabrio at the exit. */
  #connect(board: Board): Network {
    const vehicles = this.#lengths.length;
    let stops = new Int32Array(this.#count * 4);
    let tracks = new Int32Array(this.#count);
    let movers = new Uint8Array(this.#count);
    let stopCount = 0;
    let trackCount = 0;
    const crossingsFrom = new Int32Array(this.#count + 1);
    for (let state = 0; state < this.#count; state++) {
      const a = this.#a[state];
      const b = this.#b[state];
      const [low, high] = this.#occupied(a, b);
      if (stopCount + vehicles * SIZE > stops.length) stops = grow(stops);
      if (trackCount + vehicles >= tracks.length) { tracks = grow(tracks); movers = grow(movers); }
      for (let i = 0; i < vehicles; i++) {
        const from = this.#position(state, i);
        const line = i * SIZE;
        const free = (offset: number) => !(low & this.#cellLow[line + offset] || high & this.#cellHigh[line + offset]);
        // Each track is found from the arrangement at its near end.
        if (from > 0 && free(from - 1)) continue;
        const length = this.#lengths[i];
        let to = from;
        while (to + length < SIZE && free(to + length)) to++;
        if (to === from) continue;
        tracks[trackCount] = stopCount;
        movers[trackCount++] = i;
        stops[stopCount++] = state;
        crossingsFrom[state + 1]++;
        for (let p = from + 1; p <= to; p++) {
          const change = p - from;
          const stop = this.#table[i < PER_WORD ? this.#slot(a + (change << i * 3), b) : this.#slot(a, b + (change << (i - PER_WORD) * 3))] - 1;
          stops[stopCount++] = stop;
          crossingsFrom[stop + 1]++;
        }
      }
    }
    stops = stops.subarray(0, stopCount);
    tracks[trackCount] = stopCount;
    tracks = tracks.subarray(0, trackCount + 1);
    movers = movers.subarray(0, trackCount);

    for (let state = 0; state < this.#count; state++) crossingsFrom[state + 1] += crossingsFrom[state];
    const crossings = new Int32Array(stopCount);
    const next = crossingsFrom.slice(0, this.#count);
    for (let track = 0; track < trackCount; track++) {
      for (let stop = tracks[track]; stop < tracks[track + 1]; stop++) crossings[next[stops[stop]]++] = track;
    }

    // Work outwards from the exit. The first arrangement to be reached on a track settles the rest of it.
    const distances = new Uint8Array(this.#count).fill(UNSOLVABLE);
    const order = new Int32Array(this.#count);
    const settled = new Uint8Array(trackCount);
    let found = 0;
    for (let state = 0; state < this.#count; state++) if ((this.#a[state] & 7) === GOAL) { distances[state] = 0; order[found++] = state; }
    for (let i = 0; i < found; i++) {
      const state = order[i];
      for (let crossing = crossingsFrom[state]; crossing < crossingsFrom[state + 1]; crossing++) {
        const track = crossings[crossing];
        if (settled[track]) continue;
        settled[track] = 1;
        for (let stop = tracks[track]; stop < tracks[track + 1]; stop++) {
          if (distances[stops[stop]] === UNSOLVABLE) { distances[stops[stop]] = distances[state] + 1; order[found++] = stops[stop]; }
        }
      }
    }
    const position = (state: number, vehicle: number) => this.#position(state, vehicle);
    return { board, distances, order: order.subarray(0, found), stops, tracks, movers, crossings, crossingsFrom, position };
  }
}

/** Returns a copy of an array with twice the room, and then some, in case it was tiny. */
function grow<Numbers extends Int32Array | Uint8Array>(numbers: Numbers): Numbers {
  const grown = new (numbers.constructor as new (length: number) => Numbers)(numbers.length * 2 + CELLS * SIZE);
  grown.set(numbers);
  return grown;
}

/** Returns a shortest list of moves that takes the cabrio to the exit, or `null` if there is none. */
export function solve(board: Board): Move[] | null {
  return new Explorer().solve(board);
}
