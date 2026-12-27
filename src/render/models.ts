import { BufferAttribute, BufferGeometry, Group, Mesh, type MeshPhysicalMaterial, type Object3D } from 'three';
import type { Kind, Vehicle } from '../engine/board.ts';
import { GOLD, shades } from './colours.ts';
import { decodeModel, modelPath, PARTS, type Mesh as Shape, type Part } from './format.ts';
import { coated } from './materials.ts';

/** Every model, by the kind of vehicle that it can stand for: what to call it, and which file it is in. */
export const VEHICLES: Readonly<Record<Kind, readonly { name: string; file: string }[]>> = {
  cabrio: [{ name: 'cabrio', file: 'cabrio' }],
  car: [{ name: 'saloon', file: 'saloon' }, { name: 'estate', file: 'estate' }, { name: 'pickup', file: 'pickup' }, { name: 'coupé', file: 'coupe' }],
  truck: [{ name: 'tanker', file: 'tanker' }, { name: 'semi truck', file: 'semi' }, { name: 'cement mixer', file: 'mixer' }, { name: 'tipper', file: 'tipper' }],
};

// --- Materials --------------------------------------------------------------------------------------------------

/** The cabrio's metallic gold. Bare metal has no colour beyond its reflections, so the scenery gives it surroundings to reflect. */
export const gold = coated({ color: GOLD, metalness: 1, roughness: 0.11, clearcoat: 0.3, clearcoatRoughness: 0.04 });

/** What each part is made of, apart from those that are painted in a vehicle's own colour. */
const SHARED: Readonly<Partial<Record<Part, MeshPhysicalMaterial>>> = {
  glass: coated({ color: '#16293a', roughness: 0.08, metalness: 0.3 }),
  black: coated({ color: '#24282d', roughness: 0.8, clearcoat: 0 }),
  metal: coated({ color: '#eef2f6', metalness: 1, roughness: 0.14 }),
  lamp: coated({ color: '#fffbe8', emissive: '#fff1c0', emissiveIntensity: 0.35 }),
  tail: coated({ color: '#e2354a', emissive: '#c01028', emissiveIntensity: 0.3 }),
  amber: coated({ color: '#ff9322', emissive: '#ff7a00', emissiveIntensity: 0.3 }),
};

/** The cabrio is the only vehicle that is open, so its parts are not what they are on the others. */
const CABRIO: typeof SHARED = {
  ...SHARED,
  paint: gold,
  /** The seats. */
  light: coated({ color: '#b5324a', roughness: 0.55, clearcoat: 0.2 }),
  /** The folded roof, and the lining of the cockpit. */
  dark: coated({ color: '#4a1826', roughness: 0.9, clearcoat: 0 }),
  /** The windscreen. */
  glass: coated({ color: '#cdefff', roughness: 0.05, transparent: true, opacity: 0.45 }),
};

const painted = new Map<number, typeof SHARED>();

/** Returns what each part of a vehicle is made of, given its colour from the sequence, or `null` for the cabrio. */
function materialsFor(colour: number | null): typeof SHARED {
  if (colour === null) return CABRIO;
  let materials = painted.get(colour);
  if (!materials) {
    const { base, light, dark } = shades(colour);
    painted.set(colour, materials = { ...SHARED, paint: coated({ color: base }), light: coated({ color: light }), dark: coated({ color: dark }) });
  }
  return materials;
}

// --- Models -----------------------------------------------------------------------------------------------------

/** How much of its cells a vehicle fills. The models reach right to the edges, which would leave no gap between neighbours. */
const FIT = 0.9;

/** The parts of each model that has been loaded, by the name of its file. */
const loaded = new Map<string, ReadonlyMap<Part, BufferGeometry>>();
/** The files that have been asked for, including any that are still on their way. */
const requests = new Map<string, Promise<void>>();

/**
 * Loads all of the models, which has to finish before any vehicle can be built. Calling this again only does something
 * after a failure, when it tries again to load whichever ones are missing.
 */
export async function loadVehicles(read: (path: string) => Promise<Uint8Array<ArrayBuffer>>): Promise<void> {
  const load = async (file: string) => {
    try {
      const model = await decodeModel(await read(modelPath(file)));
      loaded.set(file, new Map(PARTS.flatMap(part => (model[part] ? [[part, geometry(model[part])]] : []))));
    } catch (error) {
      requests.delete(file);
      throw error;
    }
  };
  await Promise.all(Object.values(VEHICLES).flat().map(({ file }) => {
    const request = requests.get(file) ?? load(file);
    requests.set(file, request);
    return request;
  }));
}

function geometry({ positions, normals, indices }: Shape): BufferGeometry {
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(positions, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3))
    .setIndex(new BufferAttribute(indices, 1))
    .scale(FIT, FIT, FIT);
}

/**
 * Builds a vehicle in units of 1 cell, with its front towards +x and the road at y = 0. It is painted in a colour from
 * the sequence, or in gold when `colour` is `null`. Vehicles share their geometry and materials.
 */
export function buildVehicle(kind: Kind, variant: number, colour: number | null): Group {
  const materials = materialsFor(colour);
  const vehicle = new Group();
  for (const [part, shape] of loaded.get(VEHICLES[kind][variant].file)!) {
    const mesh = new Mesh(shape, materials[part]);
    mesh.name = part;
    mesh.castShadow = mesh.receiveShadow = true;
    vehicle.add(mesh);
  }
  return vehicle;
}

/** Puts a model, or a mark on the road, where a vehicle is. Its position can be part of the way between 2 cells. */
export function putOnBoard(thing: Object3D, { vertical, line, length }: Vehicle, position: number): void {
  const [along, side] = [position + length / 2, line + 0.5];
  thing.position.set(vertical ? side : along, 0, vertical ? along : side);
}
