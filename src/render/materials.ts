import { FrontSide, MeshPhysicalMaterial, type MeshPhysicalMaterialParameters } from 'three';

/** Makes a material that is slightly glossy, like paint under lacquer, apart from what `options` changes. */
export const coated = (options: MeshPhysicalMaterialParameters) => new MeshPhysicalMaterial({
  roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25,
  // Shadows come from the backs of surfaces unless told otherwise, and the vehicles have no undersides.
  shadowSide: FrontSide,
  ...options,
});
