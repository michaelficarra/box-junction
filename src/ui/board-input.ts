import type { Vehicle } from '../engine/board.ts';
import { cellSize, MAX_TILT } from '../render/camera.ts';
import type { Pointer } from '../render/stage.ts';
import type { BoardView } from './board-view.ts';
import { Grip } from './grip.ts';
import { listenToScroll } from './scroll.ts';

/** What pointers and keys can do to a game. Positions are where vehicles are shown, so the cabrio can go past the edge. */
export interface Controls {
  readonly vehicles: readonly Vehicle[];
  /** Whether the vehicles can be moved at all. */
  readonly playable: boolean;
  /** Where each vehicle belongs, even if it is still on its way there. */
  readonly positions: readonly number[];
  range(vehicle: number): readonly [low: number, high: number];
  /** Returns where a vehicle would land if it were let go at a place that can be between 2 cells. */
  landing(vehicle: number, at: number): number;
  /** Slides a vehicle to where it lands if it is let go at a place. */
  slide(vehicle: number, at: number): void;
  /** Called when a vehicle is chosen from the keyboard. */
  choose(vehicle: number): void;
}

/** A drag that is under way, and where each of its pointers is now. */
type Drag = { pointers: Map<number, Pointer> } & (
  | { kind: 'slide'; vehicle: number; range: readonly [number, number]; grab: number; position: number }
  /** There is no grip yet while the pointer is at the very middle of the board, which is in no direction. */
  | { kind: 'turn'; grip: Grip | null }
  | { kind: 'tilt' }
  /** This does nothing, unless a second finger joins it. */
  | { kind: 'idle' }
);

/** What the pointer looks like during each kind of drag. */
const CURSORS: Record<Drag['kind'], string> = { slide: 'grabbing', turn: 'move', tilt: 'ns-resize', idle: 'default' };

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

/**
 * Turns drags, scrolling, and key presses on the board into moves, and into other views of it. Vehicles are held within their
 * range, so an invalid move cannot be made. Returns a function that abandons any drag, for when the vehicles are about to be
 * replaced.
 */
export function listenToBoard(view: BoardView, controls: Controls): () => void {
  const { canvas } = view;
  let drag: Drag | null = null;
  /** Whether Shift is held, with which a drag tilts the view. */
  let shift = false;
  /** What the pointer looks like where it is, when there is no drag and Shift is not held. */
  let hovering = 'default';

  /** Measures how far along a vehicle's line the pointer is, in cells. */
  const along = (vehicle: number, pointer: Pointer): number | null => {
    const place = view.placeAt(pointer);
    return place && (controls.vehicles[vehicle].vertical ? place.z : place.x);
  };
  const under = (pointer: Pointer) => (controls.playable ? view.vehicleAt(pointer) : null);
  const showCursor = () => { canvas.style.cursor = drag ? CURSORS[drag.kind] : shift ? 'ns-resize' : hovering; };

  /** Turns the board so that the point that was grabbed is between its middle and the pointer. */
  const follow = (drag: Drag & { kind: 'turn' }) => {
    const [pointer] = drag.pointers.values();
    const angle = view.angleAt(pointer);
    if (angle === null) return;
    drag.grip ??= new Grip(view.turn, angle);
    view.look(view.tilt, drag.grip.follow(angle));
  };
  // Tilting moves the road under a pointer that has hold of it.
  const stopScrolling = listenToScroll(view, () => { if (drag?.kind === 'turn') follow(drag); });

  /** Whether a new pointer is a second finger for a drag, instead of a stray touch. A vehicle on its way to other cells keeps going. */
  const joins = (drag: Drag, { pointerType }: PointerEvent) => pointerType === 'touch' && drag.pointers.size === 1
    && (drag.kind !== 'slide' || controls.landing(drag.vehicle, drag.position) === controls.positions[drag.vehicle]);

  canvas.addEventListener('pointerdown', event => {
    if (event.button || (drag && !joins(drag, event))) return;
    const pointers = new Map(drag?.pointers).set(event.pointerId, event);
    if (drag || event.shiftKey) {
      if (drag?.kind === 'slide') controls.slide(drag.vehicle, drag.position);
      stopScrolling();
      drag = { kind: 'tilt', pointers };
    } else {
      const vehicle = under(event);
      const start = vehicle === null ? null : along(vehicle, event);
      if (vehicle !== null && start !== null) {
        const position = controls.positions[vehicle];
        drag = { kind: 'slide', pointers, vehicle, range: controls.range(vehicle), grab: start - position, position };
        // The drag takes over from any glide, so whatever was still gliding has to arrive now.
        view.place(controls.positions);
      } else if (view.isOutside(event)) {
        drag = { kind: 'turn', pointers, grip: null };
        follow(drag);
      } else {
        drag = { kind: 'idle', pointers };
      }
    }
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('pointed');
    showCursor();
    // Only the keyboard needs its choice marked, because a pointer is already on its vehicle.
    view.chosen = null;
  });

  canvas.addEventListener('pointermove', event => {
    if (!drag) {
      shift = event.shiftKey;
      hovering = under(event) !== null ? 'grab' : view.isOutside(event) ? 'move' : 'default';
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
    } else if (drag.kind === 'slide') {
      const at = along(drag.vehicle, event);
      if (at === null) return;
      drag.position = Math.max(drag.range[0], Math.min(drag.range[1], at - drag.grab));
      view.drag(drag.vehicle, drag.position, controls.landing(drag.vehicle, drag.position));
    }
  });

  // Capture is lost however a drag ends, including when the browser takes the pointer away. Lifting 1 of 2 fingers ends it too,
  // because the other could be anywhere.
  canvas.addEventListener('lostpointercapture', event => {
    if (!drag?.pointers.has(event.pointerId)) return;
    if (drag.kind === 'slide') controls.slide(drag.vehicle, drag.position);
    drag = null;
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
    if (drag || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === ' ' && controls.playable) {
      event.preventDefault();
      const count = controls.vehicles.length;
      const first = event.shiftKey ? count - 1 : 0;
      view.chosen = view.chosen === null ? first : (view.chosen + (event.shiftKey ? count - 1 : 1)) % count;
      controls.choose(view.chosen);
      return;
    }
    if (event.key === 'Escape') {
      view.chosen = null;
      return;
    }
    const arrow = ARROWS.indexOf(event.key);
    if (arrow < 0) return;
    event.preventDefault();
    const vehicle = view.chosen;
    if (vehicle === null) {
      const up = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
      const right = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      stopScrolling();
      // Counting in whole presses keeps rounding errors from adding up, so the board can always get back to being straight.
      view.look(view.tilt + up * MAX_TILT / TILT_PRESSES, Math.round(view.turn * TURN_PRESSES + right) / TURN_PRESSES);
      return;
    }
    // The arrow points somewhere on the screen, and this is where that is on the board.
    const direction = (arrow + view.quarters) % 4;
    if (controls.vehicles[vehicle].vertical !== (direction % 2 === 1)) return;
    const to = controls.positions[vehicle] + (direction < 2 ? 1 : -1);
    const [low, high] = controls.range(vehicle);
    if (to >= low && to <= high) controls.slide(vehicle, to);
  });

  return () => { drag = null; };
}
