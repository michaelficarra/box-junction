import {
  type BufferGeometry, CanvasTexture, Color, DataTexture, Float32BufferAttribute, GLSL3, type Group, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, type Material, Mesh,
  MeshStandardMaterial, NoColorSpace, OrthographicCamera, PlaneGeometry, RawShaderMaterial, Scene, SRGBColorSpace, Vector2, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { COLOUR, EFFECTS, RELIEF } from './surface.ts';
import { dice, type Recipe } from './wear.ts';

/** The size of the tile that 1 barrier unfolds into, in cells. */
const TILE = [2.5, 1.35] as const;
const [COLUMNS, ROWS] = [5, 4];
const [HALF, TOP] = [0.765, 0.484];

const VERTEX = `
in vec3 position;
out vec2 place;
void main() { place = position.xy * vec2(${TILE[0] / 2}, ${TILE[1] / 2}); gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** The darkest and the palest concrete, before anything happens to it. */
const SHADES = [new Color('#938d80'), new Color('#cbc7be')] as const;

/** Paints wear on the barriers of a board, or puts them back as they were. */
export class Painter {
  readonly #renderer: WebGLRenderer;
  readonly #bodies: { mesh: Mesh; geometry: BufferGeometry; material: Material | Material[]; unfolded: BufferGeometry }[];
  readonly #relief: WebGLRenderTarget;
  readonly #sheet: WebGLRenderTarget;
  readonly #passes: { relief: RawShaderMaterial; colour: RawShaderMaterial };
  readonly #concrete: MeshStandardMaterial;
  readonly #scene = new Scene();
  readonly #quad = new Mesh(new PlaneGeometry(2, 2));
  readonly #camera = new OrthographicCamera();

  /** `detail` is how many pixels there are to a cell. */
  constructor(renderer: WebGLRenderer, barriers: Group, detail: number) {
    this.#renderer = renderer;
    this.#bodies = barriers.children.map((piece, i) => {
      const mesh = piece.children[0] as Mesh;
      return { mesh, geometry: mesh.geometry, material: mesh.material, unfolded: unfold(mesh.geometry, i) };
    });
    const [across, down] = [TILE[0] * detail, TILE[1] * detail];
    const smooth = { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false } as const;
    this.#relief = new WebGLRenderTarget(across, down, { ...smooth, type: HalfFloatType });
    this.#sheet = new WebGLRenderTarget(across * COLUMNS, down * ROWS, { ...smooth, count: 2, anisotropy: 8 });
    const [colour, normal] = this.#sheet.textures;
    colour.colorSpace = SRGBColorSpace;
    normal.colorSpace = NoColorSpace;

    const shared = { seed: { value: 0 }, amount: { value: EFFECTS.map(() => 0) } };
    const pass = (fragmentShader: string, uniforms: RawShaderMaterial['uniforms']) => (
      new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false })
    );
    this.#passes = {
      relief: pass(RELIEF, shared),
      colour: pass(COLOUR, {
        ...shared, relief: { value: this.#relief.texture }, letters: { value: stencils() }, texel: { value: new Vector2(1 / across, 1 / down) },
        row: { value: 0 }, tone: { value: new Color() },
      }),
    };
    this.#quad.frustumCulled = false;
    this.#scene.add(this.#quad);

    this.#concrete = new MeshStandardMaterial({ map: colour, normalMap: normal });
    // The sheet has the roughness where a picture would have its opacity.
    this.#concrete.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = diffuseColor.a;');
    };
  }

  get count(): number { return this.#bodies.length; }

  /** Paints every barrier by its own recipe. Without any, they go back to how they are in the game. */
  paint(recipes: readonly Recipe[] | null): void {
    for (const { mesh, geometry, material, unfolded } of this.#bodies) {
      mesh.geometry = recipes ? unfolded : geometry;
      mesh.material = recipes ? this.#concrete : material;
    }
    if (!recipes) return;
    const { relief, colour } = this.#passes;
    const renderer = this.#renderer;
    const [across, down] = [this.#relief.width, this.#relief.height];
    const cleared = renderer.autoClear;
    renderer.autoClear = false;
    recipes.forEach(({ seed, shade, amounts }, i) => {
      // Batches of concrete also differ a little in how warm they are.
      const [warmth, richness] = [dice(seed * 7919 + 101), dice(seed * 104729 + 11)].map(random => { random(); return random() - 0.5; });
      relief.uniforms.seed.value = seed;
      relief.uniforms.amount.value = amounts;
      colour.uniforms.row.value = i;
      (colour.uniforms.tone.value as Color).lerpColors(...SHADES, shade).offsetHSL(warmth * 0.03, richness * 0.05, 0);

      this.#quad.material = relief;
      renderer.setRenderTarget(this.#relief);
      renderer.render(this.#scene, this.#camera);
      this.#quad.material = colour;
      this.#sheet.viewport.set(i % COLUMNS * across, Math.floor(i / COLUMNS) * down, across, down);
      // The smaller copies of the sheet are only needed once all of it is there.
      for (const texture of this.#sheet.textures) texture.generateMipmaps = i === 0 || i === this.#bodies.length - 1;
      renderer.setRenderTarget(this.#sheet);
      renderer.render(this.#scene, this.#camera);
    });
    renderer.setRenderTarget(null);
    renderer.autoClear = cleared;
  }

  /** Waits for the graphics chip, and returns a pixel of the sheet. This is for measuring how long painting takes. */
  settle(): Uint8Array {
    const pixel = new Uint8Array(4);
    this.#renderer.readRenderTargetPixels(this.#sheet, 5, 5, 1, 1, pixel);
    return pixel;
  }
}

/** Copies the shape of a barrier, with each point at its place on the unfolded tile. */
function unfold(body: BufferGeometry, index: number): BufferGeometry {
  const copy = body.clone();
  const [position, normal] = [copy.getAttribute('position'), copy.getAttribute('normal')];
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z, facing] = [position.getX(i), position.getY(i), position.getZ(i), normal.getZ(i)];
    const down = TOP - y;
    let [s, t] = [z, Math.sign(x) * (Math.abs(x) + down)];
    // An end folds out from the top. The walls of a slot face the same way, but are further in.
    if (Math.abs(facing) > 0.7 && Math.abs(z) > HALF - 0.05) [s, t] = [Math.sign(z) * (HALF + down), x];
    else if (Math.abs(facing) > 0.7) s = z + x * 0.2;
    uv[i * 2] = (index % COLUMNS + 0.5 + s / TILE[0]) / COLUMNS;
    uv[i * 2 + 1] = (Math.floor(index / COLUMNS) + 0.5 + t / TILE[1]) / ROWS;
  }
  copy.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return copy;
}

/** The number of each barrier, cut out as in a stencil: white where paint goes through, 1 row for each. */
function stencils(): CanvasTexture {
  const [width, height, rows] = [512, 128, 20];
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height: height * rows });
  const context = canvas.getContext('2d');
  if (!context) return new DataTexture() as unknown as CanvasTexture;
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, height * rows);
  context.font = '800 122px "Barlow Condensed", sans-serif';
  context.textBaseline = 'middle';
  const random = dice(77);
  for (let row = 0; row < rows; row++) {
    const middle = (row + 0.5) * height;
    const letters = [...`BJ ${100 + Math.floor(random() * 900)}`];
    const widths = letters.map(letter => context.measureText(letter).width + 9);
    let x = (width - widths.reduce((sum, each) => sum + each, 0)) / 2;
    letters.forEach((letter, i) => {
      context.fillStyle = '#fff';
      context.fillText(letter, x, middle + 8);
      // Bridges at the top and bottom hold the middle of a rounded letter in place.
      context.fillStyle = '#000';
      if (/[0689]/.test(letter)) for (const from of [-50, 20]) context.fillRect(x + (widths[i] - 9) / 2 - 3, middle + from, 6, 30);
      x += widths[i];
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
