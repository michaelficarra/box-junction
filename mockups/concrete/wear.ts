import { EFFECTS, type Effect } from './surface.ts';

/** Something that sets 1 barrier apart from another: how pale its concrete is, or an effect that is painted on it. */
export type Wear = 'shade' | Effect;
/** The least and the most of a type of wear that a barrier can have, from 0 to 100. */
export type Range = readonly [number, number];
export type Ranges = Readonly<Record<Wear, Range>>;

/** Every type of wear in the order of the panel, in groups that belong together. */
export const TYPES: readonly (readonly { id: Wear; name: string; about: string }[])[] = [
  [
    { id: 'shade', name: 'Shade', about: 'How pale the concrete is, before anything happens to it.' },
    { id: 'mottling', name: 'Blotches', about: 'Cloudy light and dark areas, from how the concrete was mixed.' },
    { id: 'pits', name: 'Air bubbles', about: 'Pinholes, from air that was trapped in the mould.' },
  ],
  [
    { id: 'streaks', name: 'Rain streaks', about: 'Dark runs where rain comes over the top, and grime on the top itself.' },
    { id: 'dirt', name: 'Road dirt', about: 'Splashes along the foot, and dirt in every hollow.' },
    { id: 'rust', name: 'Rust', about: 'Runs from the steel loops, and stains where a bar is near the surface.' },
    { id: 'lime', name: 'Lime', about: 'White runs from water that seeps out. There are more of them where there are cracks.' },
  ],
  [
    { id: 'scuffs', name: 'Tyre marks', about: 'Black rubber on the slope, where wheels have climbed it.' },
    { id: 'scrapes', name: 'Scrapes', about: 'Thin scratches, some with paint from the car that made them.' },
    { id: 'chips', name: 'Chips', about: 'Broken corners and edges, with the gravel showing inside.' },
    { id: 'patches', name: 'Repairs', about: 'Patches of newer cement.' },
  ],
  [
    { id: 'cracks', name: 'Long cracks', about: 'Up to 3 cracks that go down from the top.' },
    { id: 'crazing', name: 'Fine cracks', about: 'A net of thin cracks with brown edges.' },
    { id: 'erosion', name: 'Bare gravel', about: 'Sand and stones that show where the smooth skin has worn off.' },
  ],
  [
    { id: 'moss', name: 'Moss', about: 'Moss along the top, the foot, and the cracks, and a green film where it stays damp.' },
    { id: 'lichen', name: 'Lichen', about: 'Round patches, most of them pale and a few orange.' },
    { id: 'paint', name: 'Old paint', about: 'White paint, which flakes off the edges first.' },
    { id: 'number', name: 'Number', about: 'A stencilled number on each side, which wears away.' },
  ],
];

/** Bare concrete, without even its own bubbles. */
export const NONE = Object.fromEntries(TYPES.flat().map(({ id }) => [id, [0, 0]])) as unknown as Ranges;

/** Ranges around 1 amount for each type of wear, which are wider the more `varied` the barriers are, from 0 to 1. */
function around(varied: number, { shade = 50, mottling = 55, pits = 80, ...others }: Partial<Record<Wear, number>>): Ranges {
  const range = (amount: number, spread: number): Range => {
    const [low, high] = [-1, 1].map(way => Math.min(100, Math.max(0, Math.round(amount * (1 + way * spread) / 5) * 5)));
    return [low, high];
  };
  const worn = Object.entries(others).map(([id, amount]) => [id, range(amount, varied)]);
  return { ...NONE, shade: range(shade, 0.5), mottling: range(mottling, 0.1), pits: range(pits, 0.1), ...Object.fromEntries(worn) };
}

/** How the amounts fall between the 2 ends of a range: evenly, or with most of them near the lower end and a few near the upper end. */
export type Spread = 'even' | 'low';
export interface Settings {
  ranges: Ranges;
  spread: Spread;
  /** Which of any number of ways to deal the amounts out is used, counting from 1. */
  shuffle: number;
}

/** Settings to begin from. The first is what the page opens with. */
export const STARTS: readonly { name: string; spread: Spread; ranges: Ranges }[] = [
  {
    name: 'Mixed yard', spread: 'low',
    ranges: {
      shade: [0, 100], mottling: [35, 70], pits: [50, 90], streaks: [0, 100], dirt: [15, 80], rust: [0, 100], lime: [0, 70], scuffs: [0, 95], scrapes: [0, 90],
      chips: [10, 100], patches: [0, 70], cracks: [0, 65], crazing: [0, 85], erosion: [0, 80], moss: [0, 85], lichen: [0, 70], paint: [0, 70], number: [0, 70],
    },
  },
  { name: 'No wear', spread: 'even', ranges: { ...NONE, shade: [50, 50] } },
  { name: 'Fresh cast', spread: 'even', ranges: around(0.3, { shade: 80, mottling: 35, pits: 75, streaks: 10, dirt: 15, chips: 10 }) },
  { name: 'Weathered', spread: 'even', ranges: around(0.5, { streaks: 45, dirt: 55, rust: 40, scuffs: 25, scrapes: 30, chips: 40, cracks: 20, erosion: 30 }) },
  { name: 'Rain-streaked', spread: 'even', ranges: around(0.4, { shade: 65, streaks: 100, dirt: 50, chips: 25, erosion: 25, lime: 35 }) },
  { name: 'Rusting steel', spread: 'even', ranges: around(0.35, { streaks: 40, dirt: 40, rust: 100, chips: 35, cracks: 35, erosion: 20 }) },
  { name: 'Tyre-marked', spread: 'even', ranges: around(0.4, { streaks: 25, dirt: 60, scuffs: 90, scrapes: 85, chips: 45, erosion: 20 }) },
  { name: 'Knocked about', spread: 'even', ranges: around(0.4, { streaks: 30, dirt: 45, rust: 30, scrapes: 50, chips: 100, cracks: 45, erosion: 25, patches: 60 }) },
  { name: 'Cracked and limed', spread: 'even', ranges: around(0.4, { shade: 60, pits: 60, streaks: 30, dirt: 40, crazing: 100, cracks: 60, lime: 80, chips: 30 }) },
  { name: 'Worn to the gravel', spread: 'even', ranges: around(0.35, { pits: 60, streaks: 30, dirt: 40, chips: 50, erosion: 80 }) },
  { name: 'Mossy', spread: 'even', ranges: around(0.5, { shade: 40, streaks: 55, dirt: 40, chips: 35, cracks: 35, erosion: 40, moss: 85, lichen: 70 }) },
  { name: 'Flaking paint', spread: 'even', ranges: around(0.45, { shade: 35, streaks: 40, dirt: 50, rust: 40, scuffs: 35, scrapes: 45, chips: 50, paint: 80, number: 80 }) },
];

/** What the painter needs to know about 1 barrier. */
export interface Recipe {
  /** Tells the places of its marks apart from those of any other barrier. */
  seed: number;
  /** From 0, the darkest, to 1, the palest. */
  shade: number;
  /** How much of each effect it has, from 0 to 1, in the order of the shaders. */
  amounts: number[];
}

/** Gives the same numbers in the same order for the same seed. */
export function dice(seed: number): () => number {
  return () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
}

/** These are what the concrete is like, and not what has happened to it, so no end of their ranges is the more common one. */
const INNATE: readonly Wear[] = ['shade', 'mottling', 'pits'];

/**
 * Decides how much of everything each barrier has. The amounts of 1 type are spread over all of its range, so that 1 barrier
 * has the least and 1 has the most, and are then dealt out at random. The same settings always give the same result.
 */
export function deal({ ranges, spread, shuffle }: Settings, barriers: number): Recipe[] {
  const order = ['shade', ...EFFECTS] as const;
  const dealt = order.map((id, type) => {
    const random = dice(shuffle * 7919 + type * 104729 + 1);
    for (let i = 0; i < 5; i++) random();
    const cards = Array.from({ length: barriers }, (_, i) => i / (barriers - 1));
    for (let i = barriers - 1; i > 0; i--) {
      const other = Math.floor(random() * (i + 1));
      [cards[i], cards[other]] = [cards[other], cards[i]];
    }
    const [low, high] = ranges[id];
    const bend = spread === 'low' && !INNATE.includes(id) ? 2 : 1;
    return cards.map(card => (low + (high - low) * card ** bend) / 100);
  });
  return Array.from({ length: barriers }, (_, i) => {
    const [shade, ...amounts] = dealt.map(cards => cards[i]);
    return { seed: shuffle * barriers + i + 1, shade, amounts };
  });
}

/** Writes the settings out for someone to paste into a message, with enough to get exactly the same barriers back. */
export function describe({ ranges, spread, shuffle }: Settings): string {
  const groups = TYPES.map(group => group.map(({ id, name }) => `${name.toLowerCase()} ${ranges[id].join(' to ')}`).join(', '));
  return [`Box Junction barrier wear in %, ${spread === 'low' ? 'mostly low' : 'evenly spread'}, shuffle ${shuffle}:`, ...groups].join('\n');
}
