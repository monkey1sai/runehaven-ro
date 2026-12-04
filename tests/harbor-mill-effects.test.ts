import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { describe, expect, it } from 'vitest';
import { harborMillEffects } from '../src/data/world/harbor-mill-effects';

describe('harbor mill art', () => {
  it.each(Object.entries(harborMillEffects))('loads %s from its Blender source at the game pivot', async (effect, asset) => {
    // A Git LFS pointer is too small to be the editable master.
    expect(readFileSync(asset.source.blend).length).toBeGreaterThan(1024);
    const bytes = new Uint8Array(readFileSync('public' + asset.url));
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const container = await LoadAssetContainerAsync(bytes, scene, { pluginExtension: '.glb' });
      container.addAllToScene();
      const root = container.transformNodes.find(node => node.name === asset.nodes[0])!;
      expect(root).toBeDefined();
      root.computeWorldMatrix(true);
      expect(root.absolutePosition.length()).toBeLessThan(1e-6);
      const meshes = root.getChildMeshes().filter(mesh => mesh.getTotalVertices());
      expect(meshes.map(mesh => mesh.name).sort()).toEqual([...asset.nodes.slice(1)].sort());
      const byName = (name: string) => meshes.find(mesh => mesh.name === name)!;
      const bounds = (name: string) => {
        const mesh = byName(name);
        mesh.computeWorldMatrix(true);
        return mesh.getBoundingInfo().boundingBox;
      };
      if (effect === 'warning') {
        const rim = byName('Warning_Rim');
        rim.computeWorldMatrix(true);
        const points = rim.getVerticesData('position')!;
        const radii = [];
        for (let i = 0; i < points.length; i += 3) {
          const point = Vector3.TransformCoordinates(Vector3.FromArray(points, i), rim.getWorldMatrix());
          radii.push(Math.hypot(point.x, point.z));
          expect(point.y).toBeCloseTo(0.007, 4);
        }
        expect(Math.max(...radii)).toBeCloseTo(1, 5);
        expect(Math.min(...radii)).toBeCloseTo(0.938, 4);
        expect(byName('Warning_Field').material!.needAlphaBlending()).toBe(true);
        expect(byName('Warning_Rim').material!.needAlphaBlending()).toBe(false);
      }
      if (effect === 'axe') {
        expect(bounds('Sweep_Edge').maximumWorld.z).toBeGreaterThan(1.22);
        expect(bounds('Sweep_Edge').minimumWorld.z).toBeGreaterThan(0);
        expect(byName('Sweep_Trail').material!.needAlphaBlending()).toBe(true);
      }
      if (effect === 'spear') {
        expect(bounds('Spear_Blade').maximumWorld.z).toBeCloseTo(0.46, 4);
        expect(bounds('Spear_Blade').minimumWorld.z).toBeCloseTo(-0.30, 4);
        expect(byName('Spear_Trail_L').material!.needAlphaBlending()).toBe(true);
      }
      if (effect === 'ring') {
        expect(bounds('Briar_Circlet').maximumWorld.x).toBeCloseTo(0.0415, 4);
        expect(bounds('Briar_Emerald').minimumWorld.z).toBeGreaterThan(0.035);
      }
      if (effect === 'holyStrike') {
        expect(bounds('Holy_Edge').maximumWorld.z).toBeCloseTo(1.30, 4);
        expect(bounds('Holy_Edge').maximumWorld.y).toBeGreaterThan(0.6);
        expect(bounds('Holy_Seal').maximumWorld.y).toBeLessThan(-0.2);
        expect(byName('Holy_Arc').material!.needAlphaBlending()).toBe(true);
      }
      if (effect === 'pierce') {
        expect(bounds('Pierce_Edge_L').maximumWorld.z).toBeCloseTo(1.28, 4);
        expect(bounds('Pierce_Edge_R').maximumWorld.z).toBeCloseTo(1.17, 4);
        expect(bounds('Pierce_Edge_L').centerWorld.x * bounds('Pierce_Edge_R').centerWorld.x).toBeLessThan(0);
        expect(byName('Pierce_Trail_L').material!.needAlphaBlending()).toBe(true);
      }
      if (effect === 'wrath') {
        expect(bounds('Wrath_Thorn').maximumWorld.z).toBeCloseTo(0.46, 4);
        expect(bounds('Wrath_Leaf_L').minimumWorld.z).toBeCloseTo(-0.35, 4);
        expect(byName('Wrath_Leaf_L').material!.needAlphaBlending()).toBe(true);
      }
    } finally {
      engine.dispose();
    }
  });
});
