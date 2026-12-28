import { GLSL3, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, WebGLRenderer, type WebGLRenderTarget } from 'three';

/** A pair of numbers: across, and then down. */
type Pair = readonly [number, number];

/**
 * Random numbers for a shader, which are the same every time. It has to have a number called `seed`. `salt` tells 1 use of them from another.
 * This is the pcg3d function by Mark Jarzynski and Marc Olano: https://github.com/markjarzynski/PCG3D
 */
export const RANDOM = `
vec3 rand(vec2 cell, float salt) {
  uvec3 v = uvec3(ivec3(int(cell.x), int(cell.y), int(salt * 16.0) + int(seed) * 977)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) / 4294967295.0;
}`;

/**
 * How much light a surface gets, by the way that it faces, for a shader that knows the direction of the `sun`. This was
 * measured from the game's own lights. The sun always shines from the same side, so its light on the relief can be painted in.
 */
export const LIGHT = `
float light(vec3 towards) { return max(0.9, 1.8 + 1.6 * towards.y) + 2.35 * max(0.0, dot(towards, sun)); }`;

/** Encodes a colour the way that pictures have it, for a shader that paints straight onto one. */
export const ENCODED = `
vec3 encoded(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }`;

/** Something to paint on, which gets its colours from shaders. */
export class Easel {
  readonly #renderer = new WebGLRenderer({ preserveDrawingBuffer: true });
  readonly #scene = new Scene();
  readonly #camera = new OrthographicCamera();
  readonly #quad = new Mesh(new PlaneGeometry(2, 2));

  constructor(width: number, height: number) {
    this.resize(width, height);
    this.#renderer.autoClear = false;
    this.#quad.frustumCulled = false;
    this.#scene.add(this.#quad);
  }

  /** Begins a new picture. */
  resize(width: number, height: number): void {
    this.#renderer.setSize(width, height);
  }

  /**
   * Creates a shader that covers an area, and that knows the `place` of each point in it. What goes straight onto the picture
   * has to be `upright`, because the rows of a picture go from the top down, and those of a texture from the bottom up.
   */
  shader(fragmentShader: string, { corner, size, upright = false }: { corner: Pair; size: Pair; upright?: boolean }, uniforms: RawShaderMaterial['uniforms']): RawShaderMaterial {
    const pair = (values: readonly number[]) => `vec2(${values.map(value => value.toFixed(5)).join(', ')})`;
    return new RawShaderMaterial({
      glslVersion: GLSL3, fragmentShader, uniforms, depthTest: false, depthWrite: false,
      vertexShader: `
        in vec3 position;
        out vec2 place;
        void main() {
          place = ${pair(corner)} + (position.xy * vec2(0.5, ${upright ? -0.5 : 0.5}) + 0.5) * ${pair(size)};
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
    });
  }

  /** Paints on a texture, or on an area of the picture, which is measured from its top left corner. */
  paint(shader: RawShaderMaterial, onto: WebGLRenderTarget | { left: number; top: number; width: number; height: number }): void {
    this.#quad.material = shader;
    if ('texture' in onto) this.#renderer.setRenderTarget(onto);
    else {
      this.#renderer.setRenderTarget(null);
      this.#renderer.setViewport(onto.left, this.#renderer.domElement.height - onto.top - onto.height, onto.width, onto.height);
    }
    this.#renderer.render(this.#scene, this.#camera);
  }

  /** Returns the picture as a WebP in base64, at a size beside its own. */
  picture(size: number, quality: number): string {
    const { domElement: full } = this.#renderer;
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: full.width * size, height: full.height * size });
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(full, 0, 0, canvas.width, canvas.height);
    const [type, picture] = canvas.toDataURL('image/webp', quality).split(',');
    // A browser that cannot write WebP writes a PNG instead.
    if (!type.includes('image/webp')) throw new Error('This browser cannot write WebP');
    return picture;
  }
}
