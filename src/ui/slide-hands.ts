import type { Vehicle } from '../engine/board.ts';
import type { Pointer } from '../render/stage.ts';
import { directionOf, type Hands } from './board-input.ts';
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

/** Slides vehicles along their own length. They are held within their range, so an invalid move cannot be made. */
export function slideHands(view: BoardView, controls: Controls): Hands {
  /** Measures how far along a vehicle's line the pointer is, in cells. */
  const along = (vehicle: number, pointer: Pointer): number | null => {
    const place = view.placeAt(pointer);
    return place && (controls.vehicles[vehicle].vertical ? place.z : place.x);
  };
  const under = (pointer: Pointer) => (controls.playable ? view.vehicleAt(pointer) : null);

  return {
    grab(pointer) {
      const vehicle = under(pointer);
      const start = vehicle === null ? null : along(vehicle, pointer);
      if (vehicle === null || start === null) return null;
      let position = controls.positions[vehicle];
      const grab = start - position;
      const [low, high] = controls.range(vehicle);
      // The drag takes over from any glide, so whatever was still gliding has to arrive now.
      view.place(controls.positions);
      const drop = () => controls.slide(vehicle, position);
      return {
        cursor: 'grabbing',
        follow(pointer) {
          const at = along(vehicle, pointer);
          if (at === null) return;
          position = Math.max(low, Math.min(high, at - grab));
          view.drag(vehicle, position, controls.landing(vehicle, position));
        },
        drop,
        yield() {
          // A vehicle on its way to other cells keeps going.
          if (controls.landing(vehicle, position) !== controls.positions[vehicle]) return false;
          drop();
          return true;
        },
      };
    },

    hover: pointer => (under(pointer) === null ? null : 'grab'),

    press(event) {
      const vehicle = view.chosen;
      if (event.key === ' ' && controls.playable) {
        event.preventDefault();
        const count = controls.vehicles.length;
        const first = event.shiftKey ? count - 1 : 0;
        view.chosen = vehicle === null ? first : (vehicle + (event.shiftKey ? count - 1 : 1)) % count;
        controls.choose(view.chosen);
        return true;
      }
      if (event.key === 'Escape') {
        view.chosen = null;
        return true;
      }
      const direction = directionOf(event.key, view.quarters);
      if (direction === null || vehicle === null) return false;
      event.preventDefault();
      if (controls.vehicles[vehicle].vertical === (direction % 2 === 1)) {
        const to = controls.positions[vehicle] + (direction < 2 ? 1 : -1);
        const [low, high] = controls.range(vehicle);
        if (to >= low && to <= high) controls.slide(vehicle, to);
      }
      return true;
    },
  };
}
