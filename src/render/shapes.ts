import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, TubeGeometry, Vector3 } from 'three';

/** A rounded rectangle seen from above, with its front towards +x. */
export interface Outline {
  rear: number;
  front: number;
  /** Half of the width. */
  half: number;
  /** Half of the width at the front, where that differs. */
  nose?: number;
  radius: number;
}

/** How many points make up each rounded corner, less 1. */
const CORNER = 7;

/** Returns the points of an outline as [x, z], running from +x towards +z. */
function trace({ rear, front, half, nose = half, radius }: Outline): [x: number, z: number][] {
  const r = Math.min(radius, half * 0.98, nose * 0.98, (front - rear) * 0.49);
  const corners = [[front - r, nose - r], [rear + r, half - r], [rear + r, r - half], [front - r, r - nose]];
  return corners.flatMap(([x, z], corner) => Array.from({ length: CORNER + 1 }, (_, i): [number, number] => {
    const angle = (corner + i / CORNER) * Math.PI / 2;
    return [x + r * Math.cos(angle), z + r * Math.sin(angle)];
  }));
}

function surface(position: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Joins outlines at rising heights into a solid with a flat top. */
export function loft(layers: readonly (Outline & { y: number })[]): BufferGeometry {
  const rings = layers.map(trace);
  const size = rings[0].length;
  const position = rings.flatMap((ring, i) => ring.flatMap(([x, z]) => [x, layers[i].y, z]));
  const index: number[] = [];
  for (let ring = 0; ring + 1 < rings.length; ring++) {
    for (let i = 0; i < size; i++) {
      const [a, b] = [ring * size + i, ring * size + (i + 1) % size];
      index.push(a, a + size, b, b, a + size, b + size);
    }
  }
  // The top has points of its own, so that its edge stays crisp.
  const top = rings.at(-1)!;
  const { y } = layers.at(-1)!;
  const centre = position.length / 3;
  position.push(top.reduce((sum, [x]) => sum + x, 0) / size, y, 0, ...top.flatMap(([x, z]) => [x, y, z]));
  for (let i = 0; i < size; i++) index.push(centre, centre + 1 + (i + 1) % size, centre + 1 + i);
  return surface(position, index);
}

/** A slab with a hole through it, such as a truck's bed or the body around a cockpit. `bevel` rounds its edges. */
export function surround(outer: Outline, hole: Outline, y: number, height: number, bevel = 0.015): BufferGeometry {
  const draw = <T extends Path>(path: T, outline: Outline) => {
    trace(outline).forEach(([x, z], i) => { if (i) path.lineTo(x, -z); else path.moveTo(x, -z); });
    path.closePath();
    return path;
  };
  const shape = draw(new Shape(), outer);
  shape.holes.push(draw(new Path(), hole));
  return new ExtrudeGeometry(shape, { depth: height - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5 })
    .rotateX(-Math.PI / 2).translate(0, y + bevel, 0);
}

/**
 * A smooth bonnet over the front of a surround, from x = `from` to the nose, along with the narrow gap around its panel.
 * It is highest in the middle at the windscreen, and levels out into the surround at every edge, so that reflections run
 * across the join without a break.
 */
export function bonnet({ rear, front, half, nose = half, radius }: Outline, from: number, y: number, rise: number): { panel: BufferGeometry; gap: BufferGeometry } {
  const halfAt = (x: number) => (x < front - radius
    ? half + (nose - half) * (x - rear - radius) / (front - rear - 2 * radius)
    : nose - radius + Math.sqrt(Math.max(0, radius ** 2 - (x - front + radius) ** 2)));
  // `u` runs from 0 at the windscreen to 1 at the nose, and `v` from -1 to 1 across the car.
  const at = (u: number, v: number): [number, number, number] => {
    const x = from + (front - from) * u;
    const slope = Math.cos(Math.PI / 2 * u ** 1.4) ** 2 * Math.cos(Math.PI / 2 * v) ** 2 * Math.min(1, u / 0.06);
    return [x, y + rise * slope, v * halfAt(x)];
  };
  const steps = 32;
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) position.push(...at(i / steps, j / steps * 2 - 1));
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      const a = i * (steps + 1) + j;
      const b = a + steps + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const side: [number, number][] = [[0.04, 0.8], [0.4, 0.78], [0.72, 0.73], [0.84, 0.6], [0.88, 0.3]];
  const edge: [number, number][] = [...side.map(([u, v]): [number, number] => [u, -v]), [0.89, 0], ...side.toReversed()];
  const curve = new CatmullRomCurve3(edge.map(([u, v]) => new Vector3(...at(u, v))));
  return { panel: surface(position, index), gap: new TubeGeometry(curve, 90, 0.0055, 6) };
}

/**
 * A round bar that is bent into a U and stands upside down, `width` across and `height` tall between the middles of the bar.
 * Its legs carry on for a little way below y = 0, so that they can be sunk into something.
 */
export function hoop(width: number, height: number, radius: number): BufferGeometry {
  const bend = width / 2;
  const arc = Array.from({ length: 9 }, (_, i) => {
    const angle = Math.PI * (1 - i / 8);
    return new Vector3(Math.cos(angle) * bend, height + (Math.sin(angle) - 1) * bend, 0);
  });
  const legs = Math.min(0, height - bend) - 0.03;
  return new TubeGeometry(new CatmullRomCurve3([new Vector3(-bend, legs, 0), ...arc, new Vector3(bend, legs, 0)]), 28, radius, 8);
}

/** A cylinder that lies along the vehicle. */
export const rod = (radius: number, length: number) => new CylinderGeometry(radius, radius, length, 32).rotateZ(Math.PI / 2);
/** A cylinder that stands upright. */
export const post = (radius: number, height: number, top = radius) => new CylinderGeometry(top, radius, height, 32);
