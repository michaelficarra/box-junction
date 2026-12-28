import { Group, LatheGeometry, Mesh, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry, type Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coated } from './materials.ts';
import { loft, surround } from './shapes.ts';

const MATERIALS = {
  rubber: coated({ color: '#2a2d32', roughness: 0.9, clearcoat: 0 }),
  plastic: coated({ color: '#ff5c06', roughness: 0.5 }),
  handle: coated({ color: '#dc4a00', roughness: 0.5 }),
  battery: coated({ color: '#ffd012', roughness: 0.5 }),
  /** The white bands around the drum. */
  band: coated({ roughness: 0.4 }),
  /** The front and back of the lamp. */
  lens: coated({ color: '#f08000', emissive: '#e85a00', emissiveIntensity: 0.2, roughness: 0.2 }),
};
type Finish = keyof typeof MATERIALS;

/** The parts that are covered in reflective sheeting. */
const REFLECTIVE: readonly Finish[] = ['band', 'lens'];

/** Puts a texture on the reflective parts of every cone. It can only be drawn once there is a page. */
export function cover(sheeting: Texture): void {
  for (const finish of REFLECTIVE) MATERIALS[finish].map = sheeting;
}

let cone: Group | undefined;

/**
 * Returns a new copy of a cone, in units of 1 cell, with the road at y = 0. It is in the style of a traffic drum: striped,
 * on a rubber base, with a handle and a warning lamp on top. Copies share their geometry.
 */
export function buildCone(): Group {
  if (cone) return cone.clone();
  const parts = new Map<Finish, BufferGeometry[]>();
  const add = (finish: Finish, geometry: BufferGeometry, x = 0, y = 0, z = 0) => {
    const part = (geometry.index ? geometry.toNonIndexed() : geometry).translate(x, y, z);
    // Joining needs every part to hold the same kinds of data, and only reflective parts have a texture.
    if (!REFLECTIVE.includes(finish)) part.deleteAttribute('uv');
    parts.set(finish, [...parts.get(finish) ?? [], part]);
  };
  /** Adds a surface that is round when seen from above, from its bottom edge to its top. Its texture repeats `tiles` times around it and up it. */
  const round = (finish: Finish, edge: readonly (readonly [radius: number, y: number])[], tiles: readonly [number, number] = [1, 1]) => {
    const surface = new LatheGeometry(edge.map(([radius, y]) => new Vector2(radius, y)), 56);
    const { uv } = surface.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tiles[0], uv.getY(i) * tiles[1]);
    add(finish, surface);
  };
  round('rubber', [[0.41, 0], [0.42, 0.012], [0.415, 0.03], [0.33, 0.05], [0.3, 0.055]]);
  round('plastic', [[0.315, 0.05], [0.32, 0.065], [0.312, 0.085], [0.302, 0.095], [0.2995, 0.18], [0.2925, 0.186]]);
  // The white bands do most of the narrowing, so that they also show from straight above.
  round('band', [[0.2915, 0.184], [0.2715, 0.29]], [19, 1.5]);
  round('plastic', [[0.2705, 0.284], [0.28, 0.288], [0.28, 0.296], [0.274, 0.302], [0.272, 0.38], [0.2655, 0.386]]);
  round('band', [[0.264, 0.384], [0.244, 0.49]], [22, 1.5]);
  round('plastic', [[0.243, 0.484], [0.2525, 0.488], [0.2525, 0.496], [0.2465, 0.502], [0.2445, 0.565], [0.2355, 0.579], [0.2195, 0.585], [0, 0.585]]);

  // The handle is a flat bar from edge to edge. It is the top half of a slab with a long hole, which stands sunk into the drum.
  const handle = surround({ rear: -0.2225, front: 0.2225, half: 0.048, radius: 0.03 }, { rear: -0.1955, front: 0.1955, half: 0.037, radius: 0.02 }, -0.029, 0.058, 0.006);
  add('handle', handle.rotateX(Math.PI / 2), 0, 0.585);
  // The lamp stands upright on its battery, just clear of the handle, and its lens bulges on both sides.
  const [along, beside] = [-0.055, 0.074];
  add('battery', loft([
    { y: 0.575, rear: -0.065, front: 0.065, half: 0.036, radius: 0.025 },
    { y: 0.63, rear: -0.065, front: 0.065, half: 0.036, radius: 0.025 },
    { y: 0.645, rear: -0.05, front: 0.05, half: 0.021, radius: 0.0115 },
  ]), along, 0, beside);
  const lens = new SphereGeometry(1, 32, 16).scale(0.092, 0.092, 0.04);
  // The texture goes straight through the lens from front to back, with its diamonds as large as those on the bands.
  const { position, uv } = lens.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 0.09, position.getY(i) / 0.075);
  add('lens', lens, along, 0.74, beside);
  add('battery', new TorusGeometry(0.09, 0.013, 10, 40), along, 0.74, beside);

  cone = new Group();
  for (const [finish, geometries] of parts) {
    const mesh = new Mesh(mergeGeometries(geometries), MATERIALS[finish]);
    mesh.name = finish;
    mesh.castShadow = mesh.receiveShadow = true;
    cone.add(mesh);
  }
  return cone.clone();
}
