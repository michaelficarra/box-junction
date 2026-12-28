import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RepeatWrapping, WebGLRenderTarget } from 'three';
import { ROAD } from '../../../src/render/scenery.ts';
import { Easel } from '../easel.ts';
import { STONE_COLOUR, STONE_PICTURE, STONE_RELIEF, WEAR_COLOUR, WEAR_FINISH, WEAR_RELIEF } from './surface.ts';

/** How many pixels there are along each side of the large pictures. The stones are finer than anything else on the road, so they get more to a cell. */
const DETAIL = { stones: 1024, wear: 3072 };
const QUALITY = { stones: 0.8, wear: 0.8, finish: 0.8 };

/** Paints the 3 pictures that the road is made up of. */
export function paint(): Record<string, string> {
  const easel = new Easel(DETAIL.wear, DETAIL.wear);
  const repeating = { type: HalfFloatType, wrapS: RepeatWrapping, wrapT: RepeatWrapping, depthBuffer: false } as const;
  const exact = { ...repeating, minFilter: NearestFilter, magFilter: NearestFilter } as const;
  const area = ({ corner, side }: { corner: number; side: number }) => ({ corner: [corner, corner], size: [side, side] }) as const;
  const whole = (side: number) => ({ left: 0, top: 0, width: side, height: side });

  const ground = new WebGLRenderTarget(DETAIL.wear, DETAIL.wear, exact);
  const relief = { relief: { value: ground.texture }, texel: { value: 1 / DETAIL.wear } };
  easel.paint(easel.shader(WEAR_RELIEF, area(ROAD.wear), {}), ground);
  // The finish has no sharp edges that anyone would notice, so its pictures are smaller.
  const [wear, finish] = ([[WEAR_COLOUR, 1, QUALITY.wear], [WEAR_FINISH, 0.5, QUALITY.finish]] as const).map(([shader, size, quality]) => {
    easel.paint(easel.shader(shader, { ...area(ROAD.wear), upright: true }, relief), whole(DETAIL.wear));
    return [easel.picture(size, quality), easel.picture(size / 2, quality)];
  });

  // The smallest stones are finer than a pixel of the picture, so they are painted larger first.
  const side = DETAIL.stones * 2;
  const [heights, colours] = [
    new WebGLRenderTarget(side, side, exact),
    new WebGLRenderTarget(side, side, { ...repeating, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true }),
  ];
  easel.paint(easel.shader(STONE_RELIEF, area(ROAD.stones), {}), heights);
  easel.paint(easel.shader(STONE_COLOUR, area(ROAD.stones), { relief: { value: heights.texture }, texel: { value: 1 / side } }), colours);
  const picture = easel.shader(STONE_PICTURE, { ...area(ROAD.stones), upright: true }, { stones: { value: colours.texture } });
  // Shrinking the finished picture would make it darker, so the small one is painted separately.
  const stones = [1, 0.5].map(size => {
    easel.resize(DETAIL.stones * size, DETAIL.stones * size);
    easel.paint(picture, whole(DETAIL.stones * size));
    return easel.picture(1, QUALITY.stones);
  });

  return Object.fromEntries(Object.entries({ stones, wear, finish }).flatMap(([name, [large, small]]) => [[`asphalt-${name}.webp`, large], [`asphalt-${name}-small.webp`, small]]));
}
