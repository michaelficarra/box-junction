import type { Vehicle } from '../engine/board.ts';
import { MAX_TILT } from '../render/camera.ts';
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

/** A drag that is under way: of 1 vehicle, or of the road, which tilts the view. */
type Drag = { pointer: number } & (
  | { vehicle: number; range: readonly [number, number]; grab: number; position: number }
  | { vehicle: null; y: number; tilt: number }
);

/** How much of the board's height a drag has to cover to tilt the view all the way. */
const TILT_DRAG = 0.45;
/** How many presses of an arrow key tilt the view all the way. */
const TILT_PRESSES = 6;

const ARROWS: Partial<Record<string, readonly [vertical: boolean, step: number]>> = {
  ArrowLeft: [false, -1], ArrowRight: [false, 1], ArrowUp: [true, -1], ArrowDown: [true, 1],
};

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
    if (vehicle === null || start === null) drag = { pointer, vehicle: null, y: event.clientY, tilt: view.tilt };
    else {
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
      canvas.style.cursor = under(event) === null ? 'ns-resize' : 'grab';
      return;
    }
    if (event.pointerId !== drag.pointer) return;
    if (drag.vehicle === null) {
      view.tilt = drag.tilt + (drag.y - event.clientY) / (canvas.clientHeight * TILT_DRAG) * MAX_TILT;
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
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const [vertical, step] = arrow;
    const vehicle = view.chosen;
    if (vehicle === null) {
      if (vertical) view.tilt -= step * MAX_TILT / TILT_PRESSES;
      return;
    }
    if (controls.vehicles[vehicle].vertical !== vertical) return;
    const to = controls.positions[vehicle] + step;
    const [low, high] = controls.range(vehicle);
    if (to >= low && to <= high) controls.slide(vehicle, to);
  });

  return () => { drag = null; };
}
