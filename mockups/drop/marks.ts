import { type BufferGeometry, EdgesGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Object3D } from 'three';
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

export const SHAPES: readonly Shape[] = [
  { id: 'glow', name: 'Glow', short: 'Glow', note: 'A soft patch that fills the landing cells', paint: 'return vec4(base * 1.1, 0.45 * smoothstep(0.0, 0.1, -box(p, half_ - 0.03, 0.18)));' },
  { id: 'rim', name: 'Rim light', short: 'Rim', note: 'A glowing edge, with the road showing through the middle', paint: `${RIM}
    return vec4(bright, rim);` },
  // These are far enough in to leave a gap between them and the crosses.
  { id: 'brackets', name: 'Corner brackets', short: 'Brackets', note: 'A crisp mark in each corner', paint: `
    vec2 q = half_ - abs(p);
    return vec4(bright, 0.95 * line(box(p, half_ - 0.1, 0.13), 0.055) * step(max(q.x, q.y), 0.36));` },
  { id: 'both', name: 'Glow and rim light', short: 'Glow and rim', note: 'The glowing edge, around a fainter patch', paint: `${RIM}
    float glow = 0.24 * smoothstep(0.0, 0.06, -d) * (1.0 - rim);
    return vec4((bright * rim + base * 1.1 * glow) / max(rim + glow, 0.001), rim + glow);` },
];

export const VEHICLES = [{ id: 'solid', name: 'Solid vehicle' }, { id: 'wire', name: 'Wireframe vehicle' }] as const;

/** A mark together with a way to draw the vehicle. */
export interface Option { id: string; number: number; shape: Shape; wire: boolean }
export const OPTIONS: readonly Option[] = VEHICLES.flatMap(({ id }, row) => SHAPES.map((shape, i) => ({ id: `${shape.id}-${id}`, number: row * SHAPES.length + i + 1, shape, wire: id === 'wire' })));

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
      vec4 mark(vec2 p) { ${paint} }
      void main() { gl_FragColor = mark(place); }`,
  });
  return new Mesh(new PlaneGeometry(length, 1).rotateX(-Math.PI / 2).translate(0, 0.006, 0), material);
}

/** The lines along the edges of each shape, which take a moment to work out. */
const edges = new Map<BufferGeometry, LineSegmentsGeometry>();

/** Turns a model of a vehicle into a wireframe. The lines follow its edges, and leave out those between the parts of a smooth surface. */
export function buildWireframe(model: Object3D, { bright }: Paints): Group {
  const wireframe = new Group();
  const lines = new LineMaterial({ color: bright, linewidth: 0.018, worldUnits: true, toneMapped: false, transparent: true });
  // The surfaces are there but cannot be seen, so they only hide the lines behind them. They are pushed back a little, to
  // keep them from hiding the lines on them as well.
  const surface = new MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6 });
  for (const part of model.children) {
    if (!(part instanceof Mesh)) continue;
    const { geometry } = part as Mesh;
    if (!edges.has(geometry)) edges.set(geometry, new LineSegmentsGeometry().fromEdgesGeometry(new EdgesGeometry(geometry, 28)));
    wireframe.add(Object.assign(new Mesh(geometry, surface), { renderOrder: 1 }), Object.assign(new LineSegments2(edges.get(geometry), lines), { renderOrder: 2 }));
  }
  return wireframe;
}
