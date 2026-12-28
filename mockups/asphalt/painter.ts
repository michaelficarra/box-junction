import {
  Color, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, type Material, Mesh, MeshStandardMaterial, NearestFilter, OrthographicCamera, PlaneGeometry,
  RawShaderMaterial, RepeatWrapping, Scene, SRGBColorSpace, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { CORNER, EFFECTS, SHEET, STONE_COLOUR, STONE_RELIEF, STONES, WEAR_COLOUR, WEAR_RELIEF } from './surface.ts';
import { BASES, type Settings } from './wear.ts';

/** How pale the road is at 50%, which is what it is in the game. */
const SHADE = 0.068;
/** The coldest, the middle, and the warmest colour. */
const [COLD, NEUTRAL, WARM] = [new Color(0.84, 1, 1.24), new Color(0.98, 1, 1.03), new Color(1.13, 1, 0.81)];

/** What the road and the paint on it have in common: finding the stones and the wear at a point. */
const SHARED = `
varying vec2 vRoad;
uniform sampler2D stones, stain, cover;
uniform float fade;
`;
const FIND = `
  vec4 grit = texture2D(stones, vRoad / ${STONES.toFixed(1)});
  vec2 sheet = (vRoad - ${CORNER.toFixed(1)}) / ${SHEET.toFixed(1)};
  vec4 marked = texture2D(stain, sheet), over = texture2D(cover, sheet);
  // The smallest copy of the stones is their average.
  vec4 mean = textureLod(stones, vec2(0.5), 20.0);
  // Whatever lies on the road is in the gaps between the stones first. On average, this leaves as much of it as there was.
  float laid = clamp(over.a + (mean.a - grit.a) * 2.8 * over.a * (1.0 - over.a), 0.0, 1.0);
  vec3 lying = over.rgb * (0.82 + 0.36 * grit.a / max(mean.a, 0.01) * 0.5);
  float water = smoothstep(0.5, 0.95, marked.a);
`;

/** Paints the road of a board, or puts it back as it was. */
export class Painter {
  readonly #renderer: WebGLRenderer;
  readonly #surfaces: readonly { mesh: Mesh; today: Material | Material[]; painted: Material }[];
  readonly #targets: { pebbles: WebGLRenderTarget; stones: WebGLRenderTarget; relief: WebGLRenderTarget; sheet: WebGLRenderTarget };
  readonly #passes: { pebbles: RawShaderMaterial; stones: RawShaderMaterial; relief: RawShaderMaterial; sheet: RawShaderMaterial };
  readonly #road: Record<string, { value: unknown }>;
  readonly #scene = new Scene();
  readonly #quad = new Mesh(new PlaneGeometry(2, 2));
  readonly #camera = new OrthographicCamera();
  /** The settings that the stones were last painted with. They take a while, and seldom change. */
  #painted = '';

  /** The details are the sides of the tile of stones and of the sheet of wear, in pixels. */
  constructor(renderer: WebGLRenderer, [road, markings]: readonly Mesh[], { stones, sheet }: { stones: number; sheet: number }) {
    this.#renderer = renderer;
    const wrap = { wrapS: RepeatWrapping, wrapT: RepeatWrapping, depthBuffer: false } as const;
    const smooth = { ...wrap, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: 8 } as const;
    const exact = { ...wrap, minFilter: NearestFilter, magFilter: NearestFilter, type: HalfFloatType } as const;
    this.#targets = {
      pebbles: new WebGLRenderTarget(stones, stones, exact), stones: new WebGLRenderTarget(stones, stones, { ...smooth, colorSpace: SRGBColorSpace }),
      relief: new WebGLRenderTarget(sheet, sheet, exact), sheet: new WebGLRenderTarget(sheet, sheet, { ...smooth, count: 2, colorSpace: SRGBColorSpace }),
    };
    const [stain, cover] = this.#targets.sheet.textures;

    const pass = (fragmentShader: string, corner: number, side: number, uniforms: RawShaderMaterial['uniforms']) => new RawShaderMaterial({
      glslVersion: GLSL3, fragmentShader, uniforms, depthTest: false, depthWrite: false,
      vertexShader: `
        in vec3 position;
        out vec2 place;
        void main() { place = ${corner.toFixed(1)} + (position.xy * 0.5 + 0.5) * ${side.toFixed(1)}; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    });
    const rock = { seed: { value: 1 }, ...Object.fromEntries(Object.keys(BASES[0].stones).map(name => [name, { value: 0 }])) };
    const wear = { seed: { value: 0 }, board: { value: 1 }, amount: { value: EFFECTS.map(() => 0) } };
    this.#passes = {
      pebbles: pass(STONE_RELIEF, 0, STONES, rock),
      stones: pass(STONE_COLOUR, 0, STONES, { ...rock, relief: { value: this.#targets.pebbles.texture }, texel: { value: 1 / stones } }),
      relief: pass(WEAR_RELIEF, CORNER, SHEET, wear),
      sheet: pass(WEAR_COLOUR, CORNER, SHEET, { ...wear, relief: { value: this.#targets.relief.texture }, texel: { value: 1 / sheet } }),
    };
    this.#quad.frustumCulled = false;
    this.#scene.add(this.#quad);

    const uniforms = this.#road = {
      stones: { value: this.#targets.stones.texture }, stain: { value: stain }, cover: { value: cover },
      tone: { value: new Color() }, contrast: { value: 1 }, fade: { value: 0 },
    };
    /** Changes a material so that it finds its colour and its roughness in the pictures. */
    const adapt = (material: MeshStandardMaterial, colour: string) => {
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = `varying vec2 vRoad;\n${shader.vertexShader}`
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = (modelMatrix * vec4(position, 1.0)).xz;');
        shader.fragmentShader = `${SHARED}${shader.fragmentShader}`
          .replace('#include <map_fragment>', `#include <map_fragment>\n${FIND}${colour}`)
          // Water reflects the sky, and more of it from a low angle.
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(0.29, 0.36, 0.45) * water * (0.13 + 0.62 * (1.0 - dot(normalize(vNormal), normalize(vViewPosition))));')
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.22, marked.a * (1.0 - 0.7 * laid));');
      };
      return material;
    };
    const paint = (markings.material as MeshStandardMaterial).clone();
    this.#surfaces = [
      {
        mesh: road, today: road.material,
        painted: adapt(new MeshStandardMaterial(), `
          vec3 rock = max(vec3(0.0), mean.rgb + (grit.rgb - mean.rgb) * contrast * (1.0 - 0.65 * water)) / dot(mean.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(rock * tone * marked.rgb * 2.0, lying, laid);`),
      },
      {
        // The paint gets the same stains, and lets the tops of the stones through where it is worn.
        mesh: markings, today: markings.material,
        painted: adapt(paint, `
          diffuseColor.a *= clamp(1.0 - fade * (0.2 + 0.75 * grit.a / max(mean.a, 0.01)), 0.0, 1.0) * (1.0 - laid);
          diffuseColor.rgb *= min(vec3(1.15), marked.rgb * 2.0) * (0.86 + 0.14 * grit.a / max(mean.a, 0.01));`),
      },
    ];
    // Without this, both of them would share the program of whichever was compiled first.
    this.#surfaces.forEach(({ painted }, i) => { painted.customProgramCacheKey = () => `road ${i}`; });
    this.#surfaces[0].painted.onBeforeCompile = ((before: Material['onBeforeCompile']) => (shader, by) => {
      before(shader, by);
      shader.fragmentShader = `uniform vec3 tone;\nuniform float contrast;\n${shader.fragmentShader}`;
    })(this.#surfaces[0].painted.onBeforeCompile) as Material['onBeforeCompile'];
  }

  /** Paints the road. Without any settings, it goes back to how it is in the game. */
  paint(settings: Settings | null): void {
    for (const { mesh, today, painted } of this.#surfaces) mesh.material = settings ? painted : today;
    if (!settings) return;
    const { base, levels, shuffle } = settings;
    const { tone, stones } = BASES.find(({ id }) => id === base)!;
    const { pebbles, stones: rock, relief, sheet } = this.#passes;

    const warmth = levels.warmth / 50 - 1;
    (this.#road.tone.value as Color).copy(NEUTRAL).lerp(warmth < 0 ? COLD : WARM, Math.abs(warmth)).multiplyScalar(SHADE * tone * 2 ** ((levels.shade - 50) / 40));
    this.#road.contrast.value = levels.contrast / 50;
    this.#road.fade.value = levels.fade / 100;

    const cleared = this.#renderer.autoClear;
    this.#renderer.autoClear = false;
    const wanted = `${base} ${levels.size}`;
    if (this.#painted !== wanted) {
      this.#painted = wanted;
      for (const [name, value] of Object.entries(stones) as [string, number][]) pebbles.uniforms[name].value = value;
      pebbles.uniforms.fineness.value = stones.fineness * 2 ** ((40 - levels.size) / 75);
      this.#draw(pebbles, this.#targets.pebbles);
      this.#draw(rock, this.#targets.stones);
    }
    relief.uniforms.seed.value = shuffle;
    relief.uniforms.board.value = levels.board / 100;
    relief.uniforms.amount.value = EFFECTS.map(effect => levels[effect] / 100);
    this.#draw(relief, this.#targets.relief);
    this.#draw(sheet, this.#targets.sheet);
    this.#renderer.setRenderTarget(null);
    this.#renderer.autoClear = cleared;
  }

  #draw(pass: RawShaderMaterial, target: WebGLRenderTarget): void {
    this.#quad.material = pass;
    this.#renderer.setRenderTarget(target);
    this.#renderer.render(this.#scene, this.#camera);
  }

  /** Waits for the graphics chip, and returns a pixel of the sheet. This is for measuring how long painting takes. */
  settle(): Uint8Array {
    const pixel = new Uint8Array(4);
    this.#renderer.readRenderTargetPixels(this.#targets.sheet, 5, 5, 1, 1, pixel);
    return pixel;
  }
}
