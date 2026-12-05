import { readFileSync } from 'node:fs';
import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';

it('keeps solid landmarks out of the path and sightline along both exported roads', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const bytes = readFileSync('public' + layout.source.glb);
    const { meshes } = await ImportMeshAsync(bytes, scene, { pluginExtension: '.glb' });
    const world = new TransformNode('Blockout world', scene);
    world.rotation.y = Math.PI;
    for (const mesh of meshes) {
      if (!mesh.parent) mesh.parent = world;
    }
    const landmarks = new Set(meshes.filter(mesh => {
      for (let parent = mesh.parent; parent; parent = parent.parent) {
        if (parent.name.startsWith('Landmark_')) return true;
      }
      return false;
    }));
    for (const mesh of landmarks) mesh.computeWorldMatrix(true);
    expect(landmarks.size).toBeGreaterThan(250);

    const blocks = (from: Vector3, to: Vector3, throughGate = false) => {
      const hit = scene.pickWithRay(Ray.CreateNewFromTo(from, to), mesh =>
        landmarks.has(mesh) && (!throughGate || mesh.name !== 'Raised gate passage architrave'));
      return hit?.pickedMesh?.name;
    };
    // Reproduce the east shoulder approach where the house used to hide the player.
    const meadowShoulder = new Vector3(-191.5, 9.4, 271.03);
    const afterHouse = new Vector3(-197.5, 9.4, 276.33);
    expect(blocks(meadowShoulder, afterHouse)).toBeUndefined();

    const failures = [];
    for (const [section, points] of Object.entries(layout.sections)) {
      for (const [index, [x, z, , height]] of points.slice(1).entries()) {
        const [previousX, previousZ, , previousHeight] = points[index];
        const from = new Vector3(previousX, previousHeight, previousZ);
        const to = new Vector3(x, height, z);
        const alongGround = new Vector3(to.x - from.x, 0, to.z - from.z);
        const forward = alongGround.normalizeToNew();
        const steps = Math.ceil(alongGround.length());
        for (let index = 0; index <= steps; index++) {
          const foot = Vector3.Lerp(from, to, index / steps);
          const body = foot.add(new Vector3(0, 0.9, 0));
          const nextBody = Vector3.Lerp(from, to, Math.min(index + 1, steps) / steps)
            .add(new Vector3(0, 0.9, 0));
          const obstacle = index < steps ? blocks(body, nextBody) : undefined;
          if (obstacle) failures.push([section, foot.x, foot.z, obstacle]);
          for (const direction of [forward, forward.scale(-1)]) {
            const camera = foot.subtract(direction.scale(14)).add(new Vector3(0, 8.2, 0));
            const ahead = body.add(direction.scale(7.5));
            const obstruction = blocks(camera, ahead, true) || blocks(camera, body, true);
            if (obstruction) failures.push([section, foot.x, foot.z, obstruction]);
          }
        }
      }
    }
    expect(failures.slice(0, 8), `${failures.length} obstructed samples`).toEqual([]);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}, 15000);
