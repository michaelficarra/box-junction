import { type BufferGeometry, EdgesGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Object3D } from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

// The marks to choose from, which show where a vehicle would land, and the ways to draw the vehicle while it moves.

/** A mark on the road, and the body of the shader function that paints it. */
export interface Shape { id: string; name: string; short: string; note: string; paint: string }

/** The colours to draw a vehicle's mark in: that of its body, and one that is bright enough for thin lines. */
export interface Paints { base: string; bright: string }

/**
 * How strong the rim light is at a place. It fades faster on the outside, so that hardly any of it reaches the crosses on the
 * edges of the cells.
 */
const RIM = `
    float d = box(p, half_ - 0.09, 0.14);
    float rim = 0.65 * min(1.0, 1.5 * exp(d > 0.0 ? -d * 30.0 : d * 14.0));`;

/** How strong the brackets are at a place. They are far enough in to leave a gap between them and the crosses. */
const BRACKETS = `
    vec2 q = half_ - abs(p);
    float d = box(p, half_ - 0.1, 0.13);
    float brackets = 0.95 * line(d, 0.055) * step(max(q.x, q.y), 0.36);`;

export const SHAPES: readonly Shape[] = [
  { id: 'glow', name: 'Glow', short: 'Glow', note: 'A soft patch that fills the landing cells', paint: 'return vec4(base * 1.1, 0.45 * smoothstep(0.0, 0.1, -box(p, half_ - 0.03, 0.18)));' },
  { id: 'rim', name: 'Rim light', short: 'Rim', note: 'A glowing edge, with the road showing through the middle', paint: `${RIM}
    return vec4(bright, rim);` },
  { id: 'brackets', name: 'Corner brackets', short: 'Brackets', note: 'A crisp mark in each corner', paint: `${BRACKETS}
    return vec4(bright, brackets);` },
  { id: 'both', name: 'Glow and rim light', short: 'Glow and rim', note: 'The glowing edge, around a fainter patch', paint: `${RIM}
    return over(rim, d, 0.24);` },
  { id: 'brackets-glow', name: 'Glow and corner brackets', short: 'Glow and brackets', note: 'The crisp corners, around a fainter patch', paint: `${BRACKETS}
    return over(brackets, d, 0.38);` },
];

export const VEHICLES = [{ id: 'solid', name: 'Solid vehicle' }, { id: 'wire', name: 'Wireframe vehicle' }] as const;

/** A mark together with a way to draw the vehicle. */
export interface Option { id: string; number: number; shape: Shape; wire: boolean }
/** The number of marks in the first round. The numbers of any that came later follow all of those, so that none of them change. */
const FIRST = 4;
export const OPTIONS: readonly Option[] = VEHICLES.flatMap(({ id }, row) => SHAPES.map((shape, i) => ({
  id: `${shape.id}-${id}`, number: i < FIRST ? row * FIRST + i + 1 : VEHICLES.length * i + row + 1, shape, wire: id === 'wire',
})));

/** Returns a colour as a shader needs it, without any conversion, because the marks have no light on them. */
const plain = (hex: string) => new Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));

/**
 * Lays a mark flat on the road. Its shader function returns a colour and an opacity, given `p`, the place in cells from the
 * middle of the landing cells.
 */
export function buildMark({ paint }: Shape, length: number, { base, bright }: Paints): Mesh {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { half_: { value: new Vector2(length / 2, 0.5) }, base: { value: plain(base) }, bright: { value: plain(bright) } },
    vertexShader: 'varying vec2 place; void main() { place = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec2 half_; uniform vec3 base, bright;
      varying vec2 place;
      float box(vec2 p, vec2 size, float radius) { vec2 q = abs(p) - size + radius; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius; }
      float line(float distance, float width) { float soft = fwidth(distance); return 1.0 - smoothstep(width / 2.0 - soft, width / 2.0 + soft, abs(distance)); }
      // Lays a mark over a glow, which fills the shape that is \`d\` away.
      vec4 over(float mark, float d, float strength) {
        float glow = strength * smoothstep(0.0, 0.06, -d) * (1.0 - mark);
        return vec4((bright * mark + base * 1.1 * glow) / max(mark + glow, 0.001), mark + glow);
      }
      vec4 mark(vec2 p) { ${paint} }
      void main() { gl_FragColor = mark(place); }`,
  });
  return new Mesh(new PlaneGeometry(length, 1).rotateX(-Math.PI / 2).translate(0, 0.006, 0), material);
}

/** The lines along the edges of each shape, which take a moment to work out. */
const edges = new Map<BufferGeometry, LineSegmentsGeometry>();
/** The size of the squares on a wireframe, and the width of the lines between them, in cells. */
const [SQUARE, LINE] = [0.125, 0.016];
/** How strongly each part of a wireframe is tinted between its lines. The windows are clear, and anything not here is a small light part. */
const TINTS: Readonly<Record<string, number>> = { paint: 0.16, light: 0.28, dark: 0.08, glass: 0, black: 0.03 };
const TINT = 0.3;

/**
 * Turns a model of a vehicle into a wireframe: a grid of squares that covers all of its surfaces, with a faint tint between
 * the lines. A grid alone looks flat from overhead, so there are also fainter lines along the edges, to show the shape.
 */
export function buildWireframe(model: Object3D, { bright }: Paints): Group {
  const wireframe = new Group();
  // It is pushed back a little, to keep it from hiding the outline.
  const grid = new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6, uniforms: { bright: { value: plain(bright) }, tint: { value: 0 } },
    vertexShader: 'varying vec3 place, facing; void main() { place = position; facing = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // The lines are where the surface meets evenly spaced planes, so they carry on from one side of the vehicle to the next.
    // The planes that a surface is closest to facing would cross it at odd places, so it leaves those out.
    fragmentShader: `
      uniform vec3 bright; uniform float tint;
      varying vec3 place, facing;
      void main() {
        vec3 n = abs(normalize(facing));
        vec3 away = abs(fract(place / ${SQUARE} + 0.5) - 0.5) * ${SQUARE} / sqrt(max(1.0 - n * n, 0.05));
        vec3 soft = fwidth(place) + 0.0001;
        vec3 lines = 1.0 - smoothstep(vec3(${LINE / 2}) - soft / 2.0, vec3(${LINE / 2}) + soft / 2.0, away);
        lines *= 1.0 - step(max(n.x, max(n.y, n.z)), n);
        float lit = mix(1.0, clamp(dot(normalize(facing), normalize(vec3(-0.35, 1.0, -0.45))), 0.0, 1.0), 0.5);
        gl_FragColor = vec4(bright, max(lit * max(lines.x, max(lines.y, lines.z)), tint * lit));
      }`,
  });
  // Only the nearest surfaces are drawn, as on a solid vehicle. This finds them, with the same shader, so that its depths match
  // those of the grid exactly.
  const surface = Object.assign(grid.clone(), { colorWrite: false, depthWrite: true });
  const tinted = (part: string) => {
    const material = grid.clone();
    material.uniforms.tint.value = TINTS[part] ?? TINT;
    return material;
  };
  const outline = new LineMaterial({ color: bright, linewidth: 0.018, worldUnits: true, toneMapped: false, transparent: true, opacity: 0.45 });
  for (const part of model.children) {
    if (!(part instanceof Mesh)) continue;
    const { geometry } = part as Mesh;
    if (!edges.has(geometry)) edges.set(geometry, new LineSegmentsGeometry().fromEdgesGeometry(new EdgesGeometry(geometry, 28)));
    wireframe.add(
      Object.assign(new Mesh(geometry, surface), { renderOrder: 1 }),
      Object.assign(new Mesh(geometry, tinted(part.name)), { renderOrder: 2 }),
      Object.assign(new LineSegments2(edges.get(geometry), outline), { renderOrder: 3 }),
    );
  }
  return wireframe;
}
