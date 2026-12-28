import { Color, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Texture, Vector2, Vector3, WebGLRenderTarget, type Group } from 'three';
import { barriers, dice, SHEET, SUN, TILE } from '../../../src/render/scenery.ts';
import { Easel } from '../easel.ts';
import { COLOUR, EFFECTS, RELIEF } from './surface.ts';
import { deal } from './wear.ts';

/** How many pixels the large picture has to a cell, which is enough for a barrier at the front of a large, sharp screen. */
const DETAIL = 320;
/** With any less than this, the fine grain begins to smear. */
const QUALITY = 0.8;
/** The darkest and the palest concrete, before anything happens to it. */
const SHADES = [new Color('#938d80'), new Color('#cbc7be')] as const;

/** Paints the concrete of every barrier. */
export function paint(): Record<string, string> {
  const blank = new Texture();
  const pieces = barriers({ steel: blank, sheeting: blank }).children as Group[];
  const [width, height] = TILE.map(side => side * DETAIL);
  const easel = new Easel(width * SHEET.columns, height * SHEET.rows);

  const relief = new WebGLRenderTarget(width, height, {
    type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false,
  });
  const area = { corner: [-TILE[0] / 2, -TILE[1] / 2], size: TILE } as const;
  const shared = { seed: { value: 0 }, amount: { value: EFFECTS.map(() => 0) } };
  const [tone, sun] = [{ value: new Color() }, { value: new Vector3() }];
  const shaping = easel.shader(RELIEF, area, shared);
  const colouring = easel.shader(COLOUR, { ...area, upright: true }, {
    ...shared, relief: { value: relief.texture }, texel: { value: new Vector2(1 / width, 1 / height) }, tone, sun,
  });

  deal(pieces.length).forEach(({ seed, shade, amounts }, i) => {
    shared.seed.value = seed;
    shared.amount.value = amounts;
    // Batches of concrete also differ a little in how warm they are.
    const [warmth, richness] = [seed * 7919 + 101, seed * 104729 + 11].map(start => {
      const random = dice(start);
      random();
      return random() - 0.5;
    });
    tone.value.lerpColors(...SHADES, shade).offsetHSL(warmth * 0.03, richness * 0.05, 0);
    sun.value.copy(SUN.from).sub(SUN.at).normalize().applyQuaternion(pieces[i].quaternion.clone().invert());
    easel.paint(shaping, relief);
    easel.paint(colouring, { left: i % SHEET.columns * width, top: Math.floor(i / SHEET.columns) * height, width, height });
  });
  return { 'concrete.webp': easel.picture(1, QUALITY), 'concrete-small.webp': easel.picture(0.5, QUALITY) };
}
