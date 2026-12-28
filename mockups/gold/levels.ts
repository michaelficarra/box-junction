/** What can be adjusted. Each level is from 0 to 100. */
export const DIALS = [
  {
    title: 'Colour',
    dials: [
      { id: 'hue', name: 'Hue', about: 'From rose gold, through yellow gold, to a greenish lemon gold.' },
      { id: 'richness', name: 'Richness', about: 'From pale, silvery gold to a deep, saturated one.' },
      { id: 'shade', name: 'Brightness', about: 'How much light the metal gives back.' },
      { id: 'edges', name: 'Edge depth', about: 'How much deeper and redder the gold gets where it curves away from you, as thick gold does.' },
    ],
  },
  {
    title: 'Surface',
    dials: [
      { id: 'polish', name: 'Polish', about: 'From satin to a mirror. This is how sharp the reflections are.' },
      { id: 'lacquer', name: 'Lacquer', about: 'A clear coat on top, with pale reflections of its own. Bare metal has none.' },
      { id: 'flakes', name: 'Flakes', about: 'Tiny flakes that catch the light differently, as in metallic paint.' },
      { id: 'ripple', name: 'Ripple', about: 'Slight waves in the panels, which bend the reflections like liquid metal.' },
    ],
  },
  {
    title: 'Reflections',
    dials: [
      { id: 'strength', name: 'Strength', about: 'How bright everything in the reflections is.' },
      { id: 'contrast', name: 'Contrast', about: 'How dark the surroundings are between the lights. Dark next to bright is most of what makes metal look like metal.' },
      { id: 'lights', name: 'Lights', about: 'How bright the lights are that slant overhead.' },
      { id: 'walls', name: 'Wall lights', about: 'Lights halfway up the walls. They run along the shoulders of the cabrio from overhead, and across the bonnet when the view is tilted.' },
      { id: 'width', name: 'Light width', about: 'From thin lines to broad panels of light.' },
      { id: 'crisp', name: 'Crisp edges', about: 'How sharp the edges of those lights are.' },
      { id: 'horizon', name: 'Horizon', about: 'A bright line with dark ground below it, all the way around, as on a chrome bumper.' },
      { id: 'around', name: 'Real scene', about: 'How much of the vehicles, the barriers, and the road around the cabrio shows in it.' },
    ],
  },
  {
    title: 'Highlights',
    dials: [
      { id: 'sun', name: 'Sun', about: 'How strongly the sun itself glares off the metal.' },
      { id: 'glints', name: 'Glints', about: 'Small stars where the sun catches an edge.' },
    ],
  },
] as const;
export type Dial = (typeof DIALS)[number]['dials'][number]['id'];
export type Levels = Record<Dial, number>;
export const ALL: readonly Dial[] = DIALS.flatMap(({ dials }) => dials.map(({ id }) => id));

/** As close as these levels come to the gold in the game today. */
const TODAY: Levels = {
  hue: 50, richness: 50, shade: 50, edges: 0, polish: 60, lacquer: 30, flakes: 0, ripple: 0,
  strength: 50, contrast: 0, lights: 50, walls: 0, width: 50, crisp: 40, horizon: 0, around: 0, sun: 50, glints: 0,
};
/** Golds to start from. */
export const STARTS: readonly { name: string; about: string; levels: Levels }[] = ([
  ['Polished gold', 'Today’s colour, with sharper reflections and much more contrast.', { edges: 45, polish: 82, lacquer: 15, strength: 54, contrast: 58, lights: 65, walls: 50, crisp: 75, horizon: 45, around: 60, sun: 60 }],
  ['Mirror gold', 'As shiny as it gets: everything around the cabrio shows in it.', { edges: 55, polish: 97, lacquer: 0, strength: 56, contrast: 80, lights: 75, width: 40, walls: 75, crisp: 95, horizon: 80, around: 100, sun: 70, glints: 25 }],
  ['Liquid gold', 'Smooth, wavy reflections, as if it were still molten.', { hue: 46, richness: 58, edges: 65, polish: 88, lacquer: 0, ripple: 45, contrast: 70, lights: 70, width: 60, walls: 65, crisp: 70, horizon: 50, around: 50, sun: 65, glints: 15 }],
  ['Champagne', 'Pale and cool, like white gold with a little warmth.', { hue: 52, richness: 27, shade: 66, edges: 40, polish: 85, lacquer: 10, contrast: 65, lights: 62, walls: 50, crisp: 75, horizon: 50, around: 60, sun: 60 }],
  ['Rose gold', 'Gold with copper in it.', { hue: 16, richness: 42, shade: 46, edges: 50, polish: 85, lacquer: 10, contrast: 62, lights: 65, walls: 50, crisp: 75, horizon: 50, around: 60, sun: 60 }],
  ['Old gold', 'Deep, dark, and warm, like an antique coin.', { hue: 40, richness: 56, shade: 32, edges: 80, polish: 70, lacquer: 20, contrast: 70, lights: 62, walls: 35, crisp: 55, horizon: 35, around: 50, sun: 60 }],
  ['Sparkling gold', 'Metallic paint with flakes, under a thick lacquer.', { edges: 45, polish: 66, lacquer: 90, flakes: 40, contrast: 50, lights: 58, walls: 40, crisp: 65, horizon: 30, around: 45, sun: 75, glints: 45 }],
  ['Close to today', 'The nearest that these levels come to the cabrio in the game.', {}],
] as [string, string, Partial<Levels>][]).map(([name, about, levels]) => ({ name, about, levels: { ...TODAY, ...levels } }));

/** Writes the settings out, to be pasted into a chat. */
export function describe(levels: Levels, start: string): string {
  const lines = DIALS.map(({ title, dials }) => `${title.toLowerCase()}: ${dials.map(({ id, name }) => `${name.toLowerCase()} ${levels[id]}`).join(', ')}`);
  return [`Box Junction cabrio gold in %, ${start}:`, ...lines].join('\n');
}
