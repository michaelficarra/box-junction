import {
  AdditiveBlending, BackSide, CanvasTexture, Color, CubeCamera, type Group, HalfFloatType, Mesh, type MeshPhysicalMaterial, type PerspectiveCamera, PMREMGenerator, Scene,
  ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, Vector3, WebGLCubeRenderTarget, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { coated } from '../../src/render/materials.ts';
import { SUN } from '../../src/render/scenery.ts';
import type { Levels } from './levels.ts';

/** How many pixels there are along each side of the cube that holds the reflections. */
const DETAIL = 512;
/** How many stars there can be at once. */
const STARS = 5;
const SUNWARDS = SUN.from.clone().sub(SUN.at).normalize();

/** Everything that the gold can reflect, apart from the real things around it. */
const STUDIO = `
varying vec3 way;
uniform float contrast, lights, width, crisp, walls, horizon, around;
uniform samplerCube real;
float strip(float x, float middle, float half_, float soft) { return smoothstep(half_ + soft, half_ - soft, abs(x - middle)); }
void main() {
  vec3 d = normalize(way);
  // How high it is, from -1 straight down to 1 straight up.
  float high = asin(clamp(d.y, -1.0, 1.0)) / 1.5708;
  vec3 c = vec3(0.376, 0.319, 0.212) * mix(1.0, 1.35, smoothstep(0.35, 0.6, high));

  // The dark is deepest halfway up, which is what panels that slope reflect from overhead.
  // It also fades across the ceiling, so that a flat panel is never the same colour all over.
  float dark = clamp(0.5 + 0.45 * exp(-pow((high - 0.5) / 0.26, 2.0)) + 0.55 * dot(d, vec3(0.8, 0.0, 0.6)), 0.12, 1.0);
  c *= mix(vec3(1.0), vec3(0.21, 0.108, 0.045), contrast * dark);

  float soft = mix(0.16, 0.006, crisp), size = mix(0.25, 1.75, width);
  if (d.y > 0.05) {
    // The lights hang from a ceiling, at an angle to the board.
    vec2 p = d.xz / d.y;
    p = vec2(0.825 * p.x - 0.565 * p.y, 0.565 * p.x + 0.825 * p.y);
    float ends = strip(p.y, 0.0, 1.3, soft + 0.05);
    c += lights * ends * vec3(1.0, 0.98, 0.93) * (2.6 * strip(p.x, -0.27, 0.1 * size, soft) + 4.6 * strip(p.x, 0.29, 0.036 * size, soft * 0.6));
  }
  // These hang halfway up the walls. They are not level, so that they cross a panel at a slant.
  float turn = atan(d.z, d.x);
  c += walls * vec3(1.0, 0.97, 0.9) * 5.0 * strip(high, 0.52 + 0.05 * sin(turn * 3.0 + 0.9), 0.045 * mix(0.6, 1.4, width), soft * 0.35);
  // Lower lights stand all the way around, for when the view is tilted.
  float gaps = smoothstep(0.0, 0.1 + soft, abs(cos(turn * 2.0)) - 0.12);
  c += lights * vec3(1.0, 0.97, 0.9) * 4.2 * gaps * strip(high, 0.175, 0.052 * mix(0.6, 1.4, width), soft * 0.4);

  vec3 ground = mix(vec3(0.05, 0.036, 0.024), vec3(0.13, 0.095, 0.06), smoothstep(0.0, -0.8, high));
  c = mix(c, ground, horizon * smoothstep(0.004 + soft * 0.3, -0.004 - soft * 0.3, high));
  c += horizon * vec3(2.6, 2.3, 1.8) * strip(high, 0.03, 0.018, soft * 0.15 + 0.004);

  vec4 seen = textureCube(real, d);
  gl_FragColor = vec4(mix(c, seen.rgb * vec3(1.12, 0.95, 0.8), clamp(seen.a, 0.0, 1.0) * around), 1.0);
}`;

/** Returns a colour from the OKLCh colour space, where hues are in degrees and look evenly spaced. */
function oklch(lightness: number, strength: number, hue: number): Color {
  const [a, b] = [Math.cos(hue * Math.PI / 180) * strength, Math.sin(hue * Math.PI / 180) * strength];
  const [l, m, s] = [
    lightness + 0.3963377774 * a + 0.2158037573 * b, lightness - 0.1055613458 * a - 0.0638541728 * b, lightness - 0.0894841775 * a - 1.291485548 * b,
  ].map(value => value ** 3);
  return new Color(
    Math.max(0, Math.min(1, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    Math.max(0, Math.min(1, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    Math.max(0, Math.min(1, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  );
}

/** The gold of 1 cabrio, and everything that it reflects. */
export class Gold {
  readonly material: MeshPhysicalMaterial = coated({ metalness: 1, clearcoatRoughness: 0.04 });
  readonly stars: readonly Sprite[];
  readonly #renderer: WebGLRenderer;
  readonly #generator: PMREMGenerator;
  readonly #studio: { scene: Scene; uniforms: Record<string, { value: unknown }> };
  readonly #real = new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: false });
  readonly #eye = new CubeCamera(0.05, 40, this.#real);
  readonly #surface = { edges: { value: 0 }, deep: { value: new Color() }, flakes: { value: 0 }, ripple: { value: 0 }, sun: { value: 1 } };
  #reflected: WebGLRenderTarget | undefined;
  #glints = 0;

  constructor(renderer: WebGLRenderer) {
    this.#renderer = renderer;
    this.#generator = new PMREMGenerator(renderer);
    const uniforms = { ...Object.fromEntries(['contrast', 'lights', 'width', 'crisp', 'walls', 'horizon', 'around'].map(name => [name, { value: 0 }])), real: { value: this.#real.texture } };
    const scene = new Scene();
    scene.add(new Mesh(new SphereGeometry(10, 32, 16), new ShaderMaterial({
      side: BackSide, depthWrite: false, toneMapped: false, uniforms, fragmentShader: STUDIO,
      vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    })));
    this.#studio = { scene, uniforms };

    this.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.#surface);
      shader.vertexShader = `varying vec3 onBody;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nonBody = position;');
      shader.fragmentShader = `
        varying vec3 onBody;
        uniform float edges, flakes, ripple, sun;
        uniform vec3 deep;
        vec3 scatter(vec3 cell) {
          uvec3 v = uvec3(ivec3(cell) + 4096) * 1664525u + 1013904223u;
          v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
          v ^= v >> 16u;
          v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
          return vec3(v) / 4294967295.0 - 0.5;
        }
        vec3 waves(vec3 p) {
          vec3 cell = floor(p), g = p - cell, sum = vec3(0.0);
          g = g * g * (3.0 - 2.0 * g);
          for (int i = 0; i < 8; i++) {
            vec3 at = vec3(i & 1, (i >> 1) & 1, i >> 2), near = mix(1.0 - g, g, at);
            sum += scatter(cell + at) * near.x * near.y * near.z;
          }
          return sum;
        }
        /** Which way the nearest of many scattered flakes leans. */
        vec3 speck(vec3 p) {
          vec3 cell = floor(p), own = vec3(0.0);
          float best = 9.0;
          for (int i = 0; i < 27; i++) {
            vec3 near = cell + vec3(i % 3, i / 3 % 3, i / 9) - 1.0, away = near + 0.5 + scatter(near) * 0.9 - p;
            float far = dot(away, away);
            if (far < best) { best = far; own = scatter(near + 500.0); }
          }
          return own;
        }
        ${shader.fragmentShader}`
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(normal + ripple * (waves(onBody * 3.2) * 0.42 + waves(onBody * 7.0) * 0.16));
          if (flakes > 0.0) normal = normalize(normal + flakes * 0.42 * speck(onBody * 160.0));`)
        .replace('#include <lights_physical_fragment>', `
          float away = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, deep, edges * smoothstep(0.12, 0.8, away));
          #include <lights_physical_fragment>`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= sun;');
    };

    const star = new CanvasTexture(drawStar());
    this.stars = Array.from({ length: STARS }, () => new Sprite(new SpriteMaterial({ map: star, color: '#fff3cf', blending: AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true })));
  }

  /** Changes the metal. What it reflects also needs `reflect`. */
  set(levels: Levels): void {
    const { material } = this;
    const part = (id: keyof Levels) => levels[id] / 100;
    // In the middle, this is the gold in the game today.
    const [lightness, strength, hue] = [0.8112 + (part('shade') - 0.5) * 0.42, 0.1532 * part('richness') * 2, 87.54 + (part('hue') - 0.5) * 62];
    material.color.copy(oklch(lightness, strength, hue));
    this.#surface.deep.value.copy(oklch(lightness * 0.68, strength * 0.95, hue - 24));
    this.#surface.edges.value = part('edges');
    this.#surface.flakes.value = part('flakes') ** 1.5;
    this.#surface.ripple.value = part('ripple');
    this.#surface.sun.value = 4 * part('sun') ** 2;
    material.roughness = 0.015 + 0.6 * (1 - part('polish')) ** 2;
    material.clearcoat = part('lacquer');
    material.envMapIntensity = 2 * part('strength');
    const { uniforms } = this.#studio;
    for (const name of ['contrast', 'width', 'crisp', 'walls', 'horizon', 'around'] as const) uniforms[name].value = part(name);
    uniforms.lights.value = 4 * part('lights') ** 2;
    this.#glints = part('glints');
  }

  /** Looks at the real things around a cabrio, from its middle. */
  look(scene: Scene, cabrio: Group, hidden: readonly { visible: boolean }[]): void {
    const { shadowMap } = this.#renderer;
    const [seen, alpha, colour] = [[cabrio, ...hidden].filter(({ visible }) => visible), this.#renderer.getClearAlpha(), this.#renderer.getClearColor(new Color())];
    for (const thing of seen) thing.visible = false;
    shadowMap.autoUpdate = false;
    // Anything that is left clear shows the studio instead.
    this.#renderer.setClearColor('#000000', 0);
    this.#eye.position.copy(cabrio.position).setY(0.3);
    this.#eye.update(this.#renderer, scene);
    this.#renderer.setClearColor(colour, alpha);
    shadowMap.autoUpdate = true;
    for (const thing of seen) thing.visible = true;
  }

  /** Works out the reflections again. */
  reflect(): void {
    const { scene } = this.#studio;
    const next = this.#generator.fromScene(scene, 0, 0.1, 100, { size: DETAIL });
    this.material.envMap = next.texture;
    this.#reflected?.dispose();
    this.#reflected = next;
  }

  /** Puts a star wherever the sun glints off a body, as a camera sees it. */
  twinkle(body: Mesh, camera: PerspectiveCamera): void {
    for (const star of this.stars) star.visible = false;
    if (!this.#glints) return;
    const { position, normal } = body.geometry.attributes;
    const [eye, sun] = [body.worldToLocal(camera.getWorldPosition(new Vector3())), SUNWARDS.clone().transformDirection(body.matrixWorld.clone().invert())];
    // The best point of each small part of the body, by how closely it faces halfway between the sun and the camera.
    const best = new Map<number, { facing: number; at: number }>();
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      let [hx, hy, hz] = [eye.x - x, eye.y - y, eye.z - z];
      const far = Math.hypot(hx, hy, hz);
      hx = hx / far + sun.x; hy = hy / far + sun.y; hz = hz / far + sun.z;
      const facing = (hx * normal.getX(i) + hy * normal.getY(i) + hz * normal.getZ(i)) / Math.hypot(hx, hy, hz);
      if (facing < 0.985) continue;
      const cell = Math.floor(x * 4 + 50) * 10_000 + Math.floor(z * 4 + 50) * 100 + Math.floor(y * 4);
      if (facing > (best.get(cell)?.facing ?? 0)) best.set(cell, { facing, at: i });
    }
    const places: Vector3[] = [];
    for (const { facing, at } of [...best.values()].sort((a, b) => b.facing - a.facing)) {
      const place = new Vector3().fromBufferAttribute(position, at);
      if (places.some(other => other.distanceTo(place) < 0.42)) continue;
      const star = this.stars[places.length];
      places.push(place);
      star.visible = true;
      star.position.copy(place.applyMatrix4(body.matrixWorld)).addScaledVector(camera.position.clone().sub(place).normalize(), 0.12);
      place.copy(new Vector3().fromBufferAttribute(position, at));
      star.scale.setScalar((0.25 + 0.75 * this.#glints) * (0.75 - places.length * 0.08));
      star.material.opacity = Math.min(1, this.#glints * 1.6) * Math.min(1, (facing - 0.985) / 0.012);
      star.updateMatrixWorld();
      if (places.length === STARS) break;
    }
  }
}

/** Draws a star with 4 points. */
function drawStar(): HTMLCanvasElement {
  const size = 256;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const context = canvas.getContext('2d')!;
  const pixels = context.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [Math.abs(i % size / size * 2 - 1), Math.abs(Math.floor(i / size) / size * 2 - 1)];
    const fade = Math.max(0, 1 - Math.hypot(x, y));
    const ray = Math.exp(-90 * x * (0.5 + y)) + Math.exp(-90 * y * (0.5 + x));
    const light = Math.min(1, fade ** 2 * (0.9 * ray + 1.6 * Math.exp(-14 * Math.hypot(x, y))));
    pixels.data.set([255, 255, 255, Math.round(255 * light)], i * 4);
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}
