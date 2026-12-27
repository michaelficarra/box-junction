import { EFFECTS, type Effect } from './surface.ts';

/** A way for the barriers to look. */
export interface Finish {
  id: string;
  name: string;
  about: string;
  /** The colour of the concrete, before anything happens to it. */
  tone: string;
  /** How much of each effect a barrier has. Anything left out is not there at all. */
  effects: Partial<Record<Effect, number>>;
  /** How much the barriers differ, from 0, where all are alike, to 1, where each has had a life of its own. */
  varied: number;
}

export const FINISHES: readonly Finish[] = [
  {
    id: 'fresh', name: 'Fresh cast', tone: '#c2beb4', varied: 0.3,
    about: 'New from the mould: fine grain, pinholes from air bubbles, the lines of the trowel along the top, and hardly any dirt.',
    effects: { mottling: 0.34, pits: 0.75, streaks: 0.08, dirt: 0.16, chips: 0.12 },
  },
  {
    id: 'weathered', name: 'Weathered', tone: '#b2ada1', varied: 0.5,
    about: 'A few years outdoors, with a little of everything: soft stains from rain, a dirty foot, worn edges, and faint rust under the loops.',
    effects: { mottling: 0.55, pits: 0.8, streaks: 0.45, dirt: 0.55, rust: 0.4, scuffs: 0.25, scrapes: 0.3, chips: 0.42, cracks: 0.2, erosion: 0.3 },
  },
  {
    id: 'rain', name: 'Rain-streaked', tone: '#bab6aa', varied: 0.4,
    about: 'Dark runs where rain comes over the top, with washed, paler concrete between them, and dirt that collects on the top.',
    effects: { mottling: 0.6, pits: 0.8, streaks: 1, dirt: 0.5, chips: 0.25, erosion: 0.25, lime: 0.35 },
  },
  {
    id: 'rust', name: 'Rusting steel', tone: '#b5afa2', varied: 0.35,
    about: 'Rust runs down from the lifting loop and from the loops at the ends, and bleeds through where a bar is near the surface.',
    effects: { mottling: 0.55, pits: 0.75, streaks: 0.4, dirt: 0.4, rust: 1, chips: 0.35, cracks: 0.35, erosion: 0.2 },
  },
  {
    id: 'traffic', name: 'Tyre-marked', tone: '#b3afa4', varied: 0.4,
    about: 'Black rubber on the slope where wheels have climbed it, fresh scrapes, and traces of paint from cars.',
    effects: { mottling: 0.5, pits: 0.75, streaks: 0.25, dirt: 0.6, scuffs: 0.9, scrapes: 0.85, chips: 0.45, erosion: 0.2 },
  },
  {
    id: 'chipped', name: 'Knocked about', tone: '#b4afa4', varied: 0.4,
    about: 'Broken corners and edges with the gravel showing inside, and patches of newer cement where someone has repaired it.',
    effects: { mottling: 0.55, pits: 0.8, streaks: 0.3, dirt: 0.45, rust: 0.3, scrapes: 0.5, chips: 1, cracks: 0.45, erosion: 0.25, patches: 0.6 },
  },
  {
    id: 'cracked', name: 'Cracked and limed', tone: '#b8b2a5', varied: 0.4,
    about: 'A net of cracks with brown edges, as on old motorway barriers, and white lime where water has seeped out of them.',
    effects: { mottling: 0.55, pits: 0.6, streaks: 0.3, dirt: 0.4, crazing: 1, cracks: 0.6, lime: 0.8, chips: 0.3 },
  },
  {
    id: 'gravel', name: 'Worn to the gravel', tone: '#b4aea0', varied: 0.35,
    about: 'Years of rain and grit have washed off the smooth skin, so that sand and small stones show through.',
    effects: { mottling: 0.5, pits: 0.6, streaks: 0.3, dirt: 0.4, chips: 0.5, erosion: 0.82 },
  },
  {
    id: 'moss', name: 'Mossy', tone: '#aca899', varied: 0.5,
    about: 'Moss along the top, the foot, and the cracks, a green film where it stays damp, and round patches of lichen.',
    effects: { mottling: 0.6, pits: 0.8, streaks: 0.55, dirt: 0.4, chips: 0.35, cracks: 0.35, erosion: 0.4, moss: 0.85, lichen: 0.7 },
  },
  {
    id: 'paint', name: 'Flaking paint', tone: '#aaa59a', varied: 0.45,
    about: 'Old white paint that has come off the edges first, with a stencilled number on each side.',
    effects: { mottling: 0.55, pits: 0.8, streaks: 0.4, dirt: 0.5, rust: 0.4, scuffs: 0.35, scrapes: 0.45, chips: 0.5, paint: 0.8 },
  },
  {
    id: 'mixed', name: 'Mixed yard', tone: '', varied: 0.5, effects: {},
    about: 'Every barrier has 1 of the other finishes, as if they came from different sites: 1 is nearly new, and the next is rusty, mossy, or scuffed.',
  },
];

/** These belong to the concrete itself, so every barrier has them, and the strength of the wear leaves them alone. */
const INNATE: readonly Effect[] = ['mottling', 'pits'];

/** Decides how much of each effect 1 barrier has. `random` always gives the same numbers for the same barrier. */
export function recipe({ effects, varied }: Finish, strength: number, random: () => number): number[] {
  return EFFECTS.map(effect => {
    const [amount, luck] = [effects[effect] ?? 0, random()];
    return INNATE.includes(effect) ? amount : Math.min(1.2, amount * (1 + varied * (luck * 2 - 1)) * strength);
  });
}

/** The order in which the barriers of a mixed yard take the other finishes, so that no 2 in a row look alike. */
const ORDER = ['rust', 'fresh', 'moss', 'traffic', 'paint', 'chipped', 'rain', 'cracked', 'weathered', 'gravel'];

/** Finds the finish of 1 barrier, which only depends on the barrier if they are mixed. */
export function finishOf(finish: Finish, barrier: number): Finish {
  if (finish.id !== 'mixed') return finish;
  return FINISHES.find(({ id }) => id === ORDER[barrier % ORDER.length])!;
}
