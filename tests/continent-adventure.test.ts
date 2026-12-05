import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { afterEach, expect, it, vi } from 'vitest';
import { continentEncounters, continentOpponent, fieldCreatures, mineralBeetleOpenSeconds } from '../src/data/world/continent-encounters';
import layout from '../src/data/world/world-blockout.json';
import {
  CONTINENT_ROSTER_KEY, createContinentAdventure, type ContinentHudState,
} from '../src/scenes/harbor/continent-adventure';
import { HARBOR_CLASSES, HARBOR_JOBS, createHarborCharacterStore } from '../src/scenes/harbor/character-profile';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { continentFootprints, continentSolids } from '../src/scenes/harbor/continent-obstacles';
import { loadContinentPort } from '../src/scenes/harbor/continent-port';
import { continentHeightAt, createContinentSurface } from '../src/scenes/harbor/continent-surface';
import { millCombatStats } from '../src/scenes/harbor/mill-combat';
import type { GroundPoint } from '../src/scenes/harbor/movement';
import { blockoutStart, closestBlockoutRoad } from '../src/scenes/harbor/world-blockout-navigation';

vi.mock('../src/scenes/harbor/animated-model', () => ({
  async loadAnimatedModel(scene: Scene, url: string, parent: TransformNode) {
    const root = new TransformNode(url, scene);
    root.parent = parent;
    const events: { clip: string; value?: number }[] = [];
    root.metadata = events;
    return { root, equip() {}, move() {}, act(clip: string, value?: number) { events.push({ clip, value }); },
      holdAction(value: number) { events.push({ clip: 'Hold', value }); },
      cancelAction() { events.push({ clip: 'Cancel' }); }, dispose() { root.dispose(); } };
  },
}));

afterEach(() => vi.unstubAllGlobals());

it('drapes the exact frost strike footprint continuously along and across a slope', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const territory = continentEncounters.find(entry => entry.species === 'frostHeron')!;
  const opponent = continentOpponent(territory);
  const position = { x: territory.x, z: territory.z - 1 };
  const heightAt = ({ x, z }: { x: number; z: number }) => 12 + (x - territory.x) * 0.4 + (z - territory.z) * 0.55;
  const game = createContinentAdventure({
    scene, shadows: {} as ShadowGenerator, player: new TransformNode('Player', scene),
    playerPosition: () => position, heightAt, walkTo: () => {}, present: () => {},
  }, createHarborCharacterStore(async visit => visit(undefined).result, CONTINENT_ROSTER_KEY));
  try {
    await game.select('barbarian');
    const lane = scene.getMeshByName('Frost strike lane')!;
    expect(lane.isEnabled()).toBe(false);
    game.attack();
    game.tick(opponent.firstWarningMs / 1000, false);
    expect(lane.isEnabled()).toBe(true);
    expect(lane.isPickable).toBe(false);
    const vertices = lane.getVerticesData('position')!;
    const xs = [], zs = [];
    for (let i = 0; i < vertices.length; i += 3) {
      const [x, y, z] = [vertices[i], vertices[i + 1], vertices[i + 2]];
      expect(y).toBeCloseTo(heightAt({ x: x + lane.position.x, z: z + lane.position.z }) + 0.19, 4);
      xs.push(x);
      zs.push(z);
    }
    expect(Math.min(...xs)).toBeCloseTo(-opponent.warningRadius);
    expect(Math.max(...xs)).toBeCloseTo(opponent.warningRadius);
    expect(Math.min(...zs)).toBeCloseTo(-opponent.laneLength!);
    expect(Math.max(...zs)).toBeCloseTo(0);
    let footprintArea = 0;
    const indices = lane.getIndices()!;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
      footprintArea += Math.abs((xs[b] - xs[a]) * (zs[c] - zs[a]) - (xs[c] - xs[a]) * (zs[b] - zs[a])) / 2;
    }
    expect(footprintArea).toBeCloseTo(opponent.laneLength! * opponent.warningRadius * 2);
    game.tick(opponent.warningMs / 1000 + 0.01, false);
    expect(lane.isEnabled()).toBe(false);
  } finally { game.dispose(); scene.dispose(); engine.dispose(); }
});

it('aligns the mineral beetle Action tell, held shell pose and full-damage recovery window', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const territory = continentEncounters.find(entry => entry.species === 'mineralBeetle')!;
  const opponent = continentOpponent(territory);
  let position = { x: territory.x, z: territory.z - 2.1 };
  let hud!: ContinentHudState;
  const game = createContinentAdventure({
    scene, shadows: {} as ShadowGenerator, player: new TransformNode('Player', scene),
    playerPosition: () => position, heightAt: () => 0, walkTo: point => { position = point; },
    present: state => { hud = state; },
  }, createHarborCharacterStore(async visit => visit(undefined).result, CONTINENT_ROSTER_KEY));
  try {
    await game.select('barbarian');
    const actor = scene.getTransformNodeByName(territory.name ?? fieldCreatures[territory.species].name)!;
    const clips = actor.getChildTransformNodes()[0].metadata as { clip: string; value?: number }[];
    game.attack();
    game.tick(opponent.firstWarningMs / 1000, false);
    expect(clips.at(-1)).toEqual({ clip: 'Action', value: mineralBeetleOpenSeconds * 1000 / opponent.warningMs });
    position = { x: actor.position.x, z: actor.position.z - opponent.warningRadius - 0.2 };
    game.tick((opponent.warningMs - 10) / 1000, false);
    expect(clips.at(-1)?.clip).toBe('Action');
    game.tick(0.01, false);
    expect(clips.at(-1)).toEqual({ clip: 'Hold', value: mineralBeetleOpenSeconds });
    const anchored = actor.position.clone();
    position = { x: actor.position.x, z: actor.position.z - 2.1 };
    const previous = hud.target!.hp;
    const stats = millCombatStats({ job: 'barbarian', wins: 0, ringTier: 0, ringEquipped: false });
    game.skill();
    game.tick(stats.windupMs / 1000, true);
    expect(previous - hud.target!.hp).toBe(stats.skillDamage);
    expect(clips.at(-1)?.clip).toBe('Hold');
    expect(actor.position).toEqual(anchored);
    game.tick((opponent.shell!.recoveryMs - stats.windupMs - 10) / 1000, false);
    expect(clips.at(-1)?.clip).toBe('Hold');
    game.tick(0.01, false);
    expect(clips.at(-1)?.clip).toBe('Cancel');
  } finally { game.dispose(); scene.dispose(); engine.dispose(); }
});

it('plays, claims once, upgrades, reopens and wins again for each profession in the isolated continent roster', async () => {
  vi.stubGlobal('navigator', {
    locks: { async request(name: string, _options: LockOptions, visit: LockGrantedCallback<unknown>) {
      expect(name).toContain(CONTINENT_ROSTER_KEY);
      return visit({} as Lock);
    } },
  });
  const saves = new Map<string, unknown>();
  const access: NonNullable<Parameters<typeof createHarborCharacterStore>[0]> = async (visit, writer) => {
    const result = visit(structuredClone(saves.get(CONTINENT_ROSTER_KEY)));
    if (result.next !== undefined) {
      expect(writer?.aborted).toBe(false);
      saves.set(CONTINENT_ROSTER_KEY, structuredClone(result.next));
    }
    return result.result;
  };
  const engine = new NullEngine();
  const first = continentEncounters[0];

  function open() {
    let hud!: ContinentHudState;
    let position = { x: first.x, z: first.z - 4.5 };
    const scene = new Scene(engine);
    const player = new TransformNode('Player', scene);
    const store = createHarborCharacterStore(access, CONTINENT_ROSTER_KEY);
    const adventure = createContinentAdventure({
      player, scene, shadows: {} as ShadowGenerator,
      playerPosition: () => position, heightAt: () => 0, clearPath: () => true,
      walkTo: point => { position = point; }, present: state => { hud = state; },
    }, store);
    return { adventure, state: () => hud,
      moveSideways: (metres: number) => { position = { ...position, x: position.x + metres }; },
      otherTarget: () => scene.getMeshByName('Select 潮灣鷺'),
      showingWarning: () => scene.getMeshByName('Field enemy warning')?.isEnabled(),
      async close() {
      adventure.dispose();
      await store.close();
      scene.dispose();
    } };
  }

  function win(view: ReturnType<typeof open>, evade = false) {
    const { adventure, state } = view;
    expect(adventure.target()).toBe(true);
    expect(state().target?.name).toBe('石臼甲蟲');
    adventure.attack();
    if (evade) {
      const hp = state().hp;
      for (let frame = 0; frame < 50 && !state().notice?.includes('準備攻擊'); frame++) adventure.tick(0.1, false);
      expect(state().notice).toContain('準備攻擊');
      view.moveSideways(2.4);
      for (let frame = 0; frame < 25 && state().notice !== '閃避成功'; frame++) adventure.tick(0.1, true);
      expect(state()).toMatchObject({ notice: '閃避成功', hp });
      view.moveSideways(-2.4);
      for (let frame = 0; frame < 90 && state().hp === hp; frame++) adventure.tick(0.1, false);
      const wounded = state().hp;
      expect(wounded).toBeLessThan(hp);
      for (let frame = 0; frame < 90 && !view.showingWarning(); frame++) adventure.tick(0.1, false);
      expect(view.showingWarning()).toBe(true);
      expect(adventure.isTargetMesh(view.otherTarget())).toBe(true);
      expect(adventure.pick(view.otherTarget())).toBe(true);
      expect(state()).toMatchObject({ hp: wounded, target: { name: '石臼甲蟲' } });
      expect(view.showingWarning()).toBe(true);
    }
    let petHit = false;
    for (let frame = 0; frame < 550 && !state().canClaim; frame++) {
      adventure.tick(0.1, false);
      if (state().notice?.includes('骷髏攻擊')) petHit = true;
      if (state().skillReady) adventure.skill();
    }
    expect(state()).toMatchObject({ canClaim: true, target: { name: '石臼甲蟲', hp: 0 } });
    if (state().job === 'necromancer') expect(petHit).toBe(true);
  }

  try {
    for (const job of HARBOR_JOBS) {
      const base = { job, wins: 1, ringTier: 1, ringEquipped: false } as const;
      const primaryStats = millCombatStats(base);
      const alternateStats = millCombatStats({ ...base, gear: 'alternate' });
      expect(alternateStats.basicIntervalMs).toBeLessThan(primaryStats.basicIntervalMs);
      expect(alternateStats.effectiveAgi).toBeGreaterThan(primaryStats.effectiveAgi);
      const starter = open();
      try {
        await starter.adventure.select(job);
        expect(starter.state()).toMatchObject({ job, level: 1, xp: 0 });
        expect(starter.state().equipComparison).toBeUndefined();
        win(starter, job === 'barbarian');
        await Promise.all([starter.adventure.claim(), starter.adventure.claim()]);
        expect(starter.adventure.claimedWins()).toBe(1);
        expect(starter.state()).toMatchObject({ level: 2, xp: 100, canEquip: true });
        expect(starter.state().equipTarget).toBe(HARBOR_CLASSES[job].equipment.alternate.zh);
        expect(starter.state().equipComparison).toEqual({ current: primaryStats, replacement: alternateStats });
        await starter.adventure.equip();
        expect(starter.state().equipped).toBe(HARBOR_CLASSES[job].equipment.alternate.zh);
        expect(starter.state().equipTarget).toBe(HARBOR_CLASSES[job].equipment.primary.zh);
        expect(starter.state().equipComparison).toEqual({ current: alternateStats, replacement: primaryStats });
        expect(starter.state().notice).toContain(`${(alternateStats.basicIntervalMs / 1000).toFixed(2)} 秒`);
      } finally { await starter.close(); }

      const restored = open();
      try {
        await restored.adventure.select(job);
        expect(restored.state()).toMatchObject({ level: 2, xp: 100, equipped: HARBOR_CLASSES[job].equipment.alternate.zh });
        expect(restored.state().equipComparison).toEqual({ current: alternateStats, replacement: primaryStats });
        win(restored);
        await restored.adventure.claim();
        expect(restored.adventure.claimedWins()).toBe(2);
        expect(restored.state().xp).toBe(200);
      } finally { await restored.close(); }
    }
  } finally { engine.dispose(); }
});

it('places every encounter within walking and melee range from the shipped road network', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const load = (url: string, target: Scene) => ImportMeshAsync(
    readFileSync(url.startsWith('/assets_raw/') ? url.slice(1) : 'public' + url),
    target, { pluginExtension: '.glb' },
  );
  try {
    const { meshes } = await load(layout.source.glb, scene);
    const root = new TransformNode('Blockout world', scene);
    root.rotation.y = Math.PI;
    for (const mesh of meshes) if (!mesh.parent) mesh.parent = root;
    const port = await loadContinentPort(scene, meshes, continentHeightAt, load);
    const surface = createContinentSurface(continentFootprints(continentSolids(meshes), port.footprints));
    const navigation = createContinentNavigation(surface, port.platforms);
    const unreachable = [];
    for (const [index, enemy] of continentEncounters.entries()) {
      const road = closestBlockoutRoad(enemy);
      let position = index < 3 ? blockoutStart : road.center;
      const route = navigation.path(position, enemy);
      for (let i = 0; route.length && i < 6000; i++) {
        position = navigation.step(position, route, { x: 0, z: 0 }, 1 / 30);
      }
      if (Math.hypot(enemy.x - position.x, enemy.z - position.z) > 1.5 ||
        Math.abs(navigation.heightAt(position) - navigation.heightAt(enemy)) > 0.85) unreachable.push({ index, enemy, position });
    }
    expect(unreachable).toEqual([]);

    function walkLine(from: GroundPoint, to: GroundPoint) {
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z)));
      let previous = from;
      for (let i = 1; i <= steps; i++) {
        const point = { x: from.x + (to.x - from.x) * i / steps, z: from.z + (to.z - from.z) * i / steps };
        const next = navigation.step(previous, [point], { x: 0, z: 0 }, 1);
        if (Math.hypot(next.x - point.x, next.z - point.z) > 0.01) return false;
        previous = next;
      }
      return true;
    }

    let position = blockoutStart;
    let route: GroundPoint[] = [];
    let hud!: ContinentHudState;
    const first = continentEncounters[0];
    const adventure = createContinentAdventure({
      scene, player: new TransformNode('Player', scene), shadows: {} as ShadowGenerator,
      playerPosition: () => position, heightAt: navigation.heightAt, clearPath: walkLine,
      walkTo: target => { route = navigation.path(position, target); }, present: state => { hud = state; },
    }, createHarborCharacterStore(async visit => visit(undefined).result, CONTINENT_ROSTER_KEY));
    try {
      await adventure.select('barbarian');
      expect(walkLine(position, first), 'the shortcut cuts across a bridge approach').toBe(false);
      let firstActor = scene.getTransformNodeByName(fieldCreatures.beetle.name)!;
      let wandered = false;
      for (let i = 0; i < 70; i++) {
        adventure.tick(0.1, false);
        wandered ||= Math.hypot(firstActor.position.x - first.x, firstActor.position.z - first.z) >= 1;
      }
      expect(wandered).toBe(true);
      expect(hud).toMatchObject({ hp: hud.maxHp, skillReady: false });
      for (const territory of continentEncounters.slice(1, 3)) {
        const species = fieldCreatures[territory.species];
        position = closestBlockoutRoad(territory).center;
        await Promise.resolve();
        const actor = scene.getTransformNodeByName(species.name)!;
        let travel = 0;
        for (let i = 0; i < 140; i++) {
          adventure.tick(0.1, false);
          travel = Math.max(travel, Math.hypot(actor.position.x - territory.x, actor.position.z - territory.z));
          expect(actor.position.y).toBeCloseTo(navigation.heightAt(actor.position));
        }
        expect(travel, species.name).toBeGreaterThan(1);
        expect(travel, species.name).toBeLessThan(3);
      }
      position = blockoutStart;
      const farTarget = scene.getMeshByName('Select 潮灣鷺');
      expect(Math.hypot(continentEncounters[1].x - position.x, continentEncounters[1].z - position.z)).toBeGreaterThan(33);
      expect(adventure.pick(farTarget)).toBe(true);
      adventure.tick(0.15, false);
      expect(hud.target?.name).toBe(fieldCreatures.heron.name);
      const farFromGate = { x: 116, z: 54 };
      position = farFromGate;
      adventure.tick(0.15, false);
      expect(hud.target).toBeUndefined();
      expect(hud.notice).toContain('已解除鎖定');
      position = blockoutStart;
      adventure.tick(1, false);
      await Promise.resolve();
      firstActor = scene.getTransformNodeByName(fieldCreatures.beetle.name)!;
      expect(adventure.target()).toBe(true);
      expect(hud.target?.name).toBe(fieldCreatures.beetle.name);
      adventure.attack();
      for (let i = 0; i < 450 && !hud.skillReady; i++) {
        position = navigation.step(position, route, { x: 0, z: 0 }, 1 / 30);
        adventure.tick(1 / 30, true);
      }
      expect(hud.skillReady).toBe(true);
      expect(Math.hypot(position.x - firstActor.position.x, position.z - firstActor.position.z)).toBeLessThanOrEqual(3);

      await adventure.select('necromancer');
      adventure.attack();
      adventure.skill();
      const skeleton = scene.getTransformNodeByName('Continent skeleton companion')!;
      const { petDamage, basicDamage } = millCombatStats({ job: 'necromancer', wins: 0, ringTier: 0, ringEquipped: false });
      let hit = false;
      for (let i = 0; i < 100 && !hit; i++) {
        const previousHp = hud.target!.hp;
        adventure.tick(1 / 30, false);
        const lost = previousHp - hud.target!.hp;
        hit = lost === petDamage || lost === petDamage + basicDamage;
      }
      expect(hit, JSON.stringify({ position, enemy: firstActor.position, skeleton: skeleton.position, hud,
        companionClear: walkLine(skeleton.position, firstActor.position) })).toBe(true);
      const petGap = Math.hypot(skeleton.position.x - firstActor.position.x, skeleton.position.z - firstActor.position.z);
      expect(petGap).toBeGreaterThanOrEqual(1.95);
      expect(petGap).toBeLessThanOrEqual(3);
      const ownerX = position.x - firstActor.position.x, ownerZ = position.z - firstActor.position.z;
      const sideDistance = Math.abs(ownerX * (skeleton.position.z - firstActor.position.z) -
        ownerZ * (skeleton.position.x - firstActor.position.x)) / Math.hypot(ownerX, ownerZ);
      expect(sideDistance).toBeGreaterThan(0.6);
    } finally { adventure.dispose(); }
  } finally { scene.dispose(); engine.dispose(); }
}, 60_000);
