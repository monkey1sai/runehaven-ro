import { readFileSync } from 'node:fs';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import layout from '../src/data/world/world-blockout.json';
import { loadContinentPort } from '../src/scenes/harbor/continent-port';

it('replaces the harbor placeholders and fits the Blender quay, moving wheel and ferry to the existing route', async () => {
  const engine = new NullEngine({ renderWidth: 1280, renderHeight: 702, textureSize: 512,
    deterministicLockstep: false, lockstepMaxSteps: 4 });
  const scene = new Scene(engine);
  const load = (url: string, parent: Scene) =>
    ImportMeshAsync(readFileSync(url.startsWith('/assets_raw/') ? url.slice(1) : 'public' + url), parent, { pluginExtension: '.glb' });
  try {
    const study = await load(layout.source.glb, scene);
    const world = new TransformNode('Study world', scene);
    world.rotation.y = Math.PI;
    for (const mesh of study.meshes) if (!mesh.parent) mesh.parent = world;
    const bankHeight = ({ x, z }: { x: number; z: number }) => z > 7 && z < 78
      ? 0.027 * x * x - 1.3 + 0.21 * Math.sin(z / 5) : 0.7;
    const port = await loadContinentPort(scene, study.meshes, bankHeight, load);
    expect(scene.getMeshByName('Road_harbor')?.isEnabled()).toBe(false);
    expect(scene.getMeshByName('Road_Junction_0')?.isEnabled()).toBe(false);
    expect(scene.getMeshByName('Road_Junction_1')?.isEnabled()).toBe(false);
    expect(scene.getNodeByName('Landmark_mill')?.getChildMeshes().every(mesh => !mesh.isEnabled())).toBe(true);
    const valley = scene.getMeshByName('Road_valley')!;
    const millRoad = scene.getMeshByName('Road_MillTrack')!;
    const verge = scene.getMeshByName('Mill track gravel verge')!;
    expect(valley.isEnabled()).toBe(true);
    expect(valley.material).toBe(millRoad.material);
    expect(valley.isVerticesDataPresent(VertexBuffer.UVKind)).toBe(true);
    expect(verge.hasVertexAlpha).toBe(true);
    expect(verge.isPickable || port.ground.includes(verge) || port.solids.includes(verge)).toBe(false);
    for (const mesh of [millRoad, valley]) mesh.computeWorldMatrix(true);
    for (const x of [8.65, 12, 15.35]) {
      for (const z of [67.94, 68.06]) {
        const hit = scene.pickWithRay(new Ray(new Vector3(x, 4, z), new Vector3(0, -1, 0)),
          mesh => mesh === millRoad || mesh === valley);
        expect(hit?.pickedPoint?.y, `Road seam at ${x}, ${z}`).toBeCloseTo(0, 1);
      }
    }
    const crowns = scene.meshes.filter(mesh => mesh.name.endsWith('Ash_Crown_Sprigs'));
    expect(crowns.length).toBeGreaterThan(8);
    expect(crowns.every(mesh => !mesh.isPickable && !port.solids.includes(mesh))).toBe(true);
    expect(crowns.every(mesh => port.cameraOccluders.includes(mesh))).toBe(true);
    expect(crowns.every(mesh => port.treeParts.get(mesh)?.some(part => port.solids.includes(part)))).toBe(true);
    expect(new Set(crowns.map(mesh => port.treeParts.get(mesh))).size).toBe(crowns.length);
    expect(port.solids.filter(mesh => mesh.name.endsWith('Ash_Trunk_and_Branches'))).toHaveLength(crowns.length);
    expect(scene.getTransformNodeByName('Mill grain delivery')?.getChildMeshes().length).toBeGreaterThan(0);
    expect(port.groundHeightAt({ x: 1, z: 3 })).toBe(0);
    expect(port.groundHeightAt({ x: 7, z: 3 })).toBeUndefined();
    const sharpen = scene.getAnimationGroupByName('Sharpen')!;
    expect(sharpen.isPlaying).toBe(true);
    expect(sharpen.loopAnimation).toBe(true);
    const worker = scene.getTransformNodeByName('Gate armorer')!;
    const bench = scene.getTransformNodeByName('Gate armorer workbench')!;
    expect(worker.parent).toBe(bench.parent);
    expect(worker.computeWorldMatrix(true).equals(bench.computeWorldMatrix(true))).toBe(true);
    expect(scene.getNodeByName('Sharpening_Blade')).toBeDefined();
    expect(scene.getNodeByName('Armorer_Whetstone')).toBeDefined();

    const wheel = scene.getTransformNodeByName('Mill_Wheel')!;
    wheel.computeWorldMatrix(true);
    expect(wheel.absolutePosition.asArray()).toEqual([expect.closeTo(6.38), expect.closeTo(1.62), expect.closeTo(37.35)]);
    const paddles = wheel.getChildMeshes()[0];
    const before = paddles.computeWorldMatrix(true).clone();
    port.update(1);
    expect(paddles.computeWorldMatrix(true).equals(before)).toBe(false);
    const water = scene.getMeshByName('Harbor_Water')!;
    water.computeWorldMatrix(true);
    const basin = water.getBoundingInfo().boundingBox;
    expect(basin.minimumWorld.asArray()).toEqual([expect.closeTo(-18), expect.closeTo(-0.41), expect.closeTo(-4)]);
    expect(basin.maximumWorld.asArray()).toEqual([expect.closeTo(20), expect.closeTo(-0.41), expect.closeTo(80)]);
    expect(scene.getNodeByName('Route_Ferry')?.getChildMeshes().some(mesh => mesh.isEnabled())).toBe(true);
    for (const name of ['Shore_Grasses', 'Shore_RiverStones']) {
      const dressing = scene.meshes.find(mesh => mesh.name.startsWith(name) && mesh.getTotalVertices() > 0)!;
      expect(dressing.isEnabled()).toBe(true);
      expect(dressing.isPickable).toBe(false);
      expect(port.ground.includes(dressing) || port.solids.includes(dressing)).toBe(false);
      dressing.computeWorldMatrix(true);
      const bounds = dressing.getBoundingInfo().boundingBox;
      expect(bounds.minimumWorld.z).toBeLessThan(30);
      expect(bounds.maximumWorld.z).toBeGreaterThan(47);
    }
    for (const [x, z] of [[-9.6, 1.5], [10.3, -0.9], [9.39, 61.12]]) {
      expect(port.footprints.some(box => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ)).toBe(true);
    }

    for (const mesh of [...port.ground, ...port.solids]) mesh.computeWorldMatrix(true);
    const points = layout.sections.harbor;
    for (let index = 1; index < points.length; index++) {
      const [ax, az] = points[index - 1];
      const [bx, bz] = points[index];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * 4);
      for (let i = 0; i <= steps; i++) {
        const x = ax + (bx - ax) * i / steps;
        const z = az + (bz - az) * i / steps;
        const blocks = port.footprints.filter(box =>
          x >= box.minX - 0.3 && x <= box.maxX + 0.3 && z >= box.minZ - 0.3 && z <= box.maxZ + 0.3);
        expect(blocks, `Collision at ${x} m east, ${z} m north`).toEqual([]);
        if (i % 4 !== 0) continue;
        const body = new Vector3(x, 0.9, z);
        const forward = new Vector3(bx - ax, 0, bz - az).normalize();
        for (const direction of [1, -1]) {
          const camera = body.subtract(forward.scale(14 * direction));
          camera.y = 8.2;
          const shot = scene.pickWithRay(Ray.CreateNewFromTo(camera, body), mesh => port.solids.includes(mesh));
          expect(shot?.hit, `Camera at ${x} m east, ${z} m north: ${shot?.pickedMesh?.name}`).toBe(false);
        }
      }
    }
    const bridge = scene.pickWithRay(new Ray(new Vector3(0, 4, 13), new Vector3(0, -1, 0)), mesh => port.ground.includes(mesh));
    expect(bridge?.pickedMesh?.name).toMatch(/^Road_CedarDeck/);
    expect(bridge?.pickedPoint?.y).toBeCloseTo(0, 1);
    const quay = port.platforms.find(({ id }) => id === 'ferry-loading')!;
    const portDeck = scene.pickWithRay(new Ray(new Vector3(quay.anchor.x, 4, quay.anchor.z), new Vector3(0, -1, 0)),
      mesh => port.ground.includes(mesh));
    expect(portDeck?.pickedPoint?.y).toBeCloseTo(quay.height, 3);
    expect(port.groundHeightAt(quay.anchor)).toBe(quay.height);

    const camera = new FreeCamera('Opening view', new Vector3(0, 8.2, -10), scene);
    camera.fov = 0.84;
    camera.minZ = 0.15;
    camera.maxZ = 700;
    camera.setTarget(new Vector3(0, 0.9, 11.5));
    scene.activeCamera = camera;
    scene.setTransformMatrix(camera.getViewMatrix(), camera.getProjectionMatrix());
    const onOpeningBridge = scene.pick(604, 356, mesh => port.ground.includes(mesh) || port.solids.includes(mesh));
    expect(onOpeningBridge?.pickedMesh?.name).toMatch(/^Road_CedarDeck/);
    expect(onOpeningBridge?.pickedPoint?.asArray()).toEqual([expect.closeTo(-1.147), expect.closeTo(0), expect.closeTo(13.655)]);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
