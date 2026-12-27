import type { Vehicle } from '../engine/board.ts';
import { cellSize, MAX_TILT } from '../render/camera.ts';
import type { BoardView } from './board-view.ts';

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

/** A drag that is under way: of 1 vehicle, or of the road, which tilts the view and turns the board. */
type Drag = { pointer: number } & (
  | { vehicle: number; range: readonly [number, number]; grab: number; position: number }
  | { vehicle: null; x: number; y: number; tilt: number; dragged: number; way: 1 | -1 }
);

/** How many cells a drag has to cover to tilt the view all the way. */
const TILT_DRAG = 4;
/** How many presses of an arrow key tilt the view all the way. */
const TILT_PRESSES = 8;
/** How many cells a drag has to cover to turn the board by a quarter. */
const TURN_DRAG = 4;
/** How many presses of an arrow key turn the board by a quarter. */
const TURN_PRESSES = 6;
/** How much of a quarter turn can be dragged, to each side of where the board is straight, before it starts to turn. */
const REST = 0.09;

/** The arrow keys, clockwise. A quarter turn of the board puts each of its directions where the one before it was. */
const ARROWS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];

/**
 * Works out how far the board turns, in quarters, once the road has been dragged by some number of them. The board rests
 * wherever it is straight, so that it is easy to stop there, and so that tilting the view does not turn the board as well.
 */
function turnFor(dragged: number): number {
  const straight = Math.round(dragged);
  const past = dragged - straight;
  return straight + Math.sign(past) * Math.max(0, Math.abs(past) - REST) / (1 - 2 * REST);
}

/** Works out how far the road would have been dragged for the board to have turned this far. */
function dragFor(turn: number): number {
  const straight = Math.round(turn);
  const past = turn - straight;
  return straight + past * (1 - 2 * REST) + Math.sign(past) * REST;
}

/**
 * Turns drags and key presses on the board into moves. Vehicles are held within their range, so an invalid move cannot be
 * made. Returns a function that abandons any drag, for when the vehicles are about to be replaced.
 */
export function listenToBoard(view: BoardView, controls: Controls): () => void {
  const { canvas } = view;
  let drag: Drag | null = null;

  /** Measures how far along a vehicle's line the pointer is, in cells. */
  const along = (vehicle: number, event: PointerEvent): number | null => {
    const place = view.placeAt(event);
    return place && (controls.vehicles[vehicle].vertical ? place.z : place.x);
  };
  const under = (event: PointerEvent) => (controls.playable ? view.vehicleAt(event) : null);

  canvas.addEventListener('pointerdown', event => {
    if (event.button || drag) return;
    const pointer = event.pointerId;
    const vehicle = under(event);
    const start = vehicle === null ? null : along(vehicle, event);
    if (vehicle === null || start === null) {
      // The road goes the same way as the pointer, so what turns the board clockwise above the middle does the opposite below it.
      const { top, height } = view.clear;
      const way = event.offsetY > top + height / 2 ? 1 : -1;
      drag = { pointer, vehicle: null, x: event.clientX, y: event.clientY, tilt: view.tilt, dragged: dragFor(view.turn), way };
    } else {
      const position = controls.positions[vehicle];
      drag = { pointer, vehicle, range: controls.range(vehicle), grab: start - position, position };
      // The drag takes over from any glide, so whatever was still gliding has to arrive now.
      view.place(controls.positions);
      canvas.style.cursor = 'grabbing';
    }
    canvas.setPointerCapture(pointer);
    // Only the keyboard needs its choice marked, because a pointer is already on its vehicle.
    view.chosen = null;
  });

  canvas.addEventListener('pointermove', event => {
    if (!drag) {
      canvas.style.cursor = under(event) === null ? 'move' : 'grab';
      return;
    }
    if (event.pointerId !== drag.pointer) return;
    if (drag.vehicle === null) {
      const cell = cellSize(view.clear);
      const [up, right] = [(drag.y - event.clientY) / cell, (event.clientX - drag.x) / cell];
      view.look(drag.tilt + up / TILT_DRAG * MAX_TILT, turnFor(drag.dragged + right / TURN_DRAG * drag.way));
      return;
    }
    const at = along(drag.vehicle, event);
    if (at === null) return;
    drag.position = Math.max(drag.range[0], Math.min(drag.range[1], at - drag.grab));
    view.drag(drag.vehicle, drag.position, controls.landing(drag.vehicle, drag.position));
  });

  // Capture is lost however a drag ends, including when the browser takes the pointer away.
  canvas.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== drag?.pointer) return;
    const { vehicle } = drag;
    if (vehicle !== null) {
      controls.slide(vehicle, drag.position);
      canvas.style.cursor = 'grab';
    }
    drag = null;
  });

  canvas.addEventListener('keydown', event => {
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
