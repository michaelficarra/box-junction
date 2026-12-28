import { dice } from '../../../src/render/scenery.ts';
import { EFFECTS, type Effect } from './surface.ts';

/**
 * The least and the most of each type of wear that a barrier can have, from 0 to 1. The number in front tells the shuffles of
 * the types apart. It belongs to its type for good, so that a change to 1 type leaves the others as they are.
 */
const WEAR: Readonly<Record<'shade' | Effect, readonly [shuffle: number, least: number, most: number]>> = {
  /** How pale the concrete is, before anything happens to it. */
  shade: [0, 0, 1],
  /** Cloudy light and dark areas. */
  mottling: [1, 0, 1],
  /** Holes that air bubbles left behind. */
  pits: [2, 0, 0.5],
  /** Dark runs from rain, and grime on the top. */
  streaks: [3, 0, 1],
  /** Splashes from the road, and dirt in every hollow. */
  dirt: [4, 0.2, 0.9],
  rust: [5, 0.4, 0.55],
  /** Rubber from tyres. */
  scuffs: [6, 0, 0.4],
  scrapes: [7, 0, 0.75],
  /** Broken corners and edges. */
  chips: [8, 0.05, 0.35],
  /** A net of fine cracks. */
  crazing: [9, 0, 0.3],
  /** Long cracks that go down from the top. */
  cracks: [10, 0, 0.2],
  /** White runs, from water that seeps out. */
  lime: [11, 0, 0.8],
  /** Old white paint. */
  paint: [15, 0, 0.2],
  /** Repairs with newer cement. */
  patches: [16, 0, 0.4],
};

/** What a barrier looks like. */
export interface Recipe {
  /** Tells the places of its marks apart from those of any other barrier. */
  seed: number;
  /** From 0, the darkest, to 1, the palest. */
  shade: number;
  /** How much of each effect it has, in the order of the shaders. */
  amounts: number[];
}

/**
 * Decides how much of everything each barrier has. The amounts of 1 type are spread evenly over its range, so that 1 barrier
 * has the least and 1 has the most, and are then dealt out at random.
 */
export function deal(barriers: number): Recipe[] {
  const dealt = (['shade', ...EFFECTS] as const).map(type => {
    const [shuffle, least, most] = WEAR[type];
    const random = dice(7920 + shuffle * 104729);
    // The first few numbers of similar seeds are similar too.
    for (let i = 0; i < 5; i++) random();
    const cards = Array.from({ length: barriers }, (_, i) => least + (most - least) * i / (barriers - 1));
    for (let i = barriers - 1; i > 0; i--) {
      const other = Math.floor(random() * (i + 1));
      [cards[i], cards[other]] = [cards[other], cards[i]];
    }
    return cards;
  });
  return Array.from({ length: barriers }, (_, i) => {
    const [shade, ...amounts] = dealt.map(cards => cards[i]);
    return { seed: barriers + i + 1, shade, amounts };
  });
}
