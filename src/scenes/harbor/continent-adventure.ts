import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Culling/Octrees/octreeSceneComponent';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import '@babylonjs/core/Rendering/outlineRenderer';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { continentEncounters, continentOpponent, continentVictoryReward, fieldCreatures, millPracticeBeetle, mineralBeetleOpenSeconds } from '../../data/world/continent-encounters';
import { FIELD_ARMOR, fieldVictoryLoot, firstFieldAcquisition, isFieldArmorId, type FieldArmorId, type FieldVictoryLoot } from '../../data/world/continent-loot';
import type { RoStatKey } from '../../data/stats/types';
import type { ContinentGrowthHud } from '../../ui/continent-controls';
import { growthPanel, practiceHints, resourceNames, skillHint } from './adventure-growth-hud';
import { normalizeAdventureGrowth, readAdventureGrowth, type AdventureGrowth } from './adventure-growth';
import { harborCreatures, harborHeroes } from '../../data/world/harbor-assets';
import { MILL_ATTACKS } from '../../data/world/mill-attacks';
import { soundEngine } from '../../audio/roSoundEngine';
import { loadAnimatedModel, type HarborModel } from './animated-model';
import {
  HARBOR_CLASSES, activeHarborCharacter, createHarborCharacterStore, harborProgress,
  type HarborCharacter, type HarborJob,
} from './character-profile';
import { createMillCombat, millCombatStats, type MillCombatEvent, type MillCombatPhase, type MillCombatPositions, type MillCombatStats } from './mill-combat';
import { MOVE_SPEED, type GroundPoint } from './movement';

export const CONTINENT_ROSTER_KEY = 'runehaven.p1-continent.roster';
const loadRadiusM = 68, unloadRadiusM = 88, searchRadiusM = 33, respawnSeconds = 25;
const companionCombatGapM = 2.45, companionBodyClearanceM = 1.95;
const approachStallSeconds = 1.5;
const distance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const otherGear = (gear: HarborCharacter['gear']) => gear === 'primary' ? 'alternate' : 'primary';
type GearStats = Pick<MillCombatStats, 'effectiveAgi' | 'basicIntervalMs'>;
type FieldGearItem = {
  id: FieldArmorId;
  name: string;
  owned: boolean;
  equipped: boolean;
  materialName: string;
  materialCount: number;
  craftCost: number;
  comparison: string;
};

function compareFieldGear(current: MillCombatStats, replacement: MillCombatStats) {
  const changes: string[] = [];
  for (const stat of Object.keys(current.attributes) as RoStatKey[]) {
    const delta = replacement.attributes[stat] - current.attributes[stat];
    if (delta) changes.push(stat.toUpperCase() + ' ' + (delta > 0 ? '+' : '') + delta);
  }
  const comparisons = [
    { label: '生命', current: current.maxHp, replacement: replacement.maxHp, unit: '' },
    { label: '普攻', current: current.basicDamage, replacement: replacement.basicDamage, unit: '' },
    { label: '主技能傷害', current: current.skillDamage, replacement: replacement.skillDamage, unit: '' },
    { label: '普攻間隔', current: current.basicIntervalMs / 1000, replacement: replacement.basicIntervalMs / 1000, unit: ' 秒' },
    { label: '施放時間', current: current.windupMs / 1000, replacement: replacement.windupMs / 1000, unit: ' 秒' },
    { label: '物理減傷', current: (current.physicalReductionBp ?? 0) / 100,
      replacement: (replacement.physicalReductionBp ?? 0) / 100, unit: '%' },
  ];
  for (const row of comparisons) {
    if (row.current !== row.replacement) {
      changes.push(row.label + ' ' + row.current + row.unit + ' → ' + row.replacement + row.unit);
    }
  }
  return changes.join(' · ') || '戰鬥數值相同';
}

export interface ContinentHudState {
  growth?: ContinentGrowthHud;
  job: HarborJob;
  level: number;
  hp: number;
  maxHp: number;
  xp?: number;
  nextLevelXp?: number;
  target?: { name: string; hp: number; maxHp: number; effect?: string; windup?: string };
  skillLabel: string;
  skillReady?: boolean;
  skillHint?: string;
  notice?: string;
  showingReceipt?: boolean;
  promoteNewWeapon?: boolean;
  canEquip?: boolean;
  canClaim?: boolean;
  equipped?: string;
  equipTarget?: string;
  equipComparison?: { current: GearStats; replacement: GearStats };
  fieldGear?: { equipped: string; canChange: boolean; items: readonly FieldGearItem[] };
}

interface AdventureWorld {
  scene: Scene;
  shadows: ShadowGenerator;
  player: TransformNode;
  playerPosition(): GroundPoint;
  heightAt(point: GroundPoint): number;
  clearPath?(from: GroundPoint, to: GroundPoint): boolean;
  walkTo(point: GroundPoint): boolean | void;
  walkFlank?(side: GroundPoint, rear: GroundPoint): void;
  present(state: ContinentHudState): void;
  onEnemyClaimed?(id: string): boolean;
  onMeleeEngaged?(opponent: GroundPoint): void;
  onCombatNumber?(point: Vector3, amount: number, kind: 'damage' | 'received' | 'heal'): void;
}

interface EnemyActor {
  readonly data: typeof continentEncounters[number];
  readonly root: TransformNode;
  readonly model: HarborModel;
  readonly hitbox: AbstractMesh;
  readonly wanderTo: GroundPoint;
  respawnAt: number;
}

export function createContinentAdventure(
  world: AdventureWorld,
  store = createHarborCharacterStore(undefined, CONTINENT_ROSTER_KEY),
) {
  const { scene, shadows, player } = world;
  const residents = new Map<number, EnemyActor>();
  const pending = new Set<number>();
  const failed = new Set<number>();
  const unloadedRespawns = new Map<number, number>();
  const concurrentFieldLoads = 2;
  let character: HarborCharacter | undefined;
  let stats: ReturnType<typeof millCombatStats> | undefined;
  let equipComparison: ContinentHudState['equipComparison'];
  let fieldItems: FieldGearItem[] = [];
  let growth: AdventureGrowth;
  let panel: ContinentGrowthHud;
  let slottedSkill: string | undefined;
  let defaultSkill: string | undefined;
  let encounterId: string | undefined;
  let encounterLoot: FieldVictoryLoot | undefined;
  let playerMoving = false;
  let hero: HarborModel | undefined;
  let companion: HarborModel | undefined;
  let closed = false;
  let saving = false;
  let writable = true;
  let selected: EnemyActor | undefined;
  let combat: ReturnType<typeof createMillCombat> | undefined;
  let approach: { stopRange: number; lastPosition: GroundPoint; lastProgressAt: number; deadline: number } | undefined;
  let elapsed = 0;
  let scanAt = 0;
  let presentAt = 0;
  let notice = '過橋後，磨坊小徑有石臼甲蟲。點怪物或按「鎖定」選定目標。';
  let changeId = 0;
  let receipt: { text: string; until: number; newWeapon?: boolean } | undefined;
  const companionRoot = new TransformNode('Continent skeleton companion', scene);
  const blocked = (from: GroundPoint, to: GroundPoint) => world.clearPath?.(from, to) === false;

  function markerMaterial(name: string, color: string, alpha = 1) {
    const material = new StandardMaterial(name, scene);
    material.disableLighting = true;
    material.emissiveColor = Color3.FromHexString(color);
    material.alpha = alpha;
    material.backFaceCulling = false;
    return material;
  }

  const targetRing = CreateTorus('Field enemy selection', { diameter: 1.55, thickness: 0.065, tessellation: 24 }, scene);
  const targetMaterial = markerMaterial('Target amber', '#ffd46b');
  targetRing.material = targetMaterial;
  const normalTarget = Color3.FromHexString('#ffd46b');
  const exposedTarget = Color3.FromHexString('#71f79b');
  const rearSpot = CreateTorus('Backstab position', { diameter: 0.95, thickness: 0.13, tessellation: 32 }, scene);
  const rearMaterial = markerMaterial('Backstab blue', '#49baff');
  rearSpot.material = rearMaterial;
  const warningDisc = new Mesh('Field enemy warning', scene);
  const discMaterial = markerMaterial('Incoming attack warning', '#e2512e', 0.45);
  warningDisc.material = discMaterial;
  const frostMaterial = markerMaterial('Frost lunge warning', '#3e38c9', 0.62);
  const warningLane = new Mesh('Frost strike lane', scene);
  warningLane.material = frostMaterial;
  const bolt = CreateSphere('Field skill projectile', { diameter: 0.26, segments: 8 }, scene);
  const boltMaterial = markerMaterial('Field skill glow', '#9bd95a');
  bolt.material = boltMaterial;
  const indicators = [targetRing, rearSpot, warningDisc, bolt, warningLane];
  for (const mesh of indicators) {
    mesh.isPickable = false;
    mesh.setEnabled(false);
  }
  let projectile: { start: Vector3; end: Vector3; until: number; duration: number } | undefined;

  let windingMeshes: AbstractMesh[] = [];
  const windupRim = Color3.FromHexString('#ffc56e');
  const frostRim = Color3.FromHexString('#acf2ff');

  function clearWarning() {
    for (const mesh of windingMeshes) mesh.renderOutline = false;
    windingMeshes = [];
    warningDisc.setEnabled(false);
    warningLane.setEnabled(false);
  }

  function showWarningDisc(center: GroundPoint, radius: number) {
    // Sample the same walkable surface as the actors, including both sides of a sloping road.
    const sectors = 32;
    const rings = Math.ceil(radius / 0.4);
    const positions = [0, world.heightAt(center) + 0.09, 0];
    const indices: number[] = [];
    for (let ring = 1; ring <= rings; ring++) {
      const reach = radius * ring / rings;
      const first = 1 + (ring - 1) * sectors;
      for (let sector = 0; sector < sectors; sector++) {
        const angle = 2 * Math.PI * sector / sectors;
        const x = Math.cos(angle) * reach;
        const z = Math.sin(angle) * reach;
        positions.push(x, world.heightAt({ x: center.x + x, z: center.z + z }) + 0.09, z);
        const a = first + sector;
        const b = first + (sector + 1) % sectors;
        if (ring === 1) indices.push(0, b, a);
        else indices.push(a - sectors, b, a, a - sectors, b - sectors, b);
      }
    }
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.applyToMesh(warningDisc);
    warningDisc.position.set(center.x, 0, center.z);
    warningDisc.setEnabled(true);
  }

  function showWarningLane(center: GroundPoint, forward: GroundPoint, length: number, radius: number) {
    const rows = Math.ceil(length / 0.3);
    const columns = Math.ceil(2 * radius / 0.3);
    const positions: number[] = [];
    const indices: number[] = [];
    for (let row = 0; row <= rows; row++) {
      const depth = length * row / rows;
      for (let column = 0; column <= columns; column++) {
        const side = 2 * radius * column / columns - radius;
        const x = center.x + forward.x * depth + forward.z * side;
        const z = center.z + forward.z * depth - forward.x * side;
        positions.push(x - center.x, world.heightAt({ x, z }) + 0.19, z - center.z);
        if (row === rows || column === columns) continue;
        const index = row * (columns + 1) + column;
        const nextRow = index + columns + 1;
        indices.push(index, nextRow, index + 1, nextRow, nextRow + 1, index + 1);
      }
    }
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.applyToMesh(warningLane);
    warningLane.position.set(center.x, 0, center.z);
    warningLane.setEnabled(true);
  }

  function register(meshes: readonly AbstractMesh[]) {
    // Actor meshes load after the view has built its static octree.
    scene.selectionOctree?.dynamicContent.push(...meshes);
  }
  register(indicators);

  function unregister(meshes: readonly AbstractMesh[]) {
    const dynamic = scene.selectionOctree?.dynamicContent;
    if (!dynamic) return;
    for (const mesh of meshes) {
      const index = dynamic.indexOf(mesh);
      if (index >= 0) dynamic.splice(index, 1);
    }
  }

  const positionAt = (root: TransformNode, at: GroundPoint, offset = 0) => {
    root.position.set(at.x, world.heightAt(at) + offset, at.z);
  };

  async function loadResident(index: number) {
    if (closed || residents.has(index) || pending.has(index) || failed.has(index)) return;
    const data = continentEncounters[index];
    const species = fieldCreatures[data.species];
    pending.add(index);
    const root = new TransformNode(data.name ?? species.name, scene);
    positionAt(root, data);
    root.rotation.y = Math.PI;
    try {
      const model = await loadAnimatedModel(scene, species.url, root, shadows);
      if (closed || distance(world.playerPosition(), data) > unloadRadiusM) {
        model.dispose(); root.dispose(); return;
      }
      model.root.scaling.setAll(species.scale);
      const hitbox = CreateBox('Select ' + root.name, { width: 1.45, depth: 1.65, height: species.height }, scene);
      hitbox.parent = root;
      hitbox.position.y = species.height * 0.5;
      hitbox.visibility = 0;
      const { offset } = species.wander;
      const outward = { x: data.x + offset.x, z: data.z + offset.z };
      const wanderTo = blocked(data, outward) ? data : outward;
      register(root.getChildMeshes());
      residents.set(index, { data, root, model, hitbox, wanderTo, respawnAt: 0 });
    } catch {
      if (!closed) {
        failed.add(index);
        notice = '附近的怪物模型載入失敗。重新開啟頁面可重試。';
      }
      root.dispose();
    } finally {
      pending.delete(index);
    }
  }

  function removeResident(index: number, enemy: EnemyActor) {
    if (enemy.respawnAt && !closed) unloadedRespawns.set(index, enemy.respawnAt);
    unregister(enemy.root.getChildMeshes());
    enemy.model.dispose();
    enemy.root.dispose();
    residents.delete(index);
  }

  function nextResidents(position: GroundPoint) {
    const candidates: { index: number; gap: number }[] = [];
    for (const [index, territory] of continentEncounters.entries()) {
      if (residents.has(index) || pending.has(index) || failed.has(index)) continue;
      const gap = distance(position, territory);
      if (gap >= loadRadiusM) continue;
      const respawnAt = unloadedRespawns.get(index);
      if (respawnAt !== undefined) {
        if (elapsed < respawnAt || gap <= 4) continue;
        unloadedRespawns.delete(index);
      }
      candidates.push({ index, gap });
    }
    return candidates.sort((a, b) => a.gap - b.gap).slice(0, Math.max(0, concurrentFieldLoads - pending.size));
  }

  function scan() {
    const position = world.playerPosition();
    for (const [index, resident] of residents) {
      const gap = distance(position, resident.data);
      if (gap > unloadRadiusM && resident !== selected) removeResident(index, resident);
      else if (resident.respawnAt && elapsed >= resident.respawnAt && gap > 4) {
        resident.respawnAt = 0;
        positionAt(resident.root, resident.data);
        resident.root.setEnabled(true);
      }
    }
    for (const { index } of nextResidents(position)) void loadResident(index);
  }

  function updateCharacter(saved: HarborCharacter) {
    character = saved;
    growth = normalizeAdventureGrowth(saved.job, saved.growth);
    const view = readAdventureGrowth(saved.job, growth);
    const build = { baseLevel: view.baseLevel, jobLevel: view.jobLevel, stats: growth.stats, learnedSkills: growth.learnedSkills };
    const current = millCombatStats(saved, build);
    defaultSkill = saved.adventureSkill ?? growth.learnedSkills[0];
    slottedSkill = defaultSkill;
    panel = growthPanel(saved.job, view, slottedSkill);
    stats = current;
    equipComparison = saved.wins > 0 ? {
      current,
      replacement: millCombatStats({ ...saved, gear: otherGear(saved.gear) }, build),
    } : undefined;
    const inventory = saved.fieldInventory;
    fieldItems = [];
    if (inventory) {
      for (const id of Object.keys(inventory.items).filter(isFieldArmorId)) {
        const stock = inventory.items[id]!;
        const gear = FIELD_ARMOR[id];
        const replacement = millCombatStats({ ...saved, fieldInventory: { ...inventory, equipped: id } }, build);
        fieldItems.push({ id, name: gear.name, owned: stock.owned, equipped: inventory.equipped === id,
          materialName: gear.material, materialCount: stock.materials, craftCost: gear.cost,
          comparison: compareFieldGear(current, replacement) });
      }
    }
    return current;
  }

  function showState() {
    if (!character || !stats) return;
    const current = combat?.read();
    const { xp, level } = harborProgress(character.wins);
    const inCombat = current?.phase === 'fighting' || current?.phase === 'victory' || !!approach;
    const at = selected && combat ? positions(selected) : undefined;
    const primary = combat?.skillStatus(MILL_ATTACKS[character.job].key, at);
    const secondary = slottedSkill && combat ? combat.skillStatus(slottedSkill, at) : undefined;
    const resourceKind = current?.resourceKind;
    const resource = current?.phase === 'fighting' && resourceKind && current.resource !== undefined ?
      (resourceNames[resourceKind] ?? resourceKind) + ' ' + current.resource + ' / ' + current.resourceMax : undefined;
    const secondaryResource = current?.secondaryMax ? ' · ' + (character.job === 'paladin' ? '聖能' : '連擊點') +
      ' ' + current.secondary + ' / ' + current.secondaryMax : '';
    const opponent = selected ? continentOpponent(selected.data) : undefined;
    const practiceOpponent = practiceTarget(current?.phase);
    const flank = slottedSkill === 'backstab' && secondary?.reason === 'rear' && !!(current?.warning || current?.shellOpen) && !!world.walkFlank;
    const effect = current?.phase === 'fighting' ? current.targetEffect : undefined;
    world.present({
      job: character.job, level, xp,
      nextLevelXp: level === 1 ? 100 : level === 2 ? 300 : undefined,
      growth: { ...panel, canEdit: writable && !inCombat && !saving, inCombat,
        resourceLabel: resource ? resource + secondaryResource : undefined,
        secondaryReady: current?.phase === 'fighting' && !!secondary?.ready,
        canFlank: flank,
        practiceTarget: practiceOpponent?.root.name,
        secondaryHint: flank ? '按一次繞到藍圈，就位後再按背刺' : practiceOpponent && slottedSkill ? practiceHints[slottedSkill]
          : current && secondary && !secondary.ready ? skillHint(secondary, character.job, current) : undefined },
      hp: current?.playerHp ?? stats.maxHp, maxHp: stats.maxHp,
      target: selected && opponent ? {
        name: selected.root.name + (current?.phase === 'fighting' && current.shellOpen !== undefined
          ? current.shellOpen ? ' · 開殼，趁現在反擊' : ' · 閉殼減傷' : ''),
        hp: current?.enemyHp ?? opponent.enemyMaxHp, maxHp: opponent.enemyMaxHp,
        windup: current?.phase === 'fighting' && current.warning
          ? (current.warning.lane ? '霜刺，向側面閃避' : selected.data.species === 'briarback' ? '低頭衝頂，離開橘圈' : '蓄力，離開橘圈')
          : undefined,
        effect: effect ? (effect.kind === 'dot' ? '腐蝕詛咒' : '根鬚定身') + ' · ' + (Math.ceil(effect.remainingMs / 100) / 10).toFixed(1) + ' 秒' : undefined,
      } : undefined,
      skillLabel: skillName(MILL_ATTACKS[character.job].key),
      skillReady: current?.phase === 'fighting' && primary?.ready,
      skillHint: current?.phase === 'fighting' && primary ? skillHint(primary, character.job, current) : undefined,
      canClaim: current?.phase === 'victory' && !saving && writable,
      canEquip: character.wins > 0 && !saving && writable && !inCombat,
      equipped: HARBOR_CLASSES[character.job].equipment[character.gear].zh,
      equipTarget: HARBOR_CLASSES[character.job].equipment[otherGear(character.gear)].zh,
      equipComparison,
      fieldGear: fieldItems.length ? {
        equipped: fieldItems.find(item => item.equipped)?.name ?? '未穿戴野外護甲',
        canChange: writable && !inCombat && !saving, items: fieldItems,
      } : undefined,
      notice,
      showingReceipt: !!receipt && notice === receipt.text,
      promoteNewWeapon: receipt?.newWeapon === true && notice === receipt.text,
    });
  }

  function resetBattle() {
    const enemy = selected;
    if (enemy && !enemy.respawnAt) {
      if (combat?.read().phase === 'victory') enemy.respawnAt = elapsed + respawnSeconds;
      positionAt(enemy.root, enemy.data);
      enemy.model.cancelAction();
      enemy.model.move(false);
    }
    combat = undefined;
    encounterId = undefined;
    encounterLoot = undefined;
    if (panel && slottedSkill !== defaultSkill) selectCombatSlot(defaultSkill);
    companionRoot.setEnabled(false);
    selected = undefined;
    stopApproach();
    clearWarning();
    targetRing.setEnabled(false);
    rearSpot.setEnabled(false);
    bolt.setEnabled(false);
    projectile = undefined;
  }

  function selectEnemy(enemy: EnemyActor) {
    const phase = combat?.read().phase;
    if (!character || !stats || saving || phase === 'victory' || enemy.respawnAt) return false;
    if (phase === 'fighting' && selected !== enemy) {
      notice = '仍在交戰。擊敗目前目標或拉開距離後，才能鎖定其他怪物。';
      showState();
      return true;
    }
    if (distance(world.playerPosition(), enemy.root.position) > unloadRadiusM) {
      notice = '目標太遠。沿道路靠近後再鎖定。';
      showState();
      return true;
    }
    if (selected !== enemy || phase === 'defeat' || phase === 'retreated') {
      resetBattle();
      selected = enemy;
      enemy.model.move(false);
      combat = createMillCombat(stats, continentOpponent(enemy.data));
      notice = '已選定' + enemy.root.name + '。按「攻擊」接近並開戰。';
    }
    targetRing.setEnabled(true);
    showState();
    return true;
  }

  function nearest() {
    const from = world.playerPosition();
    let result: EnemyActor | undefined;
    let closest = searchRadiusM;
    for (const enemy of residents.values()) {
      const gap = distance(from, enemy.root.position);
      if (enemy.respawnAt || gap >= closest) continue;
      // The first quarry is visible across the bridge from the gate. Traversing the bridge requires the road route.
      if (enemy.data !== continentEncounters[0] && blocked(from, enemy.root.position)) continue;
      closest = gap;
      result = enemy;
    }
    if (result) return selectEnemy(result);
    const closestSite = continentEncounters.reduce((a, b) => distance(from, a) <= distance(from, b) ? a : b);
    const bearing = Math.atan2(closestSite.x - from.x, closestSite.z - from.z);
    const direction = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][(Math.round(bearing / (Math.PI / 4)) + 8) % 8];
    const gap = Math.round(distance(from, closestSite));
    notice = gap < 6 ? '附近暫時沒有可鎖定的怪物。沿路探索，稍後再回來。'
      : `附近沒有可鎖定的怪物。${direction}方約 ${gap} 公尺是${fieldCreatures[closestSite.species].name}活動區。`;
    showState();
    return false;
  }

  function practiceTarget(phase: MillCombatPhase | undefined) {
    if (!slottedSkill || saving || approach) return;
    if (phase === 'fighting' || phase === 'victory') return;
    const resident = residents.get(continentEncounters.indexOf(millPracticeBeetle));
    if (resident && !resident.respawnAt && distance(world.playerPosition(), resident.root.position) < loadRadiusM) return resident;
  }

  function practice() {
    const opponent = practiceTarget(combat?.read().phase);
    if (opponent && selectEnemy(opponent)) begin();
  }

  function positions(enemy: EnemyActor): MillCombatPositions {
    const from = world.playerPosition();
    const companionPosition = companionRoot.position;
    const companionGap = distance(companionPosition, enemy.root.position);
    return {
      player: from, enemy: enemy.root.position,
      playerMoving, enemyFacing: { x: Math.sin(enemy.root.rotation.y), z: Math.cos(enemy.root.rotation.y) },
      companion: companion && companionGap >= companionBodyClearanceM && companionGap <= (stats?.petRange ?? 0) &&
        !blocked(companionPosition, enemy.root.position) ? companionPosition : undefined,
      lineOfSight: !blocked(from, enemy.root.position),
    };
  }

  function aim(root: TransformNode, at: GroundPoint) {
    root.rotation.y = Math.atan2(at.x - root.position.x, at.z - root.position.z);
  }

  function dispatch(events: readonly MillCombatEvent[], enemy: EnemyActor) {
    if (!character) return;
    const job = character.job;
    const ranged = MILL_ATTACKS[job].ranged;
    let finishingHit: string | undefined;
    for (const event of events) {
      switch (event.type) {
        case 'basic-start':
        case 'player-start': {
          aim(player, enemy.root.position);
          hero?.act('Action', 14_000 / (30 * Math.max(220, event.windupMs)));
          if (ranged && !(event.type === 'player-start' && event.selfTarget)) {
            const start = player.position.add(new Vector3(0, 1.2, 0));
            const end = enemy.root.position.add(new Vector3(0, 0.75, 0));
            const duration = Math.max(0.12, event.windupMs / 1000);
            boltMaterial.emissiveColor = Color3.FromHexString(job === 'druid' ? '#a4e35c' : '#c4b0fa');
            projectile = { start, end, duration, until: elapsed + duration };
            bolt.setEnabled(true);
            soundEngine.playCastStart();
          }
          break;
        }
        case 'basic-hit':
        case 'player-hit':
        case 'pet-hit':
          world.onCombatNumber?.(enemy.root.position.add(new Vector3(0, fieldCreatures[enemy.data.species].height + 0.2, 0)), event.amount, 'damage');
          finishingHit = event.type === 'player-hit' ? skillName(event.skillKey) + '命中，造成 ' + event.amount + ' 傷害，' : undefined;
          const state = combat?.read();
          if (!state?.warning && !state?.shellOpen) enemy.model.act('Hit');
          if (event.type === 'pet-hit') {
            aim(companionRoot, enemy.root.position);
            companion?.act('Action');
          }
          notice = `${event.type === 'pet-hit' ? '骷髏攻擊' : event.type === 'player-hit' ? skillName(event.skillKey) : '普攻'}命中，造成 ${event.amount} 傷害`;
          if (combat?.read().shellOpen === false) notice += '（礦殼減傷）';
          soundEngine.playHitNormal();
          break;
        case 'enemy-warn': {
          clearWarning();
          windingMeshes = enemy.model.root.getChildMeshes().filter(mesh => mesh.getTotalVertices() > 0);
          for (const mesh of windingMeshes) {
            mesh.outlineColor.copyFrom(event.lane ? frostRim : windupRim);
            mesh.outlineWidth = 0.035;
            mesh.renderOutline = true;
          }
          enemy.model.move(false);
          aim(enemy.root, world.playerPosition());
          const contactSeconds = enemy.data.species === 'mineralBeetle' ? mineralBeetleOpenSeconds : 14 / 30;
          enemy.model.act('Action', contactSeconds * 1000 / event.remainingMs);
          if (event.lane) {
            const { forward, length } = event.lane;
            showWarningLane(event.center, forward, length, event.radius);
            notice = '霜脊長喙鷺準備霜刺。向側邊跨出藍色直線！';
          } else {
            const mineral = enemy.data.species === 'mineralBeetle';
            discMaterial.emissiveColor = Color3.FromHexString(mineral ? '#f57529' : '#e2512e');
            discMaterial.alpha = mineral ? 0.68 : 0.45;
            showWarningDisc(event.center, event.radius);
            notice = mineral ? enemy.root.name + '蓄力震地。離開橘圈，目標環轉綠後反擊！' :
              enemy.root.name + '準備攻擊。移出橘色區域！';
          }
          break;
        }
        case 'player-heal':
        case 'player-effect':
          if (event.type === 'player-heal') world.onCombatNumber?.(player.position.add(new Vector3(0, 1.9, 0)), event.amount, 'heal');
          notice = skillName(event.skillKey) + (event.type === 'player-heal' ? '恢復生命。' : '已生效。');
          break;
        case 'enemy-cancelled':
          clearWarning();
          enemy.model.cancelAction();
          break;
        case 'enemy-interrupt':
          clearWarning();
          enemy.model.cancelAction();
          notice = skillName(event.skillKey) + '打斷了目標。';
          break;
        case 'enemy-hit':
          world.onCombatNumber?.(player.position.add(new Vector3(0, 1.9, 0)), event.amount, 'received');
          clearWarning();
          if (!hero?.playingAction) hero?.act('Hit');
          notice = `受到 ${event.amount} 傷害`;
          soundEngine.playHitNormal();
          break;
        case 'enemy-dodge':
          clearWarning();
          notice = combat?.read().shellOpen ? '閃避成功。礦殼露出破綻，現在反擊！' : '閃避成功';
          break;
        case 'player-miss':
        case 'basic-miss':
          notice = '攻擊落空，確認距離與視線。';
          break;
        case 'victory':
          enemy.root.setEnabled(false);
          targetRing.setEnabled(false);
          clearWarning();
          if (writable) {
            const reward = continentVictoryReward(enemy.data);
            notice = `${finishingHit ?? ''}擊敗${enemy.root.name}。可領取 Base ${reward.baseXp}、Job ${reward.jobXp} 經驗。`;
          }
          else {
            enemy.respawnAt = elapsed + respawnSeconds;
            resetBattle();
            notice = '戰鬥勝利。此分頁目前唯讀，本場未存入獎勵。';
          }
          break;
        case 'retreated':
        case 'defeat':
          notice = event.type === 'defeat' ? '遭擊倒，生命已恢復。可以再挑戰。' : '已脫離戰鬥。';
          resetBattle();
          break;
      }
    }
    if (events.length) showState();
  }

  function stopApproach() {
    if (!approach) return;
    approach = undefined;
    world.walkTo(world.playerPosition());
  }

  function cannotApproach(enemy: EnemyActor) {
    stopApproach();
    notice = `無法接近${enemy.root.name}。請沿道路或從另一側靠近。`;
    showState();
  }

  function begin(useLegalRange = false) {
    if (!selected || !combat || !stats) return;
    const current = combat.read();
    if (current.phase !== 'ready' && current.phase !== 'fighting') return;
    const at = positions(selected);
    const gap = distance(at.player, at.enemy);
    // A dagger tip reaches 0.88 m in front of the actor. Walk to the body
    // on an opening attack order when terrain permits; combat range is unchanged.
    const stepIn = !useLegalRange && current.phase === 'ready' && character?.job === 'assassin';
    const stopRange = stepIn ? Math.min(stats.basicRange, fieldCreatures[selected.data.species].daggerContactM) : stats.basicRange;
    if (at.lineOfSight && gap <= stopRange) {
      stopApproach();
      if (current.phase === 'ready') {
        const nonce = crypto.getRandomValues(new Uint32Array(4));
        encounterId = character!.wins + ':' + nonce.join('-');
        encounterLoot = fieldVictoryLoot(selected.data, nonce[0]);
        combat.engage();
        if (gap <= 3) world.onMeleeEngaged?.(at.enemy);
        notice = '已開戰，範圍內會自動普攻。';
      }
    } else if (!approach) {
      // Route to the quarry itself when the direct shortcut cuts across an obstacle or water.
      const standOff = stepIn ? stopRange - 0.08 : stopRange * 0.72;
      const stop = Math.max(0, 1 - standOff / Math.max(gap, 0.01));
      const near = { x: at.player.x + (at.enemy.x - at.player.x) * stop,
        z: at.player.z + (at.enemy.z - at.player.z) * stop };
      const direct = at.lineOfSight && !blocked(near, at.enemy);
      if ((!direct || world.walkTo(near) === false) && world.walkTo(at.enemy) === false) {
        if (at.lineOfSight && gap <= stats.basicRange) return begin(true);
        cannotApproach(selected);
        return;
      }
      approach = { stopRange, lastPosition: { x: at.player.x, z: at.player.z }, lastProgressAt: elapsed,
        deadline: elapsed + Math.max(10, gap * 2 / MOVE_SPEED + 5) };
      notice = '接近' + selected.root.name + '。';
    }
    showState();
  }

  function moveActor(root: TransformNode, model: HarborModel, toward: GroundPoint, seconds: number, speed: number, stopGap: number) {
    const gap = distance(root.position, toward);
    const stride = Math.min(Math.max(0, gap - stopGap), speed * seconds);
    if (stride < 0.01) { model.move(false); return; }
    const goal = { x: root.position.x + (toward.x - root.position.x) * stride / gap,
      z: root.position.z + (toward.z - root.position.z) * stride / gap };
    if (blocked(root.position, goal)) { model.move(false); return; }
    aim(root, toward);
    positionAt(root, goal);
    model.move(true);
  }

  function companionFlank(enemy: GroundPoint, owner: GroundPoint) {
    const towardOwner = Math.atan2(owner.z - enemy.z, owner.x - enemy.x);
    const occupiedAngle = Math.atan2(companionRoot.position.z - enemy.z, companionRoot.position.x - enemy.x);
    // Favor the side already occupied by the companion so it does not cut across the creature when its owner turns.
    const side = Math.sin(occupiedAngle - towardOwner) < 0 ? -0.62 : 0.62;
    for (const angle of [towardOwner + side, towardOwner - side, towardOwner]) {
      const change = Math.atan2(Math.sin(angle - occupiedAngle), Math.cos(angle - occupiedAngle));
      const bearing = occupiedAngle + Math.max(-0.7, Math.min(0.7, change));
      const flank = { x: enemy.x + Math.cos(bearing) * companionCombatGapM, z: enemy.z + Math.sin(bearing) * companionCombatGapM };
      if (!blocked(enemy, flank)) return flank;
    }
    return companionRoot.position;
  }

  function tick(seconds: number, walking: boolean) {
    if (closed || seconds < 0 || !Number.isFinite(seconds)) return;
    elapsed += seconds;
    playerMoving = walking;
    if (receipt && elapsed >= receipt.until) {
      if (notice === receipt.text) notice = '';
      receipt = undefined;
    }
    hero?.move(walking);
    if (elapsed >= scanAt) { scan(); scanAt = elapsed + 0.8; }
    for (const [index, enemy] of residents) {
      if (enemy === selected || enemy.respawnAt || distance(world.playerPosition(), enemy.data) > 44) continue;
      const { speed, pause, travel } = fieldCreatures[enemy.data.species].wander;
      const phase = (elapsed + index * 0.73) % (2 * (pause + travel));
      const goal = phase >= pause && phase < 2 * pause + travel ? enemy.wanderTo : enemy.data;
      moveActor(enemy.root, enemy.model, goal, seconds, speed, 0);
    }
    companionRoot.setEnabled(combat?.read().companionActive === true);
    if (companion && companionRoot.isEnabled()) {
      if (selected && combat?.read().companionAttacking) {
        const flank = companionFlank(selected.root.position, world.playerPosition());
        moveActor(companionRoot, companion, flank, seconds, 4.6, 0.08);
      } else moveActor(companionRoot, companion, world.playerPosition(), seconds, 4.6, 0.9);
    }
    if (selected && combat && stats) {
      const enemy = selected;
      const current = combat.read();
      const here = world.playerPosition();
      const gap = distance(here, enemy.root.position);
      if (current.phase === 'ready' && gap > unloadRadiusM) {
        resetBattle();
        notice = '目標太遠，已解除鎖定。沿道路靠近後可再鎖定。';
        showState();
      }
      else if (approach) {
        if (gap <= approach.stopRange && !blocked(here, enemy.root.position)) begin();
        else {
          if (distance(here, approach.lastPosition) >= 0.12) {
            approach.lastPosition = { x: here.x, z: here.z };
            approach.lastProgressAt = elapsed;
          }
          if (elapsed - approach.lastProgressAt >= approachStallSeconds || elapsed >= approach.deadline) {
            if (gap <= stats.basicRange && !blocked(here, enemy.root.position)) begin(true);
            else cannotApproach(enemy);
          }
        }
      }
      if (combat?.read().phase === 'fighting') {
        const behavior = continentOpponent(enemy.data);
        if (!current.warning && !current.shellOpen && distance(world.playerPosition(), enemy.data) <= behavior.leashRange) {
          moveActor(enemy.root, enemy.model, world.playerPosition(), seconds,
            fieldCreatures[enemy.data.species].speed * (current.enemyMovementMultiplier ?? 1),
            Math.min(behavior.enemyRange * 0.78, stats.basicRange * 0.86));
        }
        if (distance(world.playerPosition(), enemy.data) > behavior.leashRange + 4) dispatch(combat.retreat(), enemy);
        else {
          const events = combat.step(seconds * 1000, positions(enemy));
          const shellOpen = combat.read().shellOpen;
          if (shellOpen && !current.shellOpen) enemy.model.holdAction(mineralBeetleOpenSeconds);
          if (!shellOpen && current.shellOpen) enemy.model.cancelAction();
          dispatch(events, enemy);
        }
      }
      if (targetRing.isEnabled()) {
        positionAt(targetRing, enemy.root.position, 0.07);
        targetMaterial.emissiveColor.copyFrom(combat?.read().shellOpen ? exposedTarget : normalTarget);
      }
      const markRear = slottedSkill === 'backstab' && combat?.read().phase === 'fighting';
      rearSpot.setEnabled(markRear);
      if (markRear) {
        const yaw = enemy.root.rotation.y;
        positionAt(rearSpot, { x: enemy.root.position.x - 2 * Math.sin(yaw),
          z: enemy.root.position.z - 2 * Math.cos(yaw) }, 0.1);
      }
    }
    if (projectile) {
      const t = Math.max(0, Math.min(1, 1 - (projectile.until - elapsed) / projectile.duration));
      Vector3.LerpToRef(projectile.start, projectile.end, t, bolt.position);
      if (t >= 1) { bolt.setEnabled(false); projectile = undefined; }
    }
    if (elapsed >= presentAt) { presentAt = elapsed + 0.15; showState(); }
  }

  async function select(job: HarborJob) {
    const id = ++changeId;
    const [profile, model] = await Promise.all([
      store.read(), loadAnimatedModel(scene, harborHeroes[job].url, player, shadows, true),
    ]);
    if (closed || id !== changeId) { model.dispose(); return; }
    const exists = profile.roster.characters.some(entry => entry.job === job);
    const next = profile.status === 'ok'
      ? exists ? await store.select(job) : await store.create(job, HARBOR_CLASSES[job].name.zh)
      : profile;
    if (closed || id !== changeId) { model.dispose(); return; }
    const newCompanion = job === 'necromancer' && !companion
      ? await loadAnimatedModel(scene, harborCreatures.minion.url, companionRoot, shadows) : undefined;
    if (closed || id !== changeId) { model.dispose(); newCompanion?.dispose(); return; }
    receipt = undefined;
    resetBattle();
    if (hero) { unregister(hero.root.getChildMeshes()); hero.dispose(); }
    hero = model;
    register(hero.root.getChildMeshes());
    if (job !== 'necromancer' && companion) {
      unregister(companion.root.getChildMeshes());
      companion.dispose();
      companion = undefined;
    }
    if (newCompanion) {
      companion = newCompanion;
      positionAt(companionRoot, { x: world.playerPosition().x - 0.85, z: world.playerPosition().z - 0.5 });
      register(companion.root.getChildMeshes());
    }
    writable = next.status === 'ok';
    const saved: HarborCharacter = next.roster.characters.find(entry => entry.job === job) ??
      { id: job, name: HARBOR_CLASSES[job].name.zh, job, gear: 'primary', wins: 0, ringTier: 0, ringEquipped: false };
    updateCharacter(saved);
    hero.equip(saved.gear);
    if (!writable) notice = '此分頁可遊玩，存檔目前唯讀。請關閉其他六區試玩分頁再重開。';
    else if (slottedSkill && distance(world.playerPosition(), millPracticeBeetle) < loadRadiusM)
      notice = '已裝備' + skillName(slottedSkill) + '。按「前往試招」到磨坊練習。';
    else notice = '過橋後，磨坊小徑有石臼甲蟲。點怪物或按「鎖定」選定目標。';
    showState();
    const [first] = nextResidents(world.playerPosition());
    if (first) await loadResident(first.index);
    scan();
  }

  async function claim() {
    if (!character || !selected || !encounterId || !encounterLoot ||
        combat?.read().phase !== 'victory' || saving || !writable) return;
    saving = true;
    showState();
    const defeated = selected;
    const previous = character;
    const loot = encounterLoot;
    const reward = { ...continentVictoryReward(defeated.data), fieldLoot: loot };
    const oldBase = panel.base.level, oldJob = panel.job.level;
    const oldGrowth = growth;
    const next = await store.claimAdventureVictory(previous.id, previous.wins, reward, encounterId);
    saving = false;
    if (closed || character !== previous || selected !== defeated) return;
    const saved = activeHarborCharacter(next.roster);
    if (next.status === 'ok' && saved) {
      defeated.respawnAt = elapsed + respawnSeconds;
      resetBattle();
      updateCharacter(saved);
      notice = `已領取 Base ${growth.baseXp - oldGrowth.baseXp}、Job ${growth.jobXp - oldGrowth.jobXp} 經驗。`;
      if (panel.base.level > oldBase) notice += ` Base Lv.${panel.base.level}，可分配素質點。`;
      if (panel.job.level > oldJob) notice += ` Job Lv.${panel.job.level}，可學習招式。`;
      if (saved.wins === 1) notice += ' 取得替換武器。';
      const first = firstFieldAcquisition(previous.fieldInventory, loot);
      if (first === 'armor') {
        const item = fieldItems.find(entry => entry.id === loot.armorId);
        if (item) notice += ' 首次取得' + item.name + '。同槽比較 ' + item.comparison + '。';
      } else if (first === 'materials') {
        const item = FIELD_ARMOR[loot.armorId];
        notice += ' 首次取得' + item.material + '，可用來製作' + item.name + '。';
      }
      if (defeated.data.id && world.onEnemyClaimed?.(defeated.data.id)) notice += '礦道救援已回報，手札已更新。';
      receipt = { text: notice, until: elapsed + 7, newWeapon: previous.wins === 0 && saved.wins === 1 };
    } else {
      notice = '存檔尚未完成。請關閉其他試玩分頁後再按「領取戰利品」。';
    }
    showState();
  }

  async function equip() {
    if (!character || !character.wins || saving || approach || !writable || combat?.read().phase === 'fighting' ||
        combat?.read().phase === 'victory') return;
    const previous = character;
    const gear = otherGear(character.gear);
    saving = true;
    const next = await store.equip(gear, character.id);
    saving = false;
    if (closed || character !== previous) return;
    const saved = activeHarborCharacter(next.roster);
    if (next.status === 'ok' && saved) {
      resetBattle();
      const current = updateCharacter(saved);
      hero?.equip(saved.gear);
      notice = '已裝備' + HARBOR_CLASSES[saved.job].equipment[gear].zh + `，普攻間隔 ${(current.basicIntervalMs / 1000).toFixed(2)} 秒。`;
      receipt = { text: notice, until: elapsed + 7 };
    } else {
      notice = '換裝尚未存檔。請關閉其他試玩分頁後重試。';
    }
    showState();
  }

  async function changeFieldGear(id: FieldArmorId, action: 'equip' | 'craft') {
    if (!character || !writable || saving || approach || combat?.read().phase === 'fighting' ||
        combat?.read().phase === 'victory') return;
    const previous = character;
    const item = fieldItems.find(entry => entry.id === id);
    if (!item || (action === 'equip' ? !item.owned || item.equipped : item.owned || item.materialCount < item.craftCost)) return;
    saving = true;
    showState();
    const next = action === 'equip'
      ? await store.equipFieldGear(previous.id, id, previous.fieldInventory?.equipped)
      : await store.craftFieldGear(previous.id, id);
    saving = false;
    if (closed || character !== previous) return;
    const saved = activeHarborCharacter(next.roster);
    if (next.status === 'ok' && saved) {
      resetBattle();
      updateCharacter(saved);
      notice = action === 'equip' ? '已穿上' + item.name + '。' + item.comparison + '。'
        : '已製作' + item.name + '。同槽比較 ' + item.comparison + '。';
      receipt = { text: notice, until: elapsed + 7 };
    } else {
      notice = '護甲變更尚未存檔。請確認目前角色與存檔狀態後重試。';
    }
    showState();
  }

  function skillName(key?: string) {
    return panel?.skills.find(skill => skill.id === key)?.name ?? (character ? MILL_ATTACKS[character.job].name.zh : '技能');
  }

  function selectCombatSlot(key: string | undefined) {
    slottedSkill = key;
    panel = { ...panel, skills: panel.skills.map(skill => ({ ...skill, selected: skill.id === key })) };
  }

  function cycleSkill() {
    if (combat?.read().phase !== 'fighting') return;
    const choices = panel.skills.filter(skill => skill.active);
    if (choices.length < 2) return;
    const index = choices.findIndex(skill => skill.id === slottedSkill);
    selectCombatSlot(choices[(index + 1) % choices.length].id);
    showState();
  }

  async function train(action: { stat: RoStatKey } | { learn: string } | { slot: string }) {
    if (!character || !writable || saving || approach || combat?.read().phase === 'fighting' || combat?.read().phase === 'victory') return;
    if ('slot' in action && action.slot === defaultSkill) return;
    const previous = character;
    saving = true;
    showState();
    const next = 'stat' in action ? await store.allocateStat(previous.id, action.stat, growth)
      : 'learn' in action ? await store.learnSkill(previous.id, action.learn, growth)
      : await store.setAdventureSkill(previous.id, action.slot, growth, previous.adventureSkill);
    saving = false;
    if (closed || character !== previous) return;
    const saved = activeHarborCharacter(next.roster);
    if (next.status === 'ok' && saved) {
      // A selected opponent still holds the combat snapshot from before training.
      resetBattle();
      updateCharacter(saved);
      notice = 'stat' in action ? `${action.stat.toUpperCase()} 已提升至 ${growth.stats[action.stat]}。`
        : 'learn' in action ? '已學會' + skillName(action.learn) + '。' : '已裝備' + skillName(action.slot) + '。';
    } else {
      notice = next.status === 'invalid-input' ? '目前無法使用點數或選擇這項技能。' : '儲存失敗，請重新開啟角色再試。';
    }
    showState();
  }

  function cast(key?: string) {
    if (!character || !selected || !combat || !key || combat.read().phase !== 'fighting') return;
    const at = positions(selected);
    const status = combat.skillStatus(key, at);
    const state = combat.read();
    if (key === 'backstab' && status.reason === 'rear' && (state.warning || state.shellOpen) && world.walkFlank) {
      const yaw = selected.root.rotation.y;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const rear = { x: at.enemy.x - 2 * fx, z: at.enemy.z - 2 * fz };
      const nearSide = (at.player.x - at.enemy.x) * fz - (at.player.z - at.enemy.z) * fx >= 0 ? 1 : -1;
      for (const side of [nearSide, -nearSide]) {
        const via = { x: at.enemy.x + side * 2.2 * fz, z: at.enemy.z - side * 2.2 * fx };
        if (blocked(at.player, via) || blocked(via, rear)) continue;
        world.walkFlank(via, rear);
        notice = '移向背側；就位後按背刺。';
        showState();
        return;
      }
      notice = '兩側都有障礙，先將敵人引到空地。';
      showState();
      return;
    }
    if (status.ready) {
      notice = '施放' + skillName(key) + '。';
      dispatch(combat.attack(at, key), selected);
    } else notice = skillHint(status, character.job, state) ?? '目前無法施放。';
    showState();
  }

  function enemyMesh(mesh: AbstractMesh | null) {
    return mesh ? [...residents.values()].find(enemy => enemy.hitbox === mesh && !enemy.respawnAt && mesh.isEnabled()) : undefined;
  }

  return {
    select, tick, claim, equip, cycleSkill, practice,
    equipFieldGear: (id: FieldArmorId) => changeFieldGear(id, 'equip'),
    craftFieldGear: (id: FieldArmorId) => changeFieldGear(id, 'craft'),
    allocateStat: (stat: RoStatKey) => train({ stat }),
    learnSkill: (key: string) => train({ learn: key }),
    selectSkill: (key: string) => train({ slot: key }),
    castLearnedSkill: () => cast(slottedSkill),
    claimedWins() { return character?.wins ?? 0; },
    target: nearest,
    cancelApproach() {
      if (!approach) return;
      approach = undefined;
      notice = '已停止自動接近。';
      showState();
    },
    isTargetMesh(mesh: AbstractMesh | null) { return !!enemyMesh(mesh); },
    pick(mesh: AbstractMesh | null) {
      const enemy = enemyMesh(mesh);
      return enemy ? selectEnemy(enemy) : false;
    },
    attack() {
      if (!character || saving || combat?.read().phase === 'victory') return;
      if (!selected && !nearest()) return;
      begin();
    },
    skill() {
      if (character) cast(MILL_ATTACKS[character.job].key);
    },
    meshes() {
      return [...(hero?.root.getChildMeshes() ?? []), ...(companion?.root.getChildMeshes() ?? []),
        ...[...residents.values()].flatMap(enemy => enemy.model.root.getChildMeshes())];
    },
    dispose() {
      if (closed) return;
      closed = true;
      void store.close();
      for (const [index, enemy] of residents) removeResident(index, enemy);
      unregister([...indicators, ...(hero?.root.getChildMeshes() ?? []), ...companionRoot.getChildMeshes()]);
      hero?.dispose();
      companion?.dispose();
      companionRoot.dispose();
      for (const mesh of indicators) mesh.dispose();
      for (const material of [targetMaterial, rearMaterial, discMaterial, frostMaterial, boltMaterial]) material.dispose();
    },
  };
}
