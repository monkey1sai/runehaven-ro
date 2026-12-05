import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { expect, it } from 'vitest';
import { continentEncounters, continentOpponent, continentVictoryReward, fieldCreatures, millPracticeBeetle } from '../src/data/world/continent-encounters';
import layout from '../src/data/world/world-blockout.json';
import { awardAdventureExperience, normalizeAdventureGrowth, readAdventureGrowth } from '../src/scenes/harbor/adventure-growth';
import { HARBOR_JOBS } from '../src/scenes/harbor/character-profile';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { continentFootprints, continentSolids } from '../src/scenes/harbor/continent-obstacles';
import { loadContinentPort } from '../src/scenes/harbor/continent-port';
import { loadContinentShipyard } from '../src/scenes/harbor/continent-shipyard';
import { continentHeightAt, createContinentSurface } from '../src/scenes/harbor/continent-surface';
import { createMillCombat, millCombatStats } from '../src/scenes/harbor/mill-combat';
import { MOVE_SPEED, type GroundPoint } from '../src/scenes/harbor/movement';
import { closestBlockoutRoad } from '../src/scenes/harbor/world-blockout-navigation';

const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const trunk = [...layout.sections.harbor, ...layout.sections.valley.slice(1)].map(([x, z]) => ({ x, z }));
let length = 0;
const trunkSegments = trunk.slice(1).map((end, index) => {
  const start = trunk[index], span = distance(start, end), startM = length;
  length += span;
  return { start, end, startM, span };
});

function roadStation(point: GroundPoint) {
  let nearest = { distanceM: Infinity, stationM: 0 };
  for (const { start, end, span, startM } of trunkSegments) {
    const dx = end.x - start.x, dz = end.z - start.z;
    const fraction = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.z - start.z) * dz) / span ** 2));
    const distanceM = distance(point, { x: start.x + dx * fraction, z: start.z + dz * fraction });
    if (distanceM < nearest.distanceM) nearest = { distanceM, stationM: startM + span * fraction };
  }
  return nearest;
}

const encounters = continentEncounters.map(data => ({ data, ...roadStation(data) }))
  .filter(point => point.distanceM <= 22)
  .sort((a, b) => a.stationM - b.stationM);
const shoreEncounters = encounters.filter(point => point.stationM <= 102 && point.data !== millPracticeBeetle);
const safeHarborEndZ = layout.sections.harbor[4][1];

function verifyPopulation() {
  const stations = [0, ...encounters.map(encounter => encounter.stationM), length];
  const longestGap = Math.max(...stations.slice(1).map((next, index) => next - stations[index]));
  expect(longestGap).toBeLessThan(72);
  const sites = encounters.map(({ data }) => data);
  expect(sites.every(({ z }) => z > safeHarborEndZ)).toBe(true);
  const ids = continentEncounters.flatMap(data => data.id ? [data.id] : []);
  expect(new Set(ids).size).toBe(ids.length);

  // Runtime loads within 68 m and retains residents to 88 m. Walk both ways to
  // include models carried forward on a steady traverse.
  const samples = trunkSegments.flatMap(({ start, end, span, startM }) => {
    const count = Math.ceil(span / MOVE_SPEED);
    return Array.from({ length: count + 1 }, (_, i) => ({
      x: start.x + (end.x - start.x) * i / count,
      z: start.z + (end.z - start.z) * i / count,
      stationM: startM + span * i / count,
    }));
  });
  const peak = [samples, [...samples].reverse()].map(walk => {
    const resident = new Set<typeof continentEncounters[number]>();
    let max = 0;
    for (const point of walk) {
      for (const data of continentEncounters) {
        const gap = distance(point, data);
        if (gap < 68) resident.add(data);
        else if (gap > 88) resident.delete(data);
      }
      max = Math.max(max, resident.size);
    }
    return max;
  });
  expect(Math.max(...peak)).toBeLessThanOrEqual(9);
  return { longestGap, samples, peak };
}

it('places wildlife on dry verges with short walkable detours and limits loaded residents along the trunk', async () => {
  const { longestGap, samples, peak } = verifyPopulation();
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const load = (url: string, target: Scene) => ImportMeshAsync(
      readFileSync(url.startsWith('/assets_raw/') ? url.slice(1) : 'public' + url), target, { pluginExtension: '.glb' },
    );
    const { meshes } = await load(layout.source.glb, scene);
    const root = new TransformNode('Blockout world', scene);
    root.rotation.y = Math.PI;
    for (const mesh of meshes) if (!mesh.parent) mesh.parent = root;
    const port = await loadContinentPort(scene, meshes, continentHeightAt, load);
    const shipyard = await loadContinentShipyard(scene, meshes, load);
    const surface = createContinentSurface(continentFootprints([...continentSolids(meshes), ...shipyard.solids], port.footprints));
    const nav = createContinentNavigation(surface, port.platforms);
    const additions = encounters.filter(({ data }) => data.id);
    expect(additions.length).toBeGreaterThanOrEqual(20);
    for (const { data } of additions) {
      const { offset } = fieldCreatures[data.species].wander;
      const wander = { x: data.x + offset.x, z: data.z + offset.z };
      const road = closestBlockoutRoad(data);
      const endRoad = closestBlockoutRoad(wander);
      expect(road.gap - road.width, data.id).toBeGreaterThanOrEqual(1.3);
      expect(endRoad.gap - endRoad.width, data.id).toBeGreaterThanOrEqual(0.5);
      expect(surface.contains(data) && surface.contains(wander), data.id).toBe(true);
      expect(nav.canTraverse(data, wander) && nav.canTraverse(wander, data), data.id).toBe(true);
      expect(nav.canTraverse(road.center, data) && nav.canTraverse(data, road.center), data.id).toBe(true);
      for (const [from, to] of [[road.center, data], [data, road.center]]) {
        let position: GroundPoint = from;
        const path: GroundPoint[] = [to];
        for (let frame = 0; path.length && frame < 240; frame++) {
          position = nav.step(position, path, { x: 0, z: 0 }, 1 / 30);
        }
        expect(distance(position, to), data.id).toBeLessThan(0.05);
      }
    }
    let lastTargetM = 0, longestWithoutTargetM = 0;
    for (const sample of samples) {
      if (encounters.some(({ data }) => distance(sample, data) < 33 && nav.canTraverse(sample, data))) {
        longestWithoutTargetM = Math.max(longestWithoutTargetM, sample.stationM - lastTargetM);
        lastTargetM = sample.stationM;
      }
    }
    longestWithoutTargetM = Math.max(longestWithoutTargetM, length - lastTargetM);
    expect(longestWithoutTargetM).toBeLessThanOrEqual(18);
    console.info('Gate to river fork', {
      lengthM: Math.round(length), sites: encounters.length, longestGapM: +longestGap.toFixed(1),
      maxGapInTargetableSamplesM: +longestWithoutTargetM.toFixed(1), peakResident: peak,
    });
  } finally {
    scene.dispose();
    engine.dispose();
  }
}, 30_000);

it.each(HARBOR_JOBS)('%s reaches Base 5 through six separate shore fights with starter abilities', job => {
  expect(shoreEncounters).toHaveLength(6);
  let growth = normalizeAdventureGrowth(job, undefined);
  let wins = 0;
  for (const { data } of shoreEncounters) {
    const view = readAdventureGrowth(job, growth);
    const next = millCombatStats({ job, wins, ringTier: 0, ringEquipped: false }, {
      baseLevel: view.baseLevel, jobLevel: view.jobLevel, stats: growth.stats, learnedSkills: growth.learnedSkills,
    });
    const battle = createMillCombat(next, continentOpponent(data));
    const positions = { player: { x: data.x + 1.4, z: data.z }, enemy: data };
    battle.engage();
    for (let step = 0; step < 600 && battle.read().phase === 'fighting'; step++) {
      battle.attack(positions);
      battle.step(100, positions);
    }
    expect(battle.read().phase, data.name ?? data.species).toBe('victory');
    growth = awardAdventureExperience(growth, continentVictoryReward(data));
    wins++;
  }
  expect(growth).toMatchObject({ baseXp: 660, jobXp: 390 });
  expect(readAdventureGrowth(job, growth)).toMatchObject({ baseLevel: 5, jobLevel: 4 });
});
