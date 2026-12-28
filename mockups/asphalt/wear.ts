import type { Effect } from './surface.ts';

/** What the stones of the road are like, before any wear. Everything is from 0 to 1, except where it says otherwise. */
export interface Stones {
  /** How many of the larger stones there are along a cell. */
  fineness: number;
  /** How much of the road is larger stones. */
  density: number;
  /** How rounded they are. */
  round_: number;
  /** How many are missing. */
  voids: number;
  /** How much relief they have. 1 is about as much as they would really have. */
  depth: number;
  /** How many have lost their bitumen. */
  bare: number;
  /** How pale those are. */
  pale: number;
  /** How coarse the sand between them is. */
  sand: number;
  /** How clear the marks of a brush are. */
  brushed: number;
}

/** The surfaces to choose from. `tone` is how pale each is beside the first. */
export const BASES: readonly { id: string; name: string; about: string; tone: number; stones: Stones }[] = [
  {
    id: 'fine', name: 'Fine asphalt', about: 'Small stones in bitumen, some of them worn bare. This is what most car parks have.', tone: 1,
    stones: { fineness: 125, density: 0.5, round_: 0.5, voids: 0.02, depth: 0.8, bare: 0.4, pale: 0.55, sand: 0.7, brushed: 0 },
  },
  {
    id: 'fresh', name: 'New blacktop', about: 'Laid last week: dark, even, and with bitumen over every stone.', tone: 0.62,
    stones: { fineness: 140, density: 0.55, round_: 0.6, voids: 0.02, depth: 0.75, bare: 0.03, pale: 0.35, sand: 0.8, brushed: 0 },
  },
  {
    id: 'aged', name: 'Aged asphalt', about: 'Years of sun and traffic have bared most of the stones.', tone: 1.3,
    stones: { fineness: 115, density: 0.62, round_: 0.5, voids: 0.05, depth: 1, bare: 0.85, pale: 0.7, sand: 0.6, brushed: 0 },
  },
  {
    id: 'stony', name: 'Stone mastic', about: 'Larger stones, packed tightly, as on a motorway.', tone: 1,
    stones: { fineness: 88, density: 0.88, round_: 0.6, voids: 0.06, depth: 1.1, bare: 0.5, pale: 0.6, sand: 0.3, brushed: 0 },
  },
  {
    id: 'open', name: 'Porous', about: 'Full of gaps that let the rain through.', tone: 0.85,
    stones: { fineness: 95, density: 0.8, round_: 0.75, voids: 0.24, depth: 1.5, bare: 0.3, pale: 0.5, sand: 0.2, brushed: 0 },
  },
  {
    id: 'chips', name: 'Chippings', about: 'Bare, pale stones of many colours, rolled into bitumen.', tone: 1.55,
    stones: { fineness: 82, density: 0.95, round_: 0.3, voids: 0.03, depth: 1.3, bare: 1, pale: 0.9, sand: 0.3, brushed: 0 },
  },
  {
    id: 'slurry', name: 'Slurry seal', about: 'A thin, sandy coat, with the marks of the brush that spread it.', tone: 0.75,
    stones: { fineness: 200, density: 0.4, round_: 0.5, voids: 0, depth: 0.55, bare: 0.12, pale: 0.4, sand: 1, brushed: 0.5 },
  },
  {
    id: 'smooth', name: 'Worn smooth', about: 'Stones that tyres have ground flat and polished.', tone: 1.1,
    stones: { fineness: 105, density: 0.72, round_: 0.15, voids: 0.01, depth: 0.25, bare: 0.9, pale: 0.6, sand: 0.6, brushed: 0 },
  },
];

/** Something with a slider: the look of the stones, a type of wear, how worn the yellow paint is, or how much of it all reaches the board. */
export type Dial = 'shade' | 'warmth' | 'size' | 'contrast' | Effect | 'fade' | 'board';
/** How much there is of everything, from 0 to 100. */
export type Levels = Readonly<Record<Dial, number>>;

/** Every slider in the order of the panel, in groups that belong together. */
export const DIALS: readonly { title: string; dials: readonly { id: Dial; name: string; about: string }[] }[] = [
  {
    title: 'Stones',
    dials: [
      { id: 'shade', name: 'Shade', about: 'How pale the road is. 50% is about as pale as it is in the game today.' },
      { id: 'warmth', name: 'Warmth', about: 'From a cold blue-grey to a warm brown-grey.' },
      { id: 'size', name: 'Stone size', about: 'Even at 100%, the stones are smaller than the specks in the game today.' },
      { id: 'contrast', name: 'Contrast', about: 'How much the stones stand out from each other.' },
    ],
  },
  {
    title: 'Surface',
    dials: [
      { id: 'blotches', name: 'Blotches', about: 'Cloudy light and dark areas.' },
      { id: 'strips', name: 'Paving strips', about: 'The strips that the paving machine left, with a seam between them.' },
      { id: 'ravel', name: 'Lost stones', about: 'Areas where stones have come out, and loose ones that have rolled away.' },
    ],
  },
  {
    title: 'Traffic',
    dials: [
      { id: 'tracks', name: 'Wheel tracks', about: 'Darker, polished tracks along the way out, and past the board on 2 sides.' },
      { id: 'skids', name: 'Tyre marks', about: 'Pairs of black skid marks, some straight and some curved.' },
      { id: 'oil', name: 'Oil stains', about: 'Where engines have dripped, with single drops around each stain.' },
      { id: 'scratches', name: 'Scratches', about: 'Pale lines from things that were dragged along the road.' },
      { id: 'gum', name: 'Chewing gum', about: 'Flat spots, from fresh and pale to old and black.' },
    ],
  },
  {
    title: 'Damage',
    dials: [
      { id: 'cracks', name: 'Long cracks', about: 'Cracks that wander a long way, and gather dirt.' },
      { id: 'net', name: 'Fine cracks', about: 'Areas with a net of cracks, like the skin of a crocodile.' },
      { id: 'sealed', name: 'Sealed cracks', about: 'Shiny black lines of tar, poured over older cracks.' },
      { id: 'patches', name: 'Repairs', about: 'Patches and trenches with newer asphalt, some with tar around the edge.' },
      { id: 'holes', name: 'Potholes', about: 'Shallow holes, down to the broken stone underneath.' },
    ],
  },
  {
    title: 'Weather',
    dials: [
      { id: 'damp', name: 'Damp', about: 'Dark patches that have not dried yet.' },
      { id: 'puddles', name: 'Puddles', about: 'Standing water in the low places, which reflects the sky.' },
      { id: 'tide', name: 'Dried puddles', about: 'The pale rings that puddles leave behind.' },
      { id: 'sand', name: 'Sand', about: 'Sand between the stones, which drifts against the barriers.' },
      { id: 'leaves', name: 'Fallen leaves', about: 'Leaves, mostly along the barriers.' },
      { id: 'moss', name: 'Moss', about: 'Moss along the barriers and in the cracks.' },
    ],
  },
  {
    title: 'Paint',
    dials: [
      { id: 'ghosts', name: 'Old markings', about: 'White lines from an earlier layout, mostly worn away.' },
      { id: 'fade', name: 'Paint wear', about: 'How much of the road shows through the yellow lines, EXIT, and the crosses.' },
    ],
  },
  {
    title: 'Placement',
    dials: [
      { id: 'board', name: 'On the board', about: 'How much of all the wear there is inside the barriers. Less of it keeps the vehicles easier to see.' },
    ],
  },
];
export const ALL = DIALS.flatMap(({ dials }) => dials.map(({ id }) => id));
/** These are not wear, so they stay as they are when 1 type of wear is shown alone. */
export const STEADY: readonly Dial[] = ['shade', 'warmth', 'size', 'contrast', 'board'];

const PLAIN: Levels = { ...Object.fromEntries(ALL.map(id => [id, 0])) as Record<Dial, number>, shade: 45, warmth: 45, size: 40, contrast: 50, board: 70 };

export interface Settings {
  base: string;
  levels: Levels;
  /** Which of any number of ways to place the marks is used, counting from 1. */
  shuffle: number;
}

/** Settings to begin from. The first is what the page opens with. */
export const STARTS: readonly { name: string; base: string; levels: Levels }[] = ([
  ['Town car park', 'fine', { blotches: 45, strips: 30, ravel: 20, tracks: 35, skids: 25, oil: 40, scratches: 20, gum: 25, cracks: 35, patches: 25, tide: 15, sand: 15, moss: 15, fade: 30 }],
  ['No wear', 'fine', {}],
  ['Fresh blacktop', 'fresh', { blotches: 20, strips: 45, tracks: 15, skids: 10, sand: 5 }],
  ['Sun-bleached', 'aged', { shade: 60, warmth: 60, blotches: 55, strips: 40, ravel: 45, tracks: 40, oil: 25, cracks: 40, net: 20, sand: 35, fade: 60 }],
  ['After the rain', 'stony', { shade: 40, warmth: 35, blotches: 35, tracks: 30, oil: 20, cracks: 25, damp: 60, puddles: 45, leaves: 10, moss: 15, fade: 25 }],
  ['Patched up', 'fine', { blotches: 40, strips: 40, tracks: 25, oil: 25, cracks: 35, sealed: 55, patches: 90, scratches: 20, sand: 15, fade: 35 }],
  ['Cracked', 'aged', { blotches: 45, ravel: 35, tracks: 25, oil: 20, cracks: 85, net: 65, sealed: 25, sand: 30, moss: 30, fade: 45 }],
  ['Workshop yard', 'smooth', { shade: 40, blotches: 50, tracks: 60, skids: 50, oil: 95, scratches: 75, gum: 20, cracks: 25, patches: 30, sand: 15, fade: 50 }],
  ['Race night', 'smooth', { shade: 40, warmth: 40, blotches: 30, strips: 35, tracks: 60, skids: 100, oil: 25, scratches: 40, fade: 35 }],
  ['Seaside', 'chips', { shade: 45, warmth: 65, blotches: 35, tracks: 30, oil: 15, cracks: 20, tide: 50, sand: 85, fade: 45 }],
  ['Autumn', 'fine', { warmth: 55, blotches: 45, tracks: 25, oil: 20, cracks: 35, damp: 45, sand: 10, leaves: 75, moss: 35, fade: 30 }],
  ['Neglected', 'aged', { warmth: 55, blotches: 60, ravel: 75, tracks: 25, oil: 40, scratches: 35, gum: 30, cracks: 65, net: 75, holes: 65, patches: 45, sand: 45, leaves: 15, moss: 75, ghosts: 60, fade: 70 }],
] satisfies [string, string, Partial<Levels>][]).map(([name, base, levels]) => ({ name, base, levels: { ...PLAIN, ...levels } }));

/** Writes the settings out for someone to paste into a message, with enough to get exactly the same road back. */
export function describe({ base, levels, shuffle }: Settings): string {
  const groups = DIALS.map(({ dials }) => dials.map(({ id, name }) => `${name.toLowerCase()} ${levels[id]}`).join(', '));
  return [`Box Junction asphalt in %, ${BASES.find(({ id }) => id === base)!.name.toLowerCase()}, shuffle ${shuffle}:`, ...groups].join('\n');
}
