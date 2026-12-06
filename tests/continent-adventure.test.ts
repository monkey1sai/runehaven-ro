import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import { afterEach, expect, it, vi } from 'vitest';
import { CLASS_CATALOG } from '../src/config/classes';
import { continentEncounters, continentOpponent, continentVictoryReward, fieldCreatures, millPracticeBeetle, mineralBeetleOpenSeconds } from '../src/data/world/continent-encounters';
import layout from '../src/data/world/world-blockout.json';
import { normalizeAdventureGrowth, readAdventureGrowth } from '../src/scenes/harbor/adventure-growth';
import {
  CONTINENT_ROSTER_KEY, createContinentAdventure, type ContinentHudState,
} from '../src/scenes/harbor/continent-adventure';
import { HARBOR_CLASSES, HARBOR_JOBS, activeHarborCharacter, createHarborCharacterStore } from '../src/scenes/harbor/character-profile';
import { createContinentNavigation } from '../src/scenes/harbor/continent-navigation';
import { continentFootprints, continentSolids } from '../src/scenes/harbor/continent-obstacles';
import { loadContinentPort } from '../src/scenes/harbor/continent-port';
import { loadContinentShipyard } from '../src/scenes/harbor/continent-shipyard';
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

function continentStats(character: Parameters<typeof millCombatStats>[0], savedGrowth?: ReturnType<typeof normalizeAdventureGrowth>) {
  const growth = normalizeAdventureGrowth(character.job, savedGrowth);
  const { baseLevel, jobLevel, stats } = readAdventureGrowth(character.job, growth);
  return millCombatStats(character, { baseLevel, jobLevel, stats, learnedSkills: growth.learnedSkills });
}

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

it('keeps the briarback tell on the slope and readable through allied hits until impact', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const spawn = continentEncounters.find(entry => entry.species === 'briarback')!;
  const position = { x: spawn.x, z: spawn.z - 1 };
  const heightAt = (p: GroundPoint) => 4 + (p.x - spawn.x) * 0.4 + (p.z - spawn.z) * 0.5;
  const opponent = continentOpponent(spawn);
  let hud!: ContinentHudState;
  const store = createHarborCharacterStore(async visit => visit(undefined).result, CONTINENT_ROSTER_KEY);
  const game = createContinentAdventure({
    scene, shadows: {} as ShadowGenerator, player: new TransformNode('Player', scene),
    playerPosition: () => position, heightAt, walkTo: () => {}, present: state => { hud = state; },
  }, store);
  try {
    await game.select('barbarian');
    game.attack();
    game.tick(opponent.firstWarningMs / 1000, false);
    const disc = scene.getMeshByName('Field enemy warning')!;
    expect(disc.isEnabled()).toBe(true);
    const positions = disc.getVerticesData('position')!;
    let reach = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], z = positions[i + 2];
      expect(positions[i + 1] + disc.position.y).toBeCloseTo(heightAt({ x: x + disc.position.x, z: z + disc.position.z }) + 0.09);
      reach = Math.max(reach, Math.hypot(x, z));
    }
    expect(reach).toBeCloseTo(opponent.warningRadius);
    game.skill();
    game.tick(0.6, false);
    expect(hud.target?.windup).toContain('衝頂');
    game.tick(opponent.warningMs / 1000 - 0.6 + 0.01, false);
    expect(disc.isEnabled()).toBe(false);
    expect(hud.target?.windup).toBeUndefined();
  } finally { game.dispose(); await store.close(); scene.dispose(); engine.dispose(); }
});

it('removes the live frost warning when a learned stun cancels the attack', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const territory = continentEncounters.find(entry => entry.species === 'frostHeron')!;
  const opponent = continentOpponent(territory);
  const character = {
    id: 'barbarian', job: 'barbarian', name: '霜脊斥候', gear: 'primary', wins: 7,
    ringTier: 1, ringEquipped: false, adventureSkill: 'control',
    growth: { ...normalizeAdventureGrowth('barbarian', undefined), baseXp: 700, jobXp: 420, learnedSkills: ['control'] },
  };
  const store = createHarborCharacterStore(async visit =>
    visit({ version: 4, activeId: character.id, characters: [character] }).result, CONTINENT_ROSTER_KEY);
  let hud!: ContinentHudState;
  const game = createContinentAdventure({
    scene, shadows: {} as ShadowGenerator, player: new TransformNode('Player', scene),
    playerPosition: () => ({ x: territory.x, z: territory.z - 2 }), heightAt: () => 0,
    walkTo: () => {}, present: state => { hud = state; },
  }, store);
  try {
    await game.select('barbarian');
    expect(hud.growth!.job.level).toBe(5);
    game.attack();
    game.tick(opponent.firstWarningMs / 1000, false);
    const lane = scene.getMeshByName('Frost strike lane')!;
    expect(lane.isEnabled()).toBe(true);
    expect(hud.growth!.skills.find(skill => skill.id === 'control')).toMatchObject({ learned: true, selected: true });
    expect(hud.target?.windup).toContain('向側面閃避');
    expect(hud.growth!.secondaryReady).toBe(true);
    const hp = hud.hp;
    game.castLearnedSkill();
    game.tick(0.2, false);
    expect(lane.isEnabled()).toBe(false);
    expect(hud.target?.windup).toBeUndefined();
    game.tick(opponent.warningMs / 1000, false);
    expect(hud.hp).toBe(hp);
  } finally { game.dispose(); await store.close(); scene.dispose(); engine.dispose(); }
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
    const stats = continentStats({ job: 'barbarian', wins: 0, ringTier: 0, ringEquipped: false });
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

const jobTwoSkill = {
  barbarian: 'smash', paladin: 'verdict', assassin: 'backstab', necromancer: 'corruption', druid: 'roots',
} as const;

it.each(HARBOR_JOBS)('%s earns, allocates and uses growth after reopening the continent save', async job => {
  let encounterRolls = 0;
  const fixedLoot = job === 'barbarian' ? vi.spyOn(crypto, 'getRandomValues').mockImplementation(array => {
    if (array instanceof Uint32Array) {
      array.fill(0);
      array[1] = ++encounterRolls;
    }
    return array;
  }) : undefined;
  vi.stubGlobal('navigator', {
    locks: { async request(name: string, _options: LockOptions, visit: LockGrantedCallback<unknown>) {
      expect(name).toContain(CONTINENT_ROSTER_KEY);
      return visit({} as Lock);
    } },
  });
  let savedRoster: unknown;
  let writes = 0;
  const access: NonNullable<Parameters<typeof createHarborCharacterStore>[0]> = async (visit, writer) => {
    const result = visit(structuredClone(savedRoster));
    if (result.next !== undefined) {
      expect(writer?.aborted).toBe(false);
      savedRoster = structuredClone(result.next);
      writes++;
    }
    return result.result;
  };
  const engine = new NullEngine();
  const first = continentEncounters[0];

  function open(territory = first, spawn = territory) {
    let hud!: ContinentHudState;
    const targetName = territory.name ?? fieldCreatures[territory.species].name;
    let position = { x: spawn.x, z: spawn.z - 4.5 };
    const scene = new Scene(engine);
    const player = new TransformNode('Player', scene);
    const store = createHarborCharacterStore(access, CONTINENT_ROSTER_KEY);
    let blockSidePaths = false;
    const adventure = createContinentAdventure({
      player, scene, shadows: {} as ShadowGenerator,
      playerPosition: () => position, heightAt: () => 0,
      clearPath: (_from, to) => {
        if (!blockSidePaths) return true;
        const target = scene.getTransformNodeByName(targetName)!.position;
        return to.x === target.x && to.z === target.z;
      },
      walkTo: point => { position = point; }, present: state => { hud = state; },
      walkFlank: (_side, rear) => { position = rear; },
    }, store);
    return { adventure, state: () => hud,
      growth: () => hud.growth!,
      async saved() { return activeHarborCharacter((await store.read()).roster)!; },
      targetName,
      targetActor: () => scene.getTransformNodeByName(targetName)!,
      companion: () => scene.getTransformNodeByName('Continent skeleton companion')!,
      playerPosition: () => position,
      moveTo: (point: GroundPoint) => { position = point; },
      obstructFlanks: (blocked: boolean) => { blockSidePaths = blocked; },
      moveSideways: (metres: number) => { position = { ...position, x: position.x + metres }; },
      otherTarget: () => scene.meshes.find(mesh =>
        mesh.name.startsWith('Select ') && mesh.isEnabled() && mesh.parent !== scene.getTransformNodeByName(targetName),
      ) ?? null,
      showingWarning: () => scene.getMeshByName('Field enemy warning')?.isEnabled(),
      async close() {
        adventure.dispose();
        await store.close();
        scene.dispose();
      },
    };
  }

  function startBattle(view: ReturnType<typeof open>) {
    const { adventure, state } = view;
    expect(adventure.target()).toBe(true);
    expect(state().target?.name).toBe(view.targetName);
    adventure.attack();
  }

  function win(view: ReturnType<typeof open>, { evade = false, summon = false, started = false } = {}) {
    const { adventure, state } = view;
    if (!started) startBattle(view);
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
      if (job === 'necromancer' && !petHit) {
        const companion = view.companion();
        const clips = companion.getChildTransformNodes()[0].metadata as { clip: string }[];
        petHit = clips.some(({ clip }) => clip === 'Action');
        if (petHit) {
          const pet = companion.position;
          const enemy = view.targetActor().position;
          const owner = view.playerPosition();
          const petGap = Math.hypot(pet.x - enemy.x, pet.z - enemy.z);
          expect(petGap).toBeGreaterThanOrEqual(1.95);
          expect(petGap).toBeLessThanOrEqual(3);
          const ownerX = owner.x - enemy.x;
          const ownerZ = owner.z - enemy.z;
          const sideDistance = Math.abs(ownerX * (pet.z - enemy.z) - ownerZ * (pet.x - enemy.x)) / Math.hypot(ownerX, ownerZ);
          expect(sideDistance).toBeGreaterThan(0.6);
        }
      }
      if (state().skillReady) adventure.skill();
    }
    expect(state()).toMatchObject({ canClaim: true, target: { name: view.targetName, hp: 0 } });
    if (job === 'necromancer') expect(petHit).toBe(summon);
  }

  function useLearnedSkill(view: ReturnType<typeof open>, key: string) {
    const { adventure, state } = view;
    const skillName = CLASS_CATALOG.jobs[job].kit.find(skill => skill.key === key)!.template.name;
    if (key === 'backstab') {
      for (let frame = 0; frame < 100 && !view.showingWarning(); frame++) adventure.tick(0.05, false);
      expect(view.showingWarning()).toBe(true);
      expect(view.growth().canFlank).toBe(true);
      const before = view.state().target!.hp;
      const front = { ...view.playerPosition() };
      view.obstructFlanks(true);
      adventure.castLearnedSkill();
      expect(view.state().notice).toContain('兩側都有障礙');
      expect(view.playerPosition()).toEqual(front);
      expect(view.state().target!.hp).toBe(before);
      view.obstructFlanks(false);
      adventure.castLearnedSkill();
      expect(view.state().target!.hp).toBe(before);
      expect(view.state().notice).toContain('移向背側');
      adventure.tick(0.15, true);
    }
    for (let frame = 0; frame < 300 && !view.growth().secondaryReady; frame++) {
      adventure.tick(0.05, false);
      if ((key === 'smash' || key === 'verdict') && !view.growth().secondaryReady && state().skillReady) adventure.skill();
    }
    expect(view.growth().secondaryReady,
      `${key}: ${view.growth().secondaryHint}, ${state().target?.hp} HP, ${view.growth().resourceLabel}`).toBe(true);
    if (key === 'verdict') expect(view.growth().resourceLabel).toContain('聖能 3 / 3');
    const beforeCastHp = state().target!.hp;
    adventure.castLearnedSkill();

    if (key === 'roots') {
      const applied = skillName + '已生效。';
      for (let frame = 0; frame < 26 && state().notice !== applied; frame++) adventure.tick(0.05, false);
      expect(state().notice).toBe(applied);
      const enemy = view.targetActor();
      const rooted = enemy.position.clone();
      const owner = view.playerPosition();
      expect(Math.hypot(rooted.x - owner.x, rooted.z - owner.z)).toBeGreaterThan(1.9);
      adventure.tick(0.3, false);
      expect(enemy.position).toEqual(rooted);
    } else if (key !== 'summon') {
      const isSkillHit = () => state().notice?.includes(`${skillName}命中`) === true;
      let skillDamage = state().target!.hp < beforeCastHp && isSkillHit();
      for (let frame = 0; frame < 120 && !skillDamage; frame++) {
        const hp = state().target!.hp;
        adventure.tick(0.05, false);
        skillDamage = state().target!.hp < hp && isSkillHit();
      }
      expect(skillDamage, `${key}: ${beforeCastHp} → ${state().target!.hp} HP, ${state().notice}`).toBe(true);
      if (key === 'verdict' && !state().canClaim) expect(view.growth().resourceLabel).toContain('聖能 0 / 3');
    }
  }

  const secondSkill = jobTwoSkill[job];
  const skillState = (view: ReturnType<typeof open>, key: string) =>
    view.growth().skills.find(skill => skill.id === key);

  let equippedComparison: ContinentHudState['equipComparison'];
  try {
    const starter = open();
    try {
      await starter.adventure.select(job);
      expect(starter.state()).toMatchObject({ job, level: 1, xp: 0 });
      expect(starter.growth()).toMatchObject({ base: { level: 1, xp: 0 }, job: { level: 1, xp: 0 } });
      expect(skillState(starter, secondSkill)).toMatchObject({ learned: false, canLearn: false });
      expect(starter.growth().practiceTarget).toBeUndefined();
      expect(starter.state().equipComparison).toBeUndefined();

      win(starter, { evade: job === 'barbarian' });
      const beforeClaim = writes;
      const beforeClaimRolls = encounterRolls;
      await Promise.all([starter.adventure.claim(), starter.adventure.claim()]);
      expect(writes - beforeClaim).toBe(1);
      expect(encounterRolls).toBe(beforeClaimRolls);
      expect(starter.adventure.claimedWins()).toBe(1);
      expect(starter.state()).toMatchObject({ canEquip: true, promoteNewWeapon: true, equipTarget: HARBOR_CLASSES[job].equipment.alternate.zh });
      expect(starter.growth()).toMatchObject({ base: { level: 2, xp: 0 }, job: { level: 2, xp: 0 } });
      expect((await starter.saved()).growth).toMatchObject({ baseXp: 100, jobXp: 60 });
      if (job === 'barbarian') {
        expect(starter.state().notice).toContain('首次取得石殼短衣');
        expect(starter.state().notice).toContain('VIT +3');
        expect(starter.state().showingReceipt).toBe(true);
        expect(starter.state().fieldGear).toMatchObject({
          equipped: '未穿戴野外護甲', canChange: true,
          items: [{ name: '石殼短衣', equipped: false, owned: true, materialCount: 1 }],
        });
        const before = starter.state().maxHp;
        await starter.adventure.equipFieldGear('shell-coat');
        const after = starter.state().maxHp;
        expect(after).toBeGreaterThan(before);
        expect(starter.state().notice).toContain('生命 ' + before + ' → ' + after);
        expect(starter.state().fieldGear?.equipped).toBe('石殼短衣');
        expect((await starter.saved()).lastAdventureReward).toMatchObject({
          fieldLoot: { armorId: 'shell-coat', materials: 1, directDrop: true },
        });
      }

      // Fresh points and the newly unlocked skill are available, but spending is allowed only out of combat.
      starter.moveTo({ x: first.x, z: first.z - 5 });
      starter.adventure.tick(25.1, false);
      startBattle(starter);
      for (let frame = 0; frame < 30 && !starter.state().skillReady; frame++) starter.adventure.tick(0.1, false);
      expect(starter.state().skillReady).toBe(true);
      expect(starter.growth()).toMatchObject({ inCombat: true, canEdit: false });
      const beforeIllegalEdit = writes;
      await starter.adventure.allocateStat('agi');
      await starter.adventure.learnSkill(secondSkill);
      expect(writes).toBe(beforeIllegalEdit);
      starter.moveTo({ x: first.x, z: first.z - 20 });
      starter.adventure.tick(0.15, true);
      expect(starter.growth().canEdit).toBe(true);

      const unallocated = starter.state().equipComparison!.current;
      const available = starter.growth().statPoints;
      const agi = starter.growth().stats.find(stat => stat.id === 'agi')!;
      expect(agi.cost).toBeGreaterThan(0);
      await starter.adventure.allocateStat('agi');
      expect(starter.growth().statPoints).toBe(available - agi.cost!);
      expect(starter.growth().stats.find(stat => stat.id === 'agi')?.value).toBe(agi.value + 1);
      expect(starter.state().equipComparison!.current.basicIntervalMs).toBeLessThan(unallocated.basicIntervalMs);

      const skillPoints = starter.growth().skillPoints;
      expect(skillState(starter, secondSkill)).toMatchObject({ learned: false, canLearn: true });
      await starter.adventure.learnSkill(secondSkill);
      expect(skillState(starter, secondSkill)).toMatchObject({ learned: true, canLearn: false });
      expect(starter.growth().skillPoints).toBe(skillPoints - 1);
      const trained = await starter.saved();
      const primaryStats = continentStats(trained, trained.growth);
      const alternateStats = continentStats({ ...trained, gear: 'alternate' }, trained.growth);
      expect(alternateStats.basicIntervalMs).toBeLessThan(primaryStats.basicIntervalMs);
      expect(alternateStats.effectiveAgi).toBeGreaterThan(primaryStats.effectiveAgi);
      expect(starter.state().equipComparison).toMatchObject({ current: primaryStats, replacement: alternateStats });

      await starter.adventure.equip();
      expect(starter.state().promoteNewWeapon).toBe(false);
      equippedComparison = { current: alternateStats, replacement: primaryStats };
      expect(starter.state().equipped).toBe(HARBOR_CLASSES[job].equipment.alternate.zh);
      expect(starter.state().equipTarget).toBe(HARBOR_CLASSES[job].equipment.primary.zh);
      expect(starter.state().equipComparison).toMatchObject(equippedComparison);
    } finally { await starter.close(); }

    // A mineral beetle survives the three Holy Strikes needed to power Verdict and provides a real, gated damage window.
    const rematch = job === 'paladin' ? millPracticeBeetle : first;
    const restored = open(rematch, first);
    try {
      await restored.adventure.select(job);
      if (job === 'barbarian') {
        const saved = await restored.saved();
        expect(restored.state().fieldGear?.equipped).toBe('石殼短衣');
        expect(restored.state().maxHp).toBe(continentStats(saved, saved.growth).maxHp);
        expect(restored.state().notice).not.toContain('首次取得石殼短衣');
      }
      expect(restored.state().equipped).toBe(HARBOR_CLASSES[job].equipment.alternate.zh);
      expect(restored.state().equipComparison).toMatchObject(equippedComparison!);
      expect(restored.growth()).toMatchObject({ base: { level: 2, xp: 0 }, job: { level: 2, xp: 0 } });
      expect(skillState(restored, secondSkill)).toMatchObject({ learned: true });
      await restored.adventure.selectSkill(secondSkill);
      expect(skillState(restored, secondSkill)?.selected).toBe(true);
      if (job === 'paladin') {
        restored.adventure.tick(0.2, false);
        expect(restored.growth().practiceTarget).toBe(millPracticeBeetle.name);
        restored.adventure.practice();
        for (let i = 0; i < 12 && !restored.state().skillReady; i++) restored.adventure.tick(0.1, false);
        expect(restored.state().target?.name).toContain(millPracticeBeetle.name);
        expect(restored.growth().secondaryHint).toContain('聖能 0／3');
        restored.adventure.skill();
        for (let i = 0; i < 20 && !restored.state().skillHint?.startsWith('冷卻'); i++) restored.adventure.tick(0.1, false);
        expect(restored.state().skillHint).toMatch(/冷卻 .* 秒/);
        expect(restored.growth().practiceTarget).toBeUndefined();
      } else startBattle(restored);
      useLearnedSkill(restored, secondSkill);
      win(restored, { started: true });
      await restored.adventure.claim();
      expect(restored.adventure.claimedWins()).toBe(2);
      expect(restored.state().promoteNewWeapon).toBe(false);
      if (job === 'barbarian') {
        expect(restored.state().notice).not.toContain('首次取得石殼短衣');
        expect(restored.state().fieldGear?.items[0]).toMatchObject({ owned: true, equipped: true, materialCount: 2 });
        expect((await restored.saved()).lastAdventureReward).toMatchObject({
          wins: 2, fieldLoot: { armorId: 'shell-coat', materials: 1, directDrop: true },
        });
      }
      const reward = continentVictoryReward(rematch);
      expect((await restored.saved()).growth).toMatchObject({ baseXp: 100 + reward.baseXp, jobXp: 60 + reward.jobXp });
      expect(restored.growth()).toMatchObject({ base: { level: 2, xp: 100 }, job: { level: 2, xp: 60 } });
      if (job === 'necromancer') {
        restored.moveTo({ x: first.x, z: first.z - 4.5 });
        restored.adventure.tick(25.1, false);
        win(restored);
        await restored.adventure.claim();
        expect(restored.growth().job.level).toBe(3);
        await restored.adventure.learnSkill('summon');
        expect(skillState(restored, 'summon')).toMatchObject({ learned: true });
      }
    } finally { await restored.close(); }

    if (job === 'necromancer') {
      const summoner = open();
      try {
        await summoner.adventure.select(job);
        expect(skillState(summoner, 'summon')).toMatchObject({ learned: true });
        await summoner.adventure.selectSkill('summon');
        startBattle(summoner);
        useLearnedSkill(summoner, 'summon');
        win(summoner, { started: true, summon: true });
      } finally { await summoner.close(); }
    }
  } finally { engine.dispose(); fixedLoot?.mockRestore(); }
});

it.each([true, false])('steps into dagger contact on open ground and preserves legal attacks on blocked ground (%s)', async reachable => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const heron = continentEncounters.find(entry => entry.id === 'valley-ditch-heron')!;
  let position = { x: heron.x, z: heron.z - 2 };
  const walkTo = vi.fn((point: GroundPoint) => {
    if (reachable) position = { ...point };
    return reachable;
  });
  const engaged = vi.fn();
  const store = createHarborCharacterStore(async visit => visit(undefined).result, CONTINENT_ROSTER_KEY);
  const game = createContinentAdventure({
    scene, shadows: {} as ShadowGenerator, player: new TransformNode('Player', scene),
    playerPosition: () => position, heightAt: () => 0, clearPath: () => true, walkTo,
    onMeleeEngaged: engaged, present() {},
  }, store);
  try {
    await game.select('assassin');
    game.attack();
    game.tick(0.01, false);
    expect(walkTo).toHaveBeenCalled();
    expect(Math.hypot(position.x - heron.x, position.z - heron.z)).toBeCloseTo(reachable ? 1.02 : 2);
    expect(engaged).toHaveBeenCalledOnce();
  } finally { game.dispose(); await store.close(); scene.dispose(); engine.dispose(); }
});

it.each([false, true])('releases a blocked attack order (route accepted: %s)', async routeAccepted => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const walkTo = vi.fn(() => routeAccepted);
  let hud!: ContinentHudState;
  const game = createContinentAdventure({
    scene, shadows: {} as ShadowGenerator, player: new TransformNode('Player', scene),
    playerPosition: () => blockoutStart, heightAt: () => 0, clearPath: () => false,
    walkTo, present: state => { hud = state; },
  }, createHarborCharacterStore(async visit => visit(undefined).result, CONTINENT_ROSTER_KEY));
  try {
    await game.select('barbarian');
    game.attack();
    expect(walkTo).toHaveBeenCalledTimes(1);
    if (routeAccepted) {
      expect(hud.notice).toContain('接近石臼甲蟲');
      game.tick(0.8, false);
      expect(walkTo).toHaveBeenCalledTimes(1);
      game.tick(0.8, false);
      expect(walkTo).toHaveBeenLastCalledWith(blockoutStart);
    }
    expect(hud.notice).toContain('無法接近石臼甲蟲');
    expect(hud.skillReady).toBe(false);
    game.tick(2, false);
    expect(walkTo).toHaveBeenCalledTimes(routeAccepted ? 2 : 1);
  } finally { game.dispose(); scene.dispose(); engine.dispose(); }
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
    const shipyard = await loadContinentShipyard(scene, meshes, load);
    const surface = createContinentSurface(continentFootprints([...continentSolids(meshes), ...shipyard.solids], port.footprints));
    const navigation = createContinentNavigation(surface, port.platforms);
    const unreachable = [];
    for (const [index, enemy] of continentEncounters.entries()) {
      const road = closestBlockoutRoad(enemy);
      let position = index < 3 || enemy === millPracticeBeetle ? blockoutStart : road.center;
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
    const destinations: GroundPoint[] = [];
    let hud!: ContinentHudState;
    const first = continentEncounters[0];
    const adventure = createContinentAdventure({
      scene, player: new TransformNode('Player', scene), shadows: {} as ShadowGenerator,
      playerPosition: () => position, heightAt: navigation.heightAt, clearPath: walkLine,
      walkTo: target => {
        destinations.push(target);
        route = navigation.path(position, target);
        return route.length > 0;
      }, present: state => { hud = state; },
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
      expect(destinations).toHaveLength(2);
      expect(destinations.at(-1)).toEqual(position);
      expect(Math.hypot(position.x - firstActor.position.x, position.z - firstActor.position.z)).toBeLessThanOrEqual(3);

      await adventure.select('necromancer');
      adventure.attack();
      adventure.skill();
      for (let i = 0; i < 100; i++) {
        adventure.tick(1 / 30, false);
        expect(hud.notice).not.toContain('骷髏攻擊');
      }

      // Leave the outer-bank beetle from melee range and follow the actual atlas route before attacking the Briarback.
      const quarry = continentEncounters[2];
      const bank = continentEncounters.find(territory => territory.id === 'outer-bank-beetle')!;
      const meadow = layout.landmarks.find(landmark => landmark.id === 'meadow')!;
      position = { x: bank.x - 1.5, z: bank.z };
      await adventure.select('barbarian');
      route = navigation.path(position, meadow, true);
      for (let i = 0; i < 345; i++) {
        position = navigation.step(position, route, { x: 0, z: 0 }, 1 / 30);
        adventure.tick(1 / 30, true);
      }
      expect(adventure.target()).toBe(true);
      expect(hud.target).toMatchObject({ name: fieldCreatures.briarback.name, hp: quarry.enemyMaxHp });
      expect(hud.skillReady).toBe(false);
      destinations.length = 0;
      adventure.attack();
      expect(route).toHaveLength(1);
      for (let i = 0; i < 180 && !hud.skillReady; i++) {
        position = navigation.step(position, route, { x: 0, z: 0 }, 1 / 30);
        adventure.tick(1 / 30, true);
      }
      expect(hud.skillReady).toBe(true);
      expect(destinations).toHaveLength(2);
      expect(navigation.canTraverse(position, scene.getTransformNodeByName(fieldCreatures.briarback.name)!.position)).toBe(true);
      adventure.tick(1.1, false);
      expect(hud.target?.hp).toBeLessThan(quarry.enemyMaxHp);
    } finally { adventure.dispose(); }
  } finally { scene.dispose(); engine.dispose(); }
}, 60_000);
