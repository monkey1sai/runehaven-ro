import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import { CONTINENT_ROADSIDE, MINE_RESCUE } from '../src/data/world/continent-roadside';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { loadContinentRoadsideProps } from '../src/scenes/harbor/continent-roadside-props';
import { createContinentSurface } from '../src/scenes/harbor/continent-surface';
import { closestBlockoutRoad } from '../src/scenes/harbor/world-blockout-navigation';

it('grounds roadside and rescue clues, then walks the rigged mine worker to shelter', async () => {
  const bytes = readFileSync('assets_raw/world/harbor/roadside/roadside-props.glb');
  const workerBytes = readFileSync('assets_raw/world/harbor/roadside/mine-rescue-worker.glb');
  const load = (url: unknown, scene: Scene) => ImportMeshAsync(
    String(url).includes('mine-rescue-worker') ? workerBytes : bytes, scene, { pluginExtension: '.glb' },
  );
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const { heightAt } = createContinentNavigation(createContinentSurface());
  try {
    const art = await loadContinentRoadsideProps(scene, heightAt, load);
    expect(bytes.length).toBeLessThanOrEqual(450 * 1024);
    expect(workerBytes.length).toBeLessThanOrEqual(550 * 1024);
    expect(art.meshes.length).toBeGreaterThanOrEqual(19);
    expect(art.meshes.reduce((total, mesh) => total + mesh.getTotalIndices() / 3, 0)).toBeLessThanOrEqual(13500);
    expect(art.meshes.reduce((total, mesh) => total + mesh.subMeshes.length, 0)).toBeLessThanOrEqual(82);
    const branchIds: Partial<Record<string, readonly [string, string]>> = {
      'meadow-spill': ['meadow-cargo-ribbon', 'meadow-broken-axle'],
      'valley-tracks': ['valley-briarback-sign', 'valley-warning'],
    };
    const sites = CONTINENT_ROADSIDE.filter(event => event.id !== MINE_RESCUE.id).flatMap(event => [
      { id: event.id, point: event.start },
      ...event.choices.map(({ destination }, index) => ({
        id: branchIds[event.id]?.[index], point: destination,
      })),
    ]);
    sites.push(
      { id: 'mine-rescue-start', point: MINE_RESCUE.start },
      { id: 'mine-rescue-worker', point: MINE_RESCUE.worker },
      { id: 'mine-rescue-shelter', point: MINE_RESCUE.shelter },
      { id: undefined, point: MINE_RESCUE.quarry },
    );
    const worker = scene.getTransformNodeByName('Echo Mine rescue worker')!;
    const waiting = scene.getAnimationGroupByName('WaitForRescue')!;
    const walk = scene.getAnimationGroupByName('Walk')!;
    expect(scene.skeletons[0].bones.length).toBeGreaterThanOrEqual(15);
    expect(waiting.isPlaying).toBe(true);
    expect(walk.isPlaying).not.toBe(true);
    expect(art.workerMeshes).toHaveLength(1);
    expect(art.workerMeshes[0].skeleton).toBe(scene.skeletons[0]);
    expect(worker.getChildMeshes()).toContain(art.workerMeshes[0]);
    for (const suffix of ['ribbon', 'waymark-near', 'waymark-far']) {
      const waypoint = scene.getTransformNodeByName('Evidence mine-rescue-' + suffix)!;
      expect(waypoint.position.y).toBeCloseTo(heightAt(waypoint.position) + .025);
      expect(closestBlockoutRoad(waypoint.position).gap).toBeGreaterThan(4);
    }
    for (const { id, point } of sites) {
      if (!id) {
        expect(art.markerFor(point)).toBeUndefined();
        continue;
      }
      const pivot = scene.getTransformNodeByName('Evidence ' + id)!;
      const { x, y, z } = pivot.position;
      expect(Math.hypot(x - point.x, z - point.z), id).toBeLessThan(8);
      expect(y, id).toBeCloseTo(heightAt({ x, z }) + .025);
      const children = pivot.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
      expect(children.length, id).toBeGreaterThan(0);
      for (const mesh of children) {
        expect(mesh.isPickable || mesh.checkCollisions, id).toBe(false);
        mesh.computeWorldMatrix(true);
      }
      const { min, max } = pivot.getHierarchyBoundingVectors(true, node => children.some(mesh => mesh === node));
      const markedMeshes = id === 'mine-rescue-worker'
        ? worker.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0) : children;
      const outlines = markedMeshes.map(mesh => {
        mesh.computeWorldMatrix(true);
        return mesh.getBoundingInfo().boundingBox;
      });
      const marker = art.markerFor({ ...point });
      expect(marker?.x, id).toBeCloseTo((
        Math.min(...outlines.map(bounds => bounds.minimumWorld.x)) +
        Math.max(...outlines.map(bounds => bounds.maximumWorld.x))
      ) / 2);
      expect(marker?.z, id).toBeCloseTo((
        Math.min(...outlines.map(bounds => bounds.minimumWorld.z)) +
        Math.max(...outlines.map(bounds => bounds.maximumWorld.z))
      ) / 2);
      expect(marker?.y, id).toBeCloseTo(Math.max(...outlines.map(bounds => bounds.maximumWorld.y)) + .25);
      expect(Math.hypot(marker!.x - point.x, marker!.z - point.z), id).toBeGreaterThan(2);
      expect(max.y - min.y, id).toBeLessThan(1.7);
      expect(Math.max(max.x - min.x, max.z - min.z), id).toBeLessThan(3.3);
      expect(min.y, id).toBeGreaterThan(y - .28);
      for (const cornerX of [min.x, max.x]) {
        for (const cornerZ of [min.z, max.z]) {
          expect(closestBlockoutRoad({ x: cornerX, z: cornerZ }).gap, id).toBeGreaterThan(3.4);
        }
      }
    }
    const roadsideStart = worker.position.clone();
    art.setRescueWorker(MINE_RESCUE.worker, true);
    expect(worker.position.equalsWithEpsilon(roadsideStart)).toBe(true);
    const middle = { x: 56, z: 704 };
    art.setRescueWorker(middle, true);
    expect(worker.position.x).toBeCloseTo(middle.x);
    expect(worker.position.z).toBeCloseTo(middle.z);
    expect(worker.position.y).toBeCloseTo(heightAt(middle) + .025);
    expect(walk.isPlaying).toBe(true);
    expect(waiting.isPlaying).not.toBe(true);
    art.setRescueWorker(MINE_RESCUE.shelter, false);
    const door = scene.getTransformNodeByName('Evidence mine-rescue-shelter')!;
    expect(Math.hypot(worker.position.x - door.position.x, worker.position.z - door.position.z)).toBeLessThan(1);
    expect(waiting.isPlaying).toBe(true);
    art.dispose();
    expect(art.markerFor(CONTINENT_ROADSIDE[0].start)).toBeUndefined();
    expect(scene.meshes).toHaveLength(0);
    expect(scene.transformNodes).toHaveLength(0);
    expect(scene.animationGroups).toHaveLength(0);
    expect(scene.skeletons).toHaveLength(0);
  } finally {
    engine.dispose();
  }
});
