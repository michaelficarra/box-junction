import { BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, TubeGeometry, Vector3 } from 'three';

/** A rounded rectangle seen from above, with its front towards +x. */
export interface Outline {
  rear: number;
  front: number;
  /** Half of the width. */
  half: number;
  radius: number;
}

/** How many points make up each rounded corner, less 1. */
const CORNER = 7;

/** Returns the points of an outline as [x, z], running from +x towards +z. */
function trace({ rear, front, half, radius }: Outline): [x: number, z: number][] {
  const r = Math.min(radius, half * 0.98, (front - rear) * 0.49);
  const corners = [[front - r, half - r], [rear + r, half - r], [rear + r, r - half], [front - r, r - half]];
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

/** A slab with a hole through it. `bevel` rounds its edges. */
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
 * A round bar that is bent into a U and stands upside down, `width` across and `height` tall between the middles of the bar.
 * Its legs carry on for a little way below y = 0, so that they can be sunk into something. A texture goes around the bar once,
 * and repeats along it without being stretched.
 */
export function hoop(width: number, height: number, radius: number): BufferGeometry {
  const bend = width / 2;
  const arc = Array.from({ length: 9 }, (_, i) => {
    const angle = Math.PI * (1 - i / 8);
    return new Vector3(Math.cos(angle) * bend, height + (Math.sin(angle) - 1) * bend, 0);
  });
  const legs = Math.min(0, height - bend) - 0.03;
  const middle = new CatmullRomCurve3([new Vector3(-bend, legs, 0), ...arc, new Vector3(bend, legs, 0)]);
  const bar = new TubeGeometry(middle, 28, radius, 8);
  const { uv } = bar.attributes;
  const repeats = middle.getLength() / (2 * Math.PI * radius);
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeats);
  return bar;
}
