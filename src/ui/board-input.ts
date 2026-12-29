import { cellSize, MAX_TILT } from '../render/camera.ts';
import type { Pointer } from '../render/stage.ts';
import type { BoardView } from './board-view.ts';
import { Grip } from './grip.ts';
import { listenToScroll } from './scroll.ts';

/** Something on the board that a pointer has hold of. */
export interface Hold {
  /** What the pointer looks like in the meantime. */
  readonly cursor: string;
  /** Called when the pointer moves. */
  follow(pointer: Pointer): void;
  /** Called when the pointer lets go. */
  drop(): void;
  /** Lets go without having done anything, so that a second finger can tilt the view. Returns whether it was still early enough for that. */
  yield(): boolean;
}

/** What pointers and keys do to whatever is on the board, which depends on whether it is being played or edited. */
export interface Hands {
  /** Takes hold of whatever is under a pointer, if there is anything. */
  grab(pointer: Pointer): Hold | null;
  /** Returns what a pointer looks like over something that it could take hold of, or `null` over anything else. */
  hover(pointer: Pointer): string | null;
  /** Does what a key is for, and returns whether it was for anything. */
  press(event: KeyboardEvent): boolean;
}

/** A drag that is under way, and where each of its pointers is now. */
type Drag = { pointers: Map<number, Pointer> } & (
  | { kind: 'hold'; hold: Hold }
  /** There is no grip yet while the pointer is at the very middle of the board, which is in no direction. */
  | { kind: 'turn'; grip: Grip | null }
  | { kind: 'tilt' }
  /** This does nothing, unless a second finger joins it. */
  | { kind: 'idle' }
);

/** What the pointer looks like during each other kind of drag. */
const CURSORS = { turn: 'move', tilt: 'ns-resize', idle: 'default' };

/** How many cells a drag has to cover to tilt the view all the way. */
const TILT_DRAG = 4;
/** How many presses of an arrow key tilt the view all the way. */
const TILT_PRESSES = 8;
/** How many presses of an arrow key turn the board by a quarter. */
const TURN_PRESSES = 6;

/** The arrow keys, clockwise. A quarter turn of the board puts each of its directions where the one before it was. */
const ARROWS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];

/** The keys that do nothing by themselves, but that change what a drag or another key does. */
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'];

/** Returns the direction on the board that an arrow key points in on the screen, as right, down, left, and up from 0 to 3, or `null` for any other key. */
export function directionOf(key: string, quarters: number): number | null {
  const arrow = ARROWS.indexOf(key);
  return arrow < 0 ? null : (arrow + quarters) % 4;
}

/** Turns drags, scrolling, and key presses on the board into other views of it, and passes on those that are for what is on it. */
export class BoardInput {
  #hands: Hands | null = null;
  #drag: Drag | null = null;

  constructor(view: BoardView) {
    const { canvas } = view;
    /** Whether Shift is held, with which a drag tilts the view. */
    let shift = false;
    /** What the pointer looks like where it is, when there is no drag and Shift is not held. */
    let hovering = 'default';
    const showCursor = () => {
      const drag = this.#drag;
      canvas.style.cursor = drag ? drag.kind === 'hold' ? drag.hold.cursor : CURSORS[drag.kind] : shift ? 'ns-resize' : hovering;
    };

    /** Turns the board so that the point that was grabbed is between its middle and the pointer. */
    const follow = (drag: Drag & { kind: 'turn' }) => {
      const [pointer] = drag.pointers.values();
      const angle = view.angleAt(pointer);
      if (angle === null) return;
      drag.grip ??= new Grip(view.turn, angle);
      view.look(view.tilt, drag.grip.follow(angle));
    };
    // Tilting moves the road under a pointer that has hold of it.
    const stopScrolling = listenToScroll(view, () => { if (this.#drag?.kind === 'turn') follow(this.#drag); });

    canvas.addEventListener('pointerdown', event => {
      if (event.button) return;
      const drag = this.#drag;
      if (drag) {
        // A second finger joins the first, unless that is on its way with something already. Anything else is a stray touch.
        const joins = event.pointerType === 'touch' && drag.pointers.size === 1 && (drag.kind !== 'hold' || drag.hold.yield());
        if (!joins) return;
      }
      const pointers = new Map(drag?.pointers).set(event.pointerId, event);
      if (drag || event.shiftKey) {
        stopScrolling();
        this.#drag = { kind: 'tilt', pointers };
      } else {
        const hold = this.#hands?.grab(event);
        if (hold) {
          this.#drag = { kind: 'hold', pointers, hold };
        } else if (view.isOutside(event)) {
          this.#drag = { kind: 'turn', pointers, grip: null };
          follow(this.#drag);
        } else {
          this.#drag = { kind: 'idle', pointers };
        }
      }
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('pointed');
      showCursor();
      // Only the keyboard needs its choice marked, because a pointer is already on its vehicle.
      view.chosen = null;
    });

    canvas.addEventListener('pointermove', event => {
      const drag = this.#drag;
      if (!drag) {
        shift = event.shiftKey;
        hovering = this.#hands?.hover(event) ?? (view.isOutside(event) ? 'move' : 'default');
        showCursor();
        return;
      }
      const before = drag.pointers.get(event.pointerId);
      if (!before) return;
      drag.pointers.set(event.pointerId, event);
      if (drag.kind === 'turn') {
        follow(drag);
      } else if (drag.kind === 'tilt') {
        // With 2 fingers, what counts is how far they go on average.
        const up = (before.clientY - event.clientY) / drag.pointers.size / cellSize(view.clear);
        view.look(view.tilt + up / TILT_DRAG * MAX_TILT, view.turn);
      } else if (drag.kind === 'hold') {
        drag.hold.follow(event);
      }
    });

    // Capture is lost however a drag ends, including when the browser takes the pointer away. Lifting 1 of 2 fingers ends it too,
    // because the other could be anywhere.
    canvas.addEventListener('lostpointercapture', event => {
      const drag = this.#drag;
      if (!drag?.pointers.has(event.pointerId)) return;
      this.#drag = null;
      if (drag.kind === 'hold') drag.hold.drop();
      showCursor();
    });

    for (const type of ['keydown', 'keyup'] as const) {
      addEventListener(type, ({ shiftKey }) => {
        shift = shiftKey;
        showCursor();
      });
    }

    canvas.addEventListener('blur', () => canvas.classList.remove('pointed'));
    canvas.addEventListener('keydown', event => {
      if (!MODIFIERS.includes(event.key)) canvas.classList.remove('pointed');
      if (this.#drag || event.ctrlKey || event.altKey || event.metaKey || this.#hands?.press(event)) return;
      const arrow = directionOf(event.key, 0);
      if (arrow === null) return;
      event.preventDefault();
      const right = arrow === 0 ? 1 : arrow === 2 ? -1 : 0;
      const up = arrow === 3 ? 1 : arrow === 1 ? -1 : 0;
      stopScrolling();
      // Counting in whole presses keeps rounding errors from adding up, so the board can always get back to being straight.
      view.look(view.tilt + up * MAX_TILT / TILT_PRESSES, Math.round(view.turn * TURN_PRESSES + right) / TURN_PRESSES);
    });
  }

  /** Hands the board over, or leaves nothing on it to take hold of. This abandons any drag, because whatever is on the board is about to be replaced. */
  give(hands: Hands | null): void {
    this.#hands = hands;
    this.#drag = null;
  }
}
