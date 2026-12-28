import {
  AdditiveBlending, BackSide, type Camera, CanvasTexture, Color, CubeCamera, Group, HalfFloatType, Mesh, type Object3D, PMREMGenerator, Scene, ShaderChunk, ShaderMaterial,
  SphereGeometry, Sprite, SpriteMaterial, Vector3, WebGLCubeRenderTarget, type WebGLRenderer,
} from 'three';
import { GOLD } from './colours.ts';
import { coated } from './materials.ts';
import { SUN } from './scenery.ts';

/** The colour of the gold where it curves away from the camera. */
const EDGES = new Color('#a24500');
/** Everything around the cabrio, as it was last seen. It is clear wherever there is nothing but sky. */
const around = new WebGLCubeRenderTarget(128, { type: HalfFloatType, generateMipmaps: false });

/**
 * The cabrio's polished gold. Bare metal has no colour beyond its reflections, so it needs surroundings that have some
 * contrast. These are the lights of a studio, with the vehicles, the barriers, and the road in front of them.
 */
export const gold = coated({ color: GOLD, metalness: 1, roughness: 0.0285, clearcoat: 0.25, clearcoatRoughness: 0.04, envMapIntensity: 1.08 });
gold.onBeforeCompile = shader => {
  shader.uniforms.around = { value: around.texture };
  shader.vertexShader = `varying vec3 onBody;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nonBody = position;');
  shader.fragmentShader = `
    varying vec3 onBody;
    uniform samplerCube around;

    /**
     * Returns 3 random numbers from -0.5 to 0.5, which are always the same for the same cell. This is the pcg3d function by Mark
     * Jarzynski and Marc Olano: https://github.com/markjarzynski/PCG3D
     */
    vec3 scatter(vec3 cell) {
      uvec3 v = uvec3(ivec3(cell) + 4096) * 1664525u + 1013904223u;
      v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
      v ^= v >> 16u;
      v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
      return vec3(v) / 4294967295.0 - 0.5;
    }

    /** Returns which way the nearest metal flake leans. There is 1 flake somewhere in each cell. */
    vec3 flake(vec3 place) {
      vec3 cell = floor(place), leaning = vec3(0.0);
      float nearest = 9.0;
      for (int i = 0; i < 27; i++) {
        vec3 near = cell + vec3(i % 3, i / 3 % 3, i / 9) - 1.0, away = near + 0.5 + scatter(near) * 0.9 - place;
        float far = dot(away, away);
        if (far < nearest) { nearest = far; leaning = scatter(near + 500.0); }
      }
      return leaning;
    }
    ${shader.fragmentShader}`
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + 0.0047 * flake(onBody * 160.0));')
    .replace('#include <lights_physical_fragment>', `
      float curving = smoothstep(0.12, 0.8, 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${EDGES.toArray().map(part => part.toFixed(4)).join(', ')}), 0.45 * curving);
      #include <lights_physical_fragment>`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 1.44;')
    // The real things go in front of the studio. This metal is so smooth that they need no blurring.
    .replace('#include <envmap_physical_pars_fragment>', ShaderChunk.envmap_physical_pars_fragment.replace(
      'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
      `$&
      vec4 seen = textureCube(around, reflectVec);
      envMapColor.rgb = mix(envMapColor.rgb, seen.rgb * vec3(1.12, 0.95, 0.8), 0.6 * clamp(seen.a, 0.0, 1.0));`,
    ));
};

/**
 * The studio, for whatever is the direction `way` from the cabrio. A smooth panel gathers in a wide sweep of its
 * surroundings, so more lights than this would look like wood grain. Reflections depend on where the cabrio is, so the
 * highlights slide across it as it drives.
 */
const STUDIO = `
  varying vec3 way;

  /** Returns 1 within a distance of the middle of a strip, and 0 outside it, with a soft edge. */
  float strip(float x, float middle, float reach, float soft) { return smoothstep(reach + soft, reach - soft, abs(x - middle)); }

  void main() {
    vec3 d = normalize(way);
    // From -1 for straight down to 1 for straight up.
    float high = asin(clamp(d.y, -1.0, 1.0)) / 1.5708;
    float turn = atan(d.z, d.x);
    vec3 c = vec3(0.376, 0.319, 0.212) * mix(1.0, 1.35, smoothstep(0.35, 0.6, high));

    // The dark between the lights is deepest halfway up, which is what sloping panels reflect from overhead. It also fades
    // across the ceiling, so that a flat panel is never the same colour all over.
    float dark = clamp(0.5 + 0.45 * exp(-pow((high - 0.5) / 0.26, 2.0)) + 0.55 * dot(d, vec3(0.8, 0.0, 0.6)), 0.12, 1.0);
    c *= mix(vec3(1.0), vec3(0.21, 0.108, 0.045), 0.58 * dark);

    // A broad light and a narrow one hang from the ceiling, at an angle to the board.
    if (d.y > 0.05) {
      vec2 p = mat2(0.825, 0.565, -0.565, 0.825) * d.xz / d.y;
      c += vec3(1.0, 0.98, 0.93) * strip(p.y, 0.0, 1.3, 0.0945) * (4.4 * strip(p.x, -0.27, 0.1, 0.0445) + 7.8 * strip(p.x, 0.29, 0.036, 0.0267));
    }
    // Another light goes around the walls, halfway up. It is not level, so it crosses each panel at a slant.
    c += vec3(1.0, 0.97, 0.9) * 2.5 * strip(high, 0.52 + 0.05 * sin(turn * 3.0 + 0.9), 0.045, 0.0156);
    // Lower lights stand all the way around, for when the view is tilted.
    c += vec3(1.0, 0.97, 0.9) * 7.1 * smoothstep(0.0, 0.1445, abs(cos(turn * 2.0)) - 0.12) * strip(high, 0.175, 0.052, 0.0178);

    // The ground, with a bright line along the horizon.
    vec3 ground = mix(vec3(0.05, 0.036, 0.024), vec3(0.13, 0.095, 0.06), smoothstep(0.0, -0.8, high));
    c = mix(c, ground, 0.45 * smoothstep(0.0174, -0.0174, high));
    c += vec3(1.17, 1.035, 0.81) * strip(high, 0.03, 0.018, 0.0107);
    gl_FragColor = vec4(c, 1.0);
  }`;

/** How many glints there can be at once, and how far apart they are at least, in cells. */
const GLINTS = { most: 5, apart: 0.42 };
const SUNWARDS = SUN.from.clone().sub(SUN.at).normalize();

/** Keeps the shine of the cabrio's gold up to date: what it reflects, and the glints where it catches the sun. */
export class Shine {
  /** The glints, which have to be in the same scene as the cabrio. */
  readonly glints = new Group();
  readonly #renderer: WebGLRenderer;
  readonly #eye = new CubeCamera(0.05, 40, around);

  constructor(renderer: WebGLRenderer) {
    this.#renderer = renderer;
    const map = new CanvasTexture(star());
    const material = () => new SpriteMaterial({ map, color: '#fff3cf', blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    this.glints.add(...Array.from({ length: GLINTS.most }, () => new Sprite(material())));
  }

  /** Prepares the studio, which is kept in graphics memory. */
  restore(): void {
    const scene = new Scene();
    const vertexShader = 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    scene.add(new Mesh(new SphereGeometry(10, 32, 16), new ShaderMaterial({ side: BackSide, depthWrite: false, toneMapped: false, vertexShader, fragmentShader: STUDIO })));
    const generator = new PMREMGenerator(this.#renderer);
    gold.envMap = generator.fromScene(scene).texture;
    generator.dispose();
  }

  /** Prepares to look at a scene, which takes a while the first time. */
  prepare(scene: Scene, camera: Camera, hidden: readonly Object3D[]): void {
    this.#renderer.setRenderTarget(around);
    for (const thing of scene.children) if (!hidden.includes(thing)) this.#renderer.compile(thing, camera, scene);
    this.#renderer.setRenderTarget(null);
  }

  /** Looks at what is around the cabrio, for its gold to reflect. This has to happen again whenever a vehicle moves. */
  look(scene: Scene, cabrio: Object3D, hidden: readonly Object3D[]): void {
    const [colour, alpha] = [this.#renderer.getClearColor(new Color()), this.#renderer.getClearAlpha()];
    for (const thing of [cabrio, ...hidden]) thing.visible = false;
    this.#renderer.setClearColor('#000000', 0);
    this.#eye.position.copy(cabrio.position).setY(0.3);
    this.#eye.update(this.#renderer, scene);
    this.#renderer.setClearColor(colour, alpha);
    for (const thing of [cabrio, ...hidden]) thing.visible = true;
  }

  /** Puts a glint wherever the cabrio reflects the sun straight into a camera. */
  twinkle(cabrio: Object3D, camera: Camera): void {
    const body = cabrio.getObjectByName('paint') as Mesh;
    body.updateWorldMatrix(true, false);
    const toBody = body.matrixWorld.clone().invert();
    const [eye, sun] = [camera.getWorldPosition(new Vector3()).applyMatrix4(toBody), SUNWARDS.clone().transformDirection(toBody)];

    // Such a place faces halfway between the sun and the camera.
    const { position, normal } = body.geometry.attributes;
    const [place, halfway, facing] = [new Vector3(), new Vector3(), new Vector3()];
    const found: { at: Vector3; closely: number }[] = [];
    for (let i = 0; i < position.count; i++) {
      place.fromBufferAttribute(position, i);
      const closely = halfway.copy(eye).sub(place).normalize().add(sun).normalize().dot(facing.fromBufferAttribute(normal, i));
      if (closely > 0.985) found.push({ at: place.clone(), closely });
    }
    found.sort((one, other) => other.closely - one.closely);

    const shown: Vector3[] = [];
    for (const glint of this.glints.children as Sprite[]) {
      const next = found.find(({ at }) => shown.every(other => other.distanceTo(at) >= GLINTS.apart));
      glint.visible = Boolean(next);
      if (!next) continue;
      shown.push(next.at);
      glint.material.opacity = 0.48 * Math.min(1, (next.closely - 0.985) / 0.012);
      glint.scale.setScalar(0.475 * (0.75 - 0.08 * shown.length));
      // This is just in front of the body, so that the body does not cover half of it.
      const inScene = next.at.clone().applyMatrix4(body.matrixWorld);
      glint.position.copy(inScene).addScaledVector(camera.getWorldPosition(new Vector3()).sub(inScene).normalize(), 0.12);
    }
  }
}

/** Draws a star with 4 points. */
function star(): HTMLCanvasElement {
  const size = 256;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const context = canvas.getContext('2d')!;
  const picture = context.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [i % size, Math.floor(i / size)].map(pixel => Math.abs(pixel / size * 2 - 1));
    const far = Math.hypot(x, y);
    const rays = Math.exp(-90 * x * (0.5 + y)) + Math.exp(-90 * y * (0.5 + x));
    const light = Math.max(0, 1 - far) ** 2 * (0.9 * rays + 1.6 * Math.exp(-14 * far));
    picture.data.set([255, 255, 255, 255 * Math.min(1, light)], i * 4);
  }
  context.putImageData(picture, 0, 0);
  return canvas;
}
