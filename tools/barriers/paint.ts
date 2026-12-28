import {
  Color, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, Texture, Vector2,
  Vector3, WebGLRenderer, WebGLRenderTarget, type Group,
} from 'three';
import { barriers, dice, SHEET, SUN, TILE } from '../../src/render/scenery.ts';
import { COLOUR, EFFECTS, RELIEF } from './surface.ts';
import { deal } from './wear.ts';

/** The darkest and the palest concrete, before anything happens to it. */
const SHADES = [new Color('#938d80'), new Color('#cbc7be')] as const;

/**
 * Paints the concrete of every barrier, and returns a WebP picture of it in base64 for each of the sizes. This runs in a browser.
 * `detail` is how many pixels there are to a cell at a size of 1.
 */
export function paint({ detail, quality, sizes }: { detail: number; quality: number; sizes: readonly number[] }): string[] {
  const blank = new Texture();
  const pieces = barriers({ steel: blank, sheeting: blank }).children as Group[];
  const [across, down] = TILE.map(side => side * detail);
  const renderer = new WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.setSize(across * SHEET.columns, down * SHEET.rows);
  renderer.autoClear = false;

  const relief = new WebGLRenderTarget(across, down, {
    type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false,
  });
  const shared = { seed: { value: 0 }, amount: { value: EFFECTS.map(() => 0) } };
  /** Creates 1 of the 2 passes. The rows of a picture go from the top down, so the second pass is upside down. */
  const pass = (fragmentShader: string, up: number, uniforms: RawShaderMaterial['uniforms']) => new RawShaderMaterial({
    glslVersion: GLSL3, fragmentShader, uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      in vec3 position;
      out vec2 place;
      void main() { place = position.xy * vec2(${TILE[0] / 2}, ${up * TILE[1] / 2}); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  });
  const passes = {
    relief: pass(RELIEF, 1, shared),
    colour: pass(COLOUR, -1, {
      ...shared, relief: { value: relief.texture }, texel: { value: new Vector2(1 / across, 1 / down) }, tone: { value: new Color() }, sun: { value: new Vector3() },
    }),
  };
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const [scene, camera] = [new Scene().add(quad), new OrthographicCamera()];

  deal(pieces.length).forEach(({ seed, shade, amounts }, i) => {
    const { tone, sun } = passes.colour.uniforms as { tone: { value: Color }; sun: { value: Vector3 } };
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

    quad.material = passes.relief;
    renderer.setRenderTarget(relief);
    renderer.render(scene, camera);
    quad.material = passes.colour;
    renderer.setRenderTarget(null);
    renderer.setViewport(i % SHEET.columns * across, (SHEET.rows - 1 - Math.floor(i / SHEET.columns)) * down, across, down);
    renderer.render(scene, camera);
  });

  return sizes.map(size => {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: renderer.domElement.width * size, height: renderer.domElement.height * size });
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
    const [type, picture] = canvas.toDataURL('image/webp', quality).split(',');
    // A browser that cannot write WebP writes a PNG instead.
    if (!type.includes('image/webp')) throw new Error('This browser cannot write WebP');
    return picture;
  });
}
