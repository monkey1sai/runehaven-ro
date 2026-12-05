import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import decorBoxes from '../../data/world/continent-decor-obstacles.json';
import { corridorDressingFootprints } from './continent-corridor';
import type { ContinentBox } from './continent-surface';
import type { Footprint } from './meadow-exploration';

// Only ground-level structure is solid. Roofs, canopy, overhead lintels and
// thin painted trail details leave headroom underneath.
const walls = /^(Stone house|Door recess|Stone tower|Tapered grove trunk|Mine fault wall|Mine cut|Portal columns|Cyan echo quartz|Sanctuary rune tower|Upper enclosure|Corruption altar|Basalt peak foot|Mossed watch ruin|Mooring post|Signpost)(?:\.|$)/;
export function continentSolids(meshes: AbstractMesh[]) {
  return meshes.filter(mesh => mesh.isEnabled() && mesh.getTotalVertices() > 0 &&
    (mesh.name.startsWith('SolidWorld_') || walls.test(mesh.name)));
}

export function horizontalFootprint(mesh: AbstractMesh) {
  mesh.computeWorldMatrix(true);
  const { minimumWorld: min, maximumWorld: max } = mesh.getBoundingInfo().boundingBox;
  return { minX: min.x, minZ: min.z, maxX: max.x, maxZ: max.z };
}

export function continentFootprints(worldSolids: AbstractMesh[], port: Footprint[]): ContinentBox[] {
  const bounds = [...worldSolids.map(horizontalFootprint), ...port];
  return [
    ...corridorDressingFootprints,
    ...bounds.map((b): ContinentBox => [b.minX, b.minZ, b.maxX, b.maxZ]),
    ...decorBoxes.map(([minX, minZ, maxX, maxZ]): ContinentBox => [minX, minZ, maxX, maxZ]),
  ];
}
