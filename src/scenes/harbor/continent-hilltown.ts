import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { GroundPoint } from './movement';

type HeightAt = (point: GroundPoint) => number | undefined;

function regionOfWall(mesh: AbstractMesh) {
  if (!mesh.isEnabled()) return;
  for (let parent = mesh.parent; parent; parent = parent.parent) {
    if (parent.name === 'Landmark_town' &&
      (/^(Stone house|Stone tower)(?:\.|$)/.test(mesh.name) || mesh.name === 'Upper enclosure.001')) return 'Hilltown';
    if (parent.name === 'Landmark_summit' && /^(Upper enclosure|Sanctuary rune tower)(?:\.|$)/.test(mesh.name)) return 'Sanctuary';
  }
}

function masonry(scene: Scene, name: string, material: PBRMaterial, minX: number, maxX: number,
  minZ: number, maxZ: number, bottom: number, top: number) {
  const mesh = CreateBox(name, { width: maxX - minX, depth: maxZ - minZ, height: top - bottom }, scene);
  mesh.position.set((minX + maxX) / 2, (top + bottom) / 2, (minZ + maxZ) / 2);
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const normals = mesh.getVerticesData(VertexBuffer.NormalKind)!;
  const uv = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = mesh.position.x + positions[i], y = mesh.position.y + positions[i + 1], z = mesh.position.z + positions[i + 2];
    uv.push((normals[i] ? z : x) / 1.1, 1 - (normals[i + 1] ? z : y) / 0.8);
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uv);
  mesh.material = material;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  return mesh;
}

export function dressContinentHilltown(scene: Scene, worldMeshes: AbstractMesh[], heightAt: HeightAt) {
  const meshes: AbstractMesh[] = [];
  const replaced: AbstractMesh[] = [];
  const materials = new Map<PBRMaterial, PBRMaterial>();
  for (const source of worldMeshes) {
    const region = regionOfWall(source);
    if (!region || !(source.material instanceof PBRMaterial)) continue;
    source.computeWorldMatrix(true);
    const { minimumWorld: min, maximumWorld: max } = source.getBoundingInfo().boundingBox;
    const centerX = (min.x + max.x) / 2, centerZ = (min.z + max.z) / 2;
    const stone = source.material;
    if (region === 'Sanctuary' && source.name.startsWith('Upper enclosure')) {
      // Keep the summit wall's footprint, but lower its runs to the cliff instead of building a 60 m plinth.
      const span = (max.x - min.x) / 6;
      const courses = Array.from({ length: 6 }, (_, index) => {
        const x = min.x + index * span;
        const bed = [x, x + span].flatMap(a => [min.z, max.z].map(z => heightAt({ x: a, z })));
        const middle = heightAt({ x: x + span / 2, z: centerZ });
        if (middle === undefined || bed.includes(undefined)) return undefined;
        return { x, bottom: Math.min(...bed.map(y => y ?? Infinity)) - 0.35, top: Math.min(max.y, middle + 4.6) };
      });
      if (courses.some(course => !course)) continue;
      for (const course of courses) if (course) {
        meshes.push(masonry(scene, 'Sanctuary terraced wall ' + source.name, stone,
          course.x, course.x + span, min.z, max.z, course.bottom, course.top));
      }
      source.isVisible = false;
      replaced.push(source);
      continue;
    }

    const grade = [min.x, centerX, max.x].flatMap(x => [min.z, centerZ, max.z].map(z => heightAt({ x, z })));
    const lowest = Math.min(...grade.map(y => y ?? Infinity));
    if (grade.includes(undefined) || lowest > min.y - 0.1) continue;
    const bottom = lowest - 0.35;
    const stem = region + ' foundation ' + source.name;
    let base = materials.get(stone);
    if (!base) {
      base = stone.clone('Weathered cliff plinth — ' + stone.name);
      base.albedoColor.scaleInPlace(0.79);
      materials.set(stone, base);
    }

    const course = min.y - Math.min(0.47, (min.y - bottom) / 2);
    meshes.push(masonry(scene, stem, base, min.x, max.x, min.z, max.z, bottom, course + 0.025));
    meshes.push(masonry(scene, stem + ' cap', stone, min.x - 0.07, max.x + 0.07,
      min.z - 0.07, max.z + 0.07, course, min.y + 0.08));

    if (!source.name.startsWith('Stone house')) continue;
    // The authored doors face south. The stair turns east along the contour to meet dry ground.
    const depth = 1.65;
    const stairZ = min.z - depth / 2;
    const startX = centerX + 1.03;
    const endX = centerX + (centerX < 440 ? 5.8 : 8.2);
    const foot = heightAt({ x: endX, z: stairZ });
    if (foot === undefined || foot >= min.y - 0.2) continue;
    const steps = Math.ceil((min.y - foot) / 0.22);
    const tread = (endX - startX) / steps;
    const approach = [masonry(scene, 'Threshold landing', stone, centerX - 1.03, startX, min.z - depth, min.z + 0.05,
      Math.min(bottom, (heightAt({ x: centerX, z: min.z - depth }) ?? bottom) - 0.25), min.y)];
    for (let step = 0; step < steps; step++) {
      const x = startX + step * tread;
      const top = min.y + (foot - min.y) * (step + 1) / steps;
      const hinge = Math.min(...[x, x + tread].flatMap(a => [min.z - depth, min.z].map(z => heightAt({ x: a, z }) ?? bottom)));
      approach.push(masonry(scene, 'Stair tread', stone, x, x + tread,
        min.z - depth, min.z, Math.min(top - 0.15, hinge - 0.14), top));
    }
    const stairs = Mesh.MergeMeshes(approach, true);
    if (stairs) {
      stairs.name = 'Hilltown door steps ' + source.name;
      stairs.isPickable = false;
      stairs.receiveShadows = true;
      meshes.push(stairs);
    }
  }
  return { meshes, replaced };
}
