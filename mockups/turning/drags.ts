import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { BoardCamera, cellSize, MAX_TILT } from '../../src/render/camera.ts';
import type { BoardView } from '../../src/ui/board-view.ts';
import { reducedMotion } from '../../src/ui/dom.ts';
import type { Game } from '../../src/ui/game.ts';
import type { Scheme } from './schemes.ts';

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

// Where the grabbed point has to stay in line, a notch only holds the board near to where it is straight. The point then
// catches up with the pointer, and is exactly in line with it for the rest of the way.
const HOLD = 0.06;
const CAUGHT_UP = 0.13;
function gripFor(dragged: number): number {
  const straight = Math.round(dragged);
  const past = Math.abs(dragged - straight);
  if (past >= CAUGHT_UP) return dragged;
  return straight + Math.sign(dragged - straight) * Math.max(0, past - HOLD) * CAUGHT_UP / (CAUGHT_UP - HOLD);
}
function gripFrom(turn: number): number {
  const straight = Math.round(turn);
  const past = Math.abs(turn - straight);
  if (past === 0 || past >= CAUGHT_UP) return turn;
  return straight + Math.sign(turn - straight) * (HOLD + past * (CAUGHT_UP - HOLD) / CAUGHT_UP);
}

/** How far the scroll wheel has to go to tilt the view all the way, in pixels. */
const SCROLL = 600;
/** How long the view takes to cover most of the way to where the scroll wheel has sent it, in milliseconds. */
const EASE = 50;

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
  /** Whether the drag set off to the side, once that is clear. */
  sideways: boolean | null;
  /** Whether Shift was held when the drag began. Pressing it or letting it go after that makes no difference. */
  key: boolean;
}

/**
 * Takes over any drag that begins on the road, before the game hears of it, and moves the view by a scheme instead. Drags of
 * vehicles are left to the game. Returns a function that puts the view back overhead.
 */
export function takeOver(view: BoardView, game: Game, scheme: () => Scheme): () => void {
  const { canvas } = view;
  let drag: Drag | null = null;
  /** Whatever is dragging a vehicle, in case it turns out to be the first of 2 fingers. */
  let held: { id: number; at: Point } | null = null;
  /** Whether Shift is held at the moment. */
  let shift = false;
  /** Counts the times that anything moves the view, so that coming to rest can tell when it is no longer wanted. */
  let changes = 0;

  const at = ({ clientX: x, clientY: y }: PointerEvent): Point => ({ x, y });
  // The camera goes around the board without any other change, so 1 that never turns still finds where a pointer is over the
  // road relative to the middle. It only has to follow the tilt and the size of the window.
  const still = { camera: new BoardCamera(), set: '' };
  const [caster, road] = [new Raycaster(), new Plane(new Vector3(0, 1, 0), 0)];
  /** Finds a point on the screen over the road, as an angle around the middle of the board and a distance from it in cells. */
  const polar = ({ x, y }: Point) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const { clear, tilt } = view;
    const set = JSON.stringify([clear, width, height, tilt]);
    if (set !== still.set) still.camera.frame(clear, { width, height }, tilt, 0);
    still.set = set;
    caster.setFromCamera(new Vector2((x - left) / width * 2 - 1, 1 - (y - top) / height * 2), still.camera.camera);
    const place = caster.ray.intersectPlane(road, new Vector3());
    if (!place) return null;
    const [right, up] = [place.x - PIVOT.x, PIVOT.z - place.z];
    return { angle: Math.atan2(up, right), radius: Math.hypot(right, up) };
  };
  /** The angle on the screen from one finger to the other. */
  const slope = (pointers: ReadonlyMap<number, Point>) => {
    const [first, second] = [...pointers.values()];
    return Math.atan2(first.y - second.y, second.x - first.x);
  };

  /** The place halfway between the fingers. */
  const centre = (pointers: ReadonlyMap<number, Point>): Point => {
    const points = [...pointers.values()];
    return { x: points.reduce((sum, { x }) => sum + x, 0) / points.length, y: points.reduce((sum, { y }) => sum + y, 0) / points.length };
  };

  const begin = (event: PointerEvent): Drag => {
    changes++;
    const place = view.placeAt(event);
    const { top, height } = view.clear;
    return {
      pointers: new Map([[event.pointerId, at(event)]]), from: at(event), tilt: view.tilt, dragged: scheme().grips ? gripFrom(view.turn) : dragFor(view.turn),
      polar: polar(at(event)), around: 0, low: event.offsetY > top + height / 2,
      outside: !place || Math.min(place.x, place.z) < 0 || Math.max(place.x, place.z) > 6, sideways: null, key: event.shiftKey,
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

  /** Turns the board so that the grabbed point is between the middle and a point on the screen. */
  const grip = (held: Drag, point: Point) => {
    const now = polar(point);
    // At the very middle, there is no direction to go by.
    if (!now || now.radius < 0.1) return;
    if (held.polar) held.around += between(held.polar.angle, now.angle);
    held.polar = now;
    view.look(view.tilt, gripFor(held.dragged + held.around));
  };

  /** The tilt that the scroll wheel has asked for, until the view gets there. */
  let asked: number | null = null;
  const lean = async () => {
    let before = performance.now();
    while (asked !== null) {
      const now = await new Promise(requestAnimationFrame);
      if (asked === null) return;
      const left = reducedMotion() ? 0 : (asked - view.tilt) * Math.exp(-Math.max(0, now - before) / EASE);
      before = now;
      const there = Math.abs(left) < 0.001;
      view.look(there ? asked : asked - left, view.turn);
      if (there) asked = null;
      // Tilting moves the road under a pointer that is holding it.
      if (drag?.pointers.size !== 1 || drag.key) continue;
      const [point] = drag.pointers.values();
      if (scheme().grips) grip(drag, point);
      else drag.polar = polar(point);
    }
  };
  canvas.addEventListener('wheel', event => {
    // Browsers report a pinch on a trackpad as scrolling with Ctrl held, which is for the page to handle.
    if (!scheme().scrolls || event.ctrlKey) return;
    event.preventDefault();
    const pixels = event.deltaY * [1, 16, 400][event.deltaMode];
    const idle = asked === null;
    // Scrolling up tilts the view, and scrolling down goes back to overhead.
    asked = Math.max(0, Math.min(MAX_TILT, (asked ?? view.tilt) - pixels / SCROLL * MAX_TILT));
    if (idle) void lean();
  }, { passive: false });

  /** Shows which way a drag would go if Shift decides that, or which way the one that is under way does. */
  const showCursor = () => {
    canvas.classList.toggle('tilting', Boolean(scheme().scrolls) && (drag ? drag.key : shift && !held));
  };
  for (const type of ['keydown', 'keyup'] as const) {
    addEventListener(type, event => {
      shift = event.shiftKey;
      showCursor();
    });
  }

  /** Listens ahead of the game. An event that `take` returns true for never reaches it. */
  const ahead = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', take: (event: PointerEvent) => boolean) => {
    document.addEventListener(type, event => {
      if (event.target !== canvas) return;
      if (take(event)) event.stopPropagation();
      // The page only hears of keys once it has been clicked, but the pointer always knows about Shift.
      shift = event.shiftKey;
      showCursor();
    }, true);
  };

  ahead('pointerdown', event => {
    if (event.button) return false;
    if (event.pointerType === 'touch' && (scheme().id === 'twist' || scheme().scrolls) && (drag || held) && event.pointerId !== held?.id) {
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
      drag!.tilt = view.tilt;
      drag!.from = centre(drag!.pointers);
      return true;
    }
    if (drag) return true;
    // Tilting works from anywhere, because nothing else uses Shift.
    if (game.playable && view.vehicleAt(event) !== null && !(event.shiftKey && scheme().scrolls)) {
      held = { id: event.pointerId, at: at(event) };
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
    const before = drag.pointers.get(event.pointerId)!;
    drag.pointers.set(event.pointerId, at(event));

    const cell = cellSize(view.clear);
    if (scheme().scrolls && twisting) {
      view.look(drag.tilt + (drag.from.y - centre(drag.pointers).y) / cell / TILT_DRAG * MAX_TILT, view.turn);
      return true;
    }
    if (scheme().scrolls && drag.key) {
      asked = null;
      view.look(view.tilt + (before.y - event.clientY) / cell / TILT_DRAG * MAX_TILT, view.turn);
      return true;
    }
    if (scheme().grips) {
      grip(drag, at(event));
      return true;
    }
    const [right, down] = [event.clientX - drag.from.x, event.clientY - drag.from.y];
    const now = polar(at(event));
    if (twisting) {
      drag.around += between(slant, slope(drag.pointers));
    } else {
      if (drag.sideways === null) {
        if (Math.hypot(right, down) < SET_OFF) return true;
        drag.sideways = Math.abs(right) > Math.abs(down);
      }
      if (drag.polar && now) drag.around += between(drag.polar.angle, now.angle) * Math.min(1, now.radius / HUB);
      drag.polar = now;
    }
    const { turn, tilt } = scheme().move({
      right: right / cell, up: -down / cell, around: drag.around, low: drag.low, outside: drag.outside,
      sideways: drag.sideways ?? false, second: twisting ? 'finger' : drag.key && 'key',
    });
    view.look(twisting || scheme().scrolls ? view.tilt : drag.tilt + tilt / TILT_DRAG * MAX_TILT, turnFor(drag.dragged + turn));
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
    asked = null;
    view.look(0, 0);
  };
}
