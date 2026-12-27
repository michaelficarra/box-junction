import { cellSize, MAX_TILT } from '../../src/render/camera.ts';
import type { BoardView } from '../../src/ui/board-view.ts';
import { reducedMotion } from '../../src/ui/dom.ts';
import type { Game } from '../../src/ui/game.ts';
import type { Motion, Scheme } from './schemes.ts';

/** The place on the board that it turns around. */
const PIVOT = { x: 3.1, z: 3 };
/** How many cells a drag has to cover to tilt the view all the way. */
const TILT_DRAG = 4;
/** How far a drag has to go before it is clear which way it is going, in pixels. */
const SET_OFF = 6;
/** Closer to the middle than this many cells, a small movement would turn a wheel a long way, so it is slowed down. */
const HUB = 1.5;
/** How long the board takes to come to rest, in milliseconds. */
const SETTLE = 220;
/** How much of a quarter a flick has to cover for the board to go on to the next one. */
const FLICK = 0.05;

// The game has the same notches: some of each quarter turn is lost to where the board is straight.
const REST = 0.09;
function turnFor(dragged: number): number {
  const straight = Math.round(dragged);
  const past = dragged - straight;
  return straight + Math.sign(past) * Math.max(0, Math.abs(past) - REST) / (1 - 2 * REST);
}
function dragFor(turn: number): number {
  const straight = Math.round(turn);
  const past = turn - straight;
  return straight + past * (1 - 2 * REST) + Math.sign(past) * REST;
}

interface Point { x: number; y: number }
/** The smallest turn from one angle to another, in quarters. */
const between = (from: number, to: number) => {
  const turn = (to - from) / (Math.PI / 2);
  return turn - 4 * Math.round(turn / 4);
};

/** A drag of the road, along with where the view was when it began. */
interface Drag {
  pointers: Map<number, Point>;
  from: Point;
  tilt: number;
  dragged: number;
  /** Where the pointer was over the road, as an angle around the middle of the board and a distance from it. */
  polar: { angle: number; radius: number } | null;
  around: number;
  low: boolean;
  outside: boolean;
  course: Pick<Motion, 'sideways' | 'circling'> | null;
  key: boolean;
}

/**
 * Takes over any drag that begins on the road, before the game hears of it, and moves the view by a scheme instead. Drags of
 * vehicles are left to the game. Returns a function that puts the view back overhead.
 */
export function takeOver(view: BoardView, game: Game, scheme: () => Scheme): () => void {
  const { canvas } = view;
  let drag: Drag | null = null;
  /** A finger that is dragging a vehicle, in case it turns out to be the first finger of a twist. */
  let held: { id: number; at: Point } | null = null;
  /** Counts the times that anything moves the view, so that coming to rest can tell when it is no longer wanted. */
  let changes = 0;

  const at = ({ clientX: x, clientY: y }: PointerEvent): Point => ({ x, y });
  /** Finds a pointer over the road, in cells from the middle of the board to the right and up as they are on the screen. */
  const over = (event: PointerEvent) => {
    const place = view.placeAt(event);
    if (!place) return null;
    const [x, z, angle] = [place.x - PIVOT.x, place.z - PIVOT.z, view.turn * Math.PI / 2];
    return { x: x * Math.cos(angle) + z * Math.sin(angle), y: x * Math.sin(angle) - z * Math.cos(angle) };
  };
  const polar = (event: PointerEvent) => {
    const place = over(event);
    return place && { angle: Math.atan2(place.y, place.x), radius: Math.hypot(place.x, place.y) };
  };
  /** The angle on the screen from one finger to the other. */
  const slope = (pointers: ReadonlyMap<number, Point>) => {
    const [first, second] = [...pointers.values()];
    return Math.atan2(first.y - second.y, second.x - first.x);
  };

  const begin = (event: PointerEvent): Drag => {
    changes++;
    const place = view.placeAt(event);
    const { top, height } = view.clear;
    return {
      pointers: new Map([[event.pointerId, at(event)]]), from: at(event), tilt: view.tilt, dragged: dragFor(view.turn),
      polar: polar(event), around: 0, low: event.offsetY > top + height / 2,
      outside: !place || Math.min(place.x, place.z) < 0 || Math.max(place.x, place.z) > 6, course: null, key: event.shiftKey,
    };
  };

  /** Eases the board to where it is straight, which is the next quarter if it was on its way there. */
  const settle = async (from: number) => {
    const [began, straight] = [view.turn, Math.round(from)];
    const ahead = began - straight;
    const to = straight + Math.sign(ahead) * Math.floor(Math.abs(ahead) + 1 - FLICK);
    const [change, start] = [++changes, performance.now()];
    for (let progress = reducedMotion() ? 1 : 0; ; ) {
      view.look(view.tilt, began + (to - began) * (1 - (1 - progress) ** 3));
      if (progress === 1) return;
      const now = await new Promise(requestAnimationFrame);
      if (change !== changes) return;
      progress = Math.max(0, Math.min(1, (now - start) / SETTLE));
    }
  };

  /** Listens ahead of the game. An event that `take` returns true for never reaches it. */
  const ahead = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', take: (event: PointerEvent) => boolean) => {
    document.addEventListener(type, event => { if (event.target === canvas && take(event)) event.stopPropagation(); }, true);
  };

  ahead('pointerdown', event => {
    if (event.button) return false;
    if (event.pointerType === 'touch' && scheme().id === 'twist' && (drag || held) && event.pointerId !== held?.id) {
      if (held) {
        // The first finger lets go of its vehicle, which has hardly moved.
        drag = begin(event);
        drag.pointers = new Map([[held.id, held.at], [event.pointerId, at(event)]]);
        canvas.releasePointerCapture(held.id);
        held = null;
      } else if (drag!.pointers.size < 2) {
        drag!.pointers.set(event.pointerId, at(event));
      }
      canvas.setPointerCapture(event.pointerId);
      drag!.around = 0;
      drag!.dragged = dragFor(view.turn);
      return true;
    }
    if (drag) return true;
    if (game.playable && view.vehicleAt(event) !== null) {
      if (event.pointerType === 'touch') held = { id: event.pointerId, at: at(event) };
      return false;
    }
    drag = begin(event);
    view.chosen = null;
    canvas.setPointerCapture(event.pointerId);
    return true;
  });

  ahead('pointermove', event => {
    if (event.pointerId === held?.id) held.at = at(event);
    if (!drag) return false;
    if (!drag.pointers.has(event.pointerId)) return true;
    const twisting = drag.pointers.size > 1;
    const slant = twisting ? slope(drag.pointers) : 0;
    drag.pointers.set(event.pointerId, at(event));

    const cell = cellSize(view.clear);
    const [right, down] = [event.clientX - drag.from.x, event.clientY - drag.from.y];
    const now = polar(event);
    if (twisting) {
      drag.around += between(slant, slope(drag.pointers));
    } else {
      if (!drag.course) {
        if (Math.hypot(right, down) < SET_OFF) return true;
        const turned = drag.polar && now ? between(drag.polar.angle, now.angle) * Math.PI / 2 * drag.polar.radius : 0;
        const outwards = drag.polar && now ? now.radius - drag.polar.radius : 0;
        drag.course = { sideways: Math.abs(right) > Math.abs(down), circling: Math.abs(turned) > Math.abs(outwards) };
      }
      if (drag.polar && now) drag.around += between(drag.polar.angle, now.angle) * Math.min(1, now.radius / HUB);
      drag.polar = now;
    }
    const { turn, tilt } = scheme().move({
      right: right / cell, up: -down / cell, around: drag.around, low: drag.low, outside: drag.outside,
      ...drag.course ?? { sideways: false, circling: false }, second: twisting ? 'finger' : drag.key && 'key',
    });
    view.look(twisting ? view.tilt : drag.tilt + tilt / TILT_DRAG * MAX_TILT, turnFor(drag.dragged + turn));
    return true;
  });

  const end = (event: PointerEvent) => {
    if (event.pointerId === held?.id) held = null;
    if (!drag?.pointers.delete(event.pointerId)) return false;
    // The finger that is left after a twist could be anywhere, so it does nothing until it is lifted as well.
    if (drag.pointers.size) {
      drag = null;
      return true;
    }
    const from = turnFor(drag.dragged);
    drag = null;
    if (scheme().settles) void settle(from);
    return true;
  };
  ahead('pointerup', end);
  ahead('pointercancel', end);
  // Safari would zoom the page along with a twist.
  document.addEventListener('gesturestart', event => event.preventDefault());

  return () => {
    changes++;
    view.look(0, 0);
  };
}
