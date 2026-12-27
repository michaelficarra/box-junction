import type { Board, Kind } from '../engine/board.ts';
import { COLOURS } from './colours.ts';
import { VARIANTS } from './models.ts';

/** How 1 vehicle of a level looks. */
export interface Look {
  /** What to call the vehicle, such as "Lagoon saloon". */
  name: string;
  /** An index into the variants of the vehicle's kind. */
  variant: number;
  /** An index into the sequence of colours, or `null` for the cabrio's gold. */
  colour: number | null;
  /** Whether the vehicle faces left or up, instead of right or down. */
  reversed: boolean;
}

/**
 * Decides how the vehicles of a level look, from its start board. A level works through the colours, and through the
 * variants of each kind, in order. `seed` sets which variants come first, so that levels differ from each other while
 * each one always looks the same.
 */
export function dress(start: Board, seed: number): Look[] {
  const used: Record<Kind, number> = { cabrio: 0, car: 0, truck: 0 };
  return start.vehicles.map(({ kind, line }, i) => {
    const variants = VARIANTS[kind];
    const variant = (seed + used[kind]++) % variants.length;
    if (kind === 'cabrio') return { name: 'Gold cabrio', variant, colour: null, reversed: false };
    const colour = i - 1;
    return { name: `${COLOURS[colour % COLOURS.length][0]} ${variants[variant].name}`, variant, colour, reversed: (line + start.positions[i] + i) % 2 === 1 };
  });
}
