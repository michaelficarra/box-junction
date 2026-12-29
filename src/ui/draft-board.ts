import { EXIT_ROW, SIZE, type Board, type Kind } from '../engine/board.ts';
import { boardOf, cellsOf, drawPart, hatchDrawing, hatchMoving, middleOf, partNear, partsOf, problemWith, rearrange, type Cell, type Part } from '../game/draft.ts';
import { describePlace, describeProblem } from '../game/words.ts';
import { dressLevel, dressNext, turnCone, type Look } from '../render/appearance.ts';
import type { Pointer, View } from '../render/stage.ts';
import { directionOf, type Hands, type Hold } from './board-input.ts';
import { focusBoard, type BoardView } from './board-view.ts';
import { announce, find } from './dom.ts';

/** A place on the board, in cells from its top left corner. */
type Place = { x: number; z: number };

/** Something on the board that is being edited, along with everything about how it looks, which it keeps wherever it goes. */
interface Item extends Part {
  name: string;
  /** How a vehicle looks, or `null` for a cone. */
  look: Look | null;
  /** Which way a cone faces, in radians. */
  turn: number;
}
type Vehicle = Item & { kind: Kind; look: Look };
const isVehicle = (item: Item): item is Vehicle => item.look !== null;

/** Something new that is being drawn, or something that is being moved, by a pointer or from the keyboard. */
interface Grasp {
  /** Goes to a place, and returns what there is to say about that: what would be where, or why nothing can go there. */
  follow(at: Place): string;
  drop(): void;
  /** Whether letting go now would leave everything as it was. */
  readonly idle: boolean;
}

/** How far a pointer has to go before it is dragging, in pixels. */
const SLOP = 6;

const describe = (item: Item) => `${item.name}, ${describePlace(item)}.`;
/** Returns whatever a cone needs apart from its place, for a board that it is on or about to be added to. */
const coneIn = (board: Board, part: Part) => ({ name: 'Cone', look: null, turn: turnCone(board, cellsOf(part)[0]) });
const sameSpot = (one: Part, other: Part) => one.vertical === other.vertical && one.line === other.line && one.length === other.length && one.position === other.position;
const cellAt = ({ x, z }: Place): Cell => ({ row: Math.floor(z), column: Math.floor(x) });
const centreOf = ({ row, column }: Cell): Place => ({ x: column + 0.5, z: row + 0.5 });
const within = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The board while a level is being edited, and what pointers and keys do to it. */
export class DraftBoard implements Hands {
  readonly #view: BoardView;
  readonly #cross = find<HTMLButtonElement>('#cross');
  readonly #changed: () => void;
  readonly #refused: (reason: string) => void;
  /** The vehicles, starting with the cabrio, and then the cones. */
  #items: readonly Item[] = [];
  /** What the view last had on the board. That includes anything that is being drawn. */
  #shown: readonly Item[] = [];
  #chosen: Item | null = null;
  /** The cell that the keyboard is at, once it has been used. If something is chosen, this is 1 of its cells. */
  #cell: Cell | null = null;
  /** Whatever the keyboard has hold of, and the cell where it took hold. */
  #held: { grasp: Grasp; from: Cell } | null = null;
  /** Every board so far, by its ID, so that everything on it looks the same if someone goes back to it. */
  readonly #known = new Map<string, readonly Item[]>();

  /** Calls `changed` after each change that someone makes on the board itself, and `refused` with the reason whenever something cannot go where someone tried to put it. */
  constructor(view: BoardView, { changed, refused }: { changed: () => void; refused: (reason: string) => void }) {
    this.#view = view;
    this.#changed = changed;
    this.#refused = refused;
    this.#cross.addEventListener('click', () => {
      // The button is about to go, so the focus needs somewhere else to be.
      focusBoard(this.#cross.matches(':focus-visible'));
      this.#remove();
    });
  }

  get board(): Board { return boardOf(this.#items); }
  /** Whether there is nothing but the cabrio. */
  get empty(): boolean { return this.#items.length === 1; }

  /** Shows a level. A `fresh` one looks as it does in the game, and any other looks as it did the last time that it was here. */
  open(start: Board, id: string, fresh: boolean): void {
    const looks = dressLevel(start, id);
    const known = fresh ? undefined : this.#known.get(id);
    this.#items = known ?? partsOf(start).map((part, i) => ({ ...part, ...(part.kind === 'cone' ? coneIn(start, part) : { name: looks[i].name, look: looks[i], turn: 0 }) }));
    this.remember(id);
    this.#cell = null;
    this.#settle(null);
    this.#view.drawn = () => this.#placeCross();
  }

  /** Keeps how everything looks on the board, given its ID. */
  remember(id: string): void { this.#known.set(id, this.#items); }

  close(): void {
    this.#cell = null;
    this.#settle(null);
    this.#view.drawn = null;
    // Something else is about to use the view.
    this.#shown = [];
  }

  /** Puts the vehicles where another arrangement of the same board has them. */
  rearrange(board: Board): void {
    this.#items = rearrange(this.#items, board);
    this.#settle(null);
  }

  /** Adds a vehicle or a cone, and chooses it. */
  add(part: Part | Item): void {
    const item = 'name' in part ? part : this.#dress(part);
    this.#items = this.#with(item);
    this.#settle(item);
    announce(`Added ${describe(item)}`);
  }

  /** Removes everything but the cabrio. */
  clear(): void {
    this.#items = this.#items.slice(0, 1);
    this.#settle(null);
  }

  // --- Pointers -------------------------------------------------------------------------------------------------

  grab(pointer: Pointer): Hold | null {
    // This abandons whatever the keyboard has hold of.
    if (this.#held) this.#settle(null);
    this.#cell = null;
    const index = this.#view.partAt(pointer);
    const item = index === null ? null : this.#items[index];
    // A pointer touches the top of a vehicle, but draws on the road.
    const locate = (pointer: Pointer) => (item ? this.#view.placeAt(pointer) : this.#view.roadAt(pointer));
    const from = locate(pointer);
    if (!from || (!item && this.#view.isOutside(pointer))) return null;
    // The road goes a little way beyond the cells before it reaches the barriers.
    const cell = { row: within(cellAt(from).row, 0, SIZE - 1), column: within(cellAt(from).column, 0, SIZE - 1) };
    const grasp = item ? this.#move(item, from) : this.#draw(cell);
    let dragging = false;
    // A button or a key can change the board in the meantime, and then there is nothing left to hold.
    const before = this.#items;
    const gone = () => this.#items !== before;
    return {
      cursor: item ? 'grabbing' : 'crosshair',
      follow: next => {
        if (gone()) return;
        dragging ||= Math.hypot(next.clientX - pointer.clientX, next.clientY - pointer.clientY) >= SLOP;
        const at = dragging && locate(next);
        if (at) grasp.follow(at);
      },
      drop: () => {
        if (gone()) return;
        if (!dragging && item) {
          this.#settle(this.#chosen === item ? null : item);
          if (this.#chosen) announce(describe(item));
          return;
        }
        if (!dragging) grasp.follow(centreOf(cell));
        grasp.drop();
      },
      yield: () => {
        if (gone()) return true;
        if (dragging && !grasp.idle) return false;
        this.#settle(this.#chosen);
        return true;
      },
    };
  }

  hover(pointer: Pointer): string | null {
    return this.#view.partAt(pointer) !== null ? 'grab' : this.#view.isOutside(pointer) ? null : 'crosshair';
  }

  // --- The keyboard ---------------------------------------------------------------------------------------------

  press(event: KeyboardEvent): boolean {
    const direction = directionOf(event.key, this.#view.quarters);
    if (direction !== null) {
      // Until the keyboard is at a cell, the arrow keys are for the view.
      if (!this.#cell) return false;
      this.#go(this.#cell, direction);
    } else if (event.key === ' ' || event.key === 'Enter') this.#use();
    else if (event.key === 'Delete' || event.key === 'Backspace') this.#remove();
    else if (event.key === 'Escape') {
      if (this.#held) {
        this.#visit(this.#held.from);
      } else {
        this.#cell = null;
        this.#settle(null);
      }
      return true;
    } else return false;
    event.preventDefault();
    return true;
  }

  /** Goes to the next cell in a direction, or to the first one beyond whatever is at this one, unless that is on the move. */
  #go(from: Cell, direction: number): void {
    const [across, down] = [[1, 0], [0, 1], [-1, 0], [0, -1]][direction];
    const next = ({ row, column }: Cell) => ({ row: within(row + down, 0, SIZE - 1), column: within(column + across, 0, SIZE - 1) });
    let to = next(from);
    if (this.#held) {
      this.#cell = to;
      announce(this.#held.grasp.follow(centreOf(to)));
      return;
    }
    const here = this.#itemAt(from);
    for (let i = 1; i < SIZE && here && this.#itemAt(to) === here; i++) to = next(to);
    this.#visit(here && this.#itemAt(to) === here ? from : to);
  }

  /** Marks a cell, or whatever is on it. */
  #visit(cell: Cell): void {
    this.#cell = cell;
    const item = this.#itemAt(cell);
    this.#settle(item);
    announce(item ? describe(item) : `Empty, row ${cell.row + 1}, column ${cell.column + 1}.`);
  }

  /** Takes hold of whatever is on the marked cell, or starts to draw there, or else lets go again. The first time, this only marks something. */
  #use(): void {
    if (!this.#cell) {
      this.#visit(cellAt(middleOf(this.#chosen ?? this.#items[0])));
      return;
    }
    if (this.#held) {
      this.#held.grasp.drop();
      return;
    }
    const item = this.#itemAt(this.#cell);
    const from = centreOf(this.#cell);
    this.#held = { grasp: item ? this.#move(item, from) : this.#draw(this.#cell), from: this.#cell };
    this.#held.grasp.follow(from);
    announce(item ? `Picked up ${item.name}.` : 'Drawing.');
  }

  #itemAt({ row, column }: Cell): Item | null {
    return this.#items.find(item => cellsOf(item).includes(row * SIZE + column)) ?? null;
  }

  // --- Changes --------------------------------------------------------------------------------------------------

  /** Begins to draw something new. */
  #draw(from: Cell): Grasp {
    const hatched = hatchDrawing(from, this.#items);
    let drawn: Item | null = null;
    let items = this.#items;
    let refusal = '';
    return {
      follow: at => {
        const to = cellAt(at);
        const { part, problem } = drawPart(from, to, this.#items);
        // Anything that is still the same stays, because it takes a moment to put something else on the board.
        if (!part || !drawn || !sameSpot(part, drawn)) {
          drawn = part && this.#dress(part);
          items = drawn ? this.#with(drawn) : this.#items;
        }
        this.#show(items, { hatched, landing: drawn && { part: items.indexOf(drawn), spot: drawn } });
        refusal = problem ? describeProblem(problem, to.row === from.row && to.column === from.column ? 'cone' : 'car') : '';
        return drawn ? describe(drawn) : refusal;
      },
      drop: () => {
        if (drawn) {
          this.add(drawn);
          this.#changed();
          return;
        }
        this.#settle(null);
        this.#refused(refusal);
      },
      get idle() { return !drawn || drawn.kind === 'cone'; },
    };
  }

  /** Begins to move something, from the place where it was taken hold of. */
  #move(item: Item, from: Place): Grasp {
    const part = this.#items.indexOf(item);
    const others = this.#items.filter(other => other !== item);
    const hatched = hatchMoving(item, others);
    const middle = middleOf(item);
    let to: Item | null = item;
    let refusal = '';
    return {
      follow: at => {
        const [x, z] = [middle.x + at.x - from.x, middle.z + at.z - from.z];
        // The cabrio stays in its row, however far the pointer goes from it.
        const over = { x, z: item.kind === 'cabrio' ? within(z, EXIT_ROW, EXIT_ROW + 1) : z };
        const next = { ...item, ...partNear(item, item.kind === 'cabrio' ? { x, z: EXIT_ROW + 0.5 } : over) };
        const problem = problemWith(next, others);
        to = problem ? null : next;
        this.#show(this.#items, { hatched, lifted: { part, ...over }, landing: to && { part, spot: to } });
        refusal = problem ? describeProblem(problem, item.kind) : '';
        return to ? describe(to) : refusal;
      },
      drop: () => {
        if (!to || sameSpot(to, item)) {
          this.#settle(item);
          if (!to) this.#refused(refusal);
          return;
        }
        this.#items = this.#items.with(part, to);
        this.#settle(to);
        this.#changed();
        announce(`Moved ${to.name} to ${describePlace(to)}.`);
      },
      get idle() { return to !== null && sameSpot(to, item); },
    };
  }

  #remove(): void {
    const item = this.#chosen;
    if (!item || this.#held) return;
    if (item.kind === 'cabrio') {
      this.#refused('Every level needs the cabrio.');
      return;
    }
    this.#items = this.#items.filter(other => other !== item);
    this.#settle(null);
    this.#changed();
    announce(`Removed ${item.name}.`);
  }

  /** Decides how something new looks. */
  #dress(part: Part): Item {
    if (part.kind === 'cone') return { ...part, ...coneIn(this.board, part) };
    const look = dressNext(part.kind === 'truck' ? 'truck' : 'car', this.#items.filter(isVehicle));
    return { ...part, name: look.name, look, turn: 0 };
  }

  /** Returns everything on the board along with something new. Vehicles go before the cones, which is how the view counts them. */
  #with(item: Item): Item[] {
    const items = [...this.#items, item];
    return [...items.filter(isVehicle), ...items.filter(other => !isVehicle(other))];
  }

  // --- The view -------------------------------------------------------------------------------------------------

  /** Shows the board as it is, with nothing on the move and something chosen on it. Without that, the cell that the keyboard is at is marked. */
  #settle(chosen: Item | null): void {
    this.#held = null;
    this.#chosen = chosen;
    // The keyboard can have gone further than whatever it had hold of.
    if (this.#cell && chosen && this.#itemAt(this.#cell) !== chosen) this.#cell = cellAt(middleOf(chosen));
    const cell = this.#cell && { vertical: false, line: this.#cell.row, length: 1, position: this.#cell.column };
    this.#show(this.#items, { chosen: chosen ?? cell });
  }

  #show(items: readonly Item[], marks: Partial<Pick<View, 'chosen' | 'landing' | 'lifted' | 'hatched'>>): void {
    if (items.length !== this.#shown.length || items.some((item, i) => item !== this.#shown[i])) {
      this.#shown = items;
      const vehicles = items.filter(isVehicle);
      const cones = items.filter(item => !isVehicle(item));
      const board = { vehicles, positions: vehicles.map(({ position }) => position), cones: cones.map(cone => cellsOf(cone)[0]) };
      this.#view.show(board, vehicles.map(({ look }) => look), cones.map(({ turn }) => turn));
    }
    this.#cross.hidden = !marks.chosen || !this.#chosen || this.#chosen.kind === 'cabrio';
    this.#view.mark(marks);
  }

  /** Keeps the cross on a corner of whatever is chosen. */
  #placeCross(): void {
    if (this.#cross.hidden || !this.#chosen) return;
    const { vertical, line, position, name } = this.#chosen;
    const { x, y } = vertical ? this.#view.onCanvas(line + 0.9, position + 0.1) : this.#view.onCanvas(position + 0.1, line + 0.1);
    this.#cross.setAttribute('aria-label', `Remove ${name}`);
    this.#cross.style.cssText = `left: ${x}px; top: ${y}px; --cell: ${this.#view.cell}px`;
  }
}
