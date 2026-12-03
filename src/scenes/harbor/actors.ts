import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { soundEngine } from '../../audio/roSoundEngine';
import { harborCreatures, harborHeroes } from '../../data/world/harbor-assets';
import { loadAnimatedModel, type HarborModel } from './animated-model';
import type { HarborGear, HarborJob } from './character-profile';
import { MOVE_SPEED, type GroundPoint } from './movement';
import { harborClickPath, harborRouteStep } from './route-navigation';

export interface HarborActors {
  showHero(job: HarborJob, gear: HarborGear, preview: boolean): Promise<void>;
  playAction(): void;
  playHit(): void;
  setPanelOpen(open: boolean): void;
}

export const fittingRoom = { x: 2.5, z: -2 };

// The rehearsal animals use the same walkable road and motion clips as the character.
// Damage, rewards and progression are settled by a later combat encounter.
export async function createHarborActors(scene: Scene, player: TransformNode, shadows: ShadowGenerator, cancelMovement: () => void) {
  const stand = new TransformNode('character fitting', scene);
  stand.position.set(fittingRoom.x, 0, fittingRoom.z);
  stand.rotation.y = Math.PI - 0.16;
  const companionMount = new TransformNode('summoned companion', scene);
  const enemyMount = new TransformNode('briarback patrol', scene);
  enemyMount.position.set(12.9, 0, 43);
  const [companion, enemy] = await Promise.all([
    loadAnimatedModel(scene, harborCreatures.minion.url, companionMount, shadows),
    loadAnimatedModel(scene, harborCreatures.enemy.url, enemyMount, shadows),
  ]);
  companion.setVisible(false);
  let companionVisible = false;
  let current: HarborModel | undefined;
  let currentJob: HarborJob | undefined;
  let worldJob: HarborJob | undefined;
  let request = 0;
  let previewing = false;
  let panelOpen = true;
  let enemyHeading = 1;
  let enemyRest = 0;
  let companionPlanIn = 0;
  let companionPath: GroundPoint[] = [];
  const library = new Map<HarborJob, Promise<HarborModel>>();

  async function showHero(job: HarborJob, gear: HarborGear, preview: boolean) {
    const ticket = ++request;
    let load = library.get(job);
    if (!load) {
      load = loadAnimatedModel(scene, harborHeroes[job].url, player, shadows, true).then(model => {
        model.setVisible(false);
        return model;
      }).catch(error => { library.delete(job); throw error; });
      library.set(job, load);
    }
    const model = await load;
    if (ticket !== request || scene.isDisposed) return;
    if (current !== model) current?.setVisible(false);
    const showCompanion = job === 'necromancer';
    if (!preview && worldJob !== job) {
      player.position.set(fittingRoom.x, 0, fittingRoom.z);
      player.rotation.y = Math.PI + 0.25;
      worldJob = job;
      cancelMovement();
    }
    if (showCompanion && (!companionVisible || previewing !== preview)) {
      if (preview) {
        companionMount.position.set(fittingRoom.x - 0.98, 0, fittingRoom.z + 0.56);
        companionMount.rotation.y = Math.PI - 0.28;
      } else {
        companionMount.position.copyFrom(player.position);
        companionMount.rotation.y = player.rotation.y;
      }
      companionPlanIn = 0;
      companionPath = [];
      companion.move(false);
    }
    previewing = preview;
    current = model;
    currentJob = job;
    model.root.parent = preview ? stand : player;
    model.equip(gear);
    model.setVisible(true);
    model.move(false);
    companion.setVisible(showCompanion);
    companionVisible = showCompanion;
    enemy.setVisible(!preview);
    shadows.getShadowMap()?.resetRefreshCounter();
  }

  function enemyDistance() {
    return Math.hypot(player.position.x - enemyMount.position.x, player.position.z - enemyMount.position.z);
  }

  function faceOpponent() {
    const dx = enemyMount.position.x - player.position.x;
    const dz = enemyMount.position.z - player.position.z;
    player.rotation.y = Math.atan2(dx, dz);
    enemyMount.rotation.y = Math.atan2(-dx, -dz);
    enemyRest = 1.1;
  }

  function playAction() {
    if (!current) return;
    const casts = currentJob === 'necromancer' || currentJob === 'druid';
    if (!previewing && enemyDistance() < (casts ? 6 : 2.8)) {
      faceOpponent();
      enemy.act('Hit');
    }
    current.act('Action');
    if (companionVisible) companion.act('Action');
    if (casts) soundEngine.playCastStart();
    else soundEngine.playHitNormal();
  }

  function playHit() {
    if (!current) return;
    if (!previewing && enemyDistance() < 3) {
      faceOpponent();
      enemy.act('Action');
    }
    current.act('Hit');
    if (companionVisible) companion.act('Hit');
    soundEngine.playHitNormal();
  }

  function updateCompanion(seconds: number) {
    const from = companionMount.position;
    const yaw = player.rotation.y;
    const x = player.position.x - 0.7 * Math.cos(yaw) - 0.95 * Math.sin(yaw);
    const z = player.position.z + 0.7 * Math.sin(yaw) - 0.95 * Math.cos(yaw);
    companionPlanIn -= seconds;
    if (companionPlanIn <= 0) {
      companionPlanIn = 0.36;
      companionPath = Math.hypot(x - from.x, z - from.z) > 0.24 ? harborClickPath(from, { x, z }) : [];
    }
    const next = companionPath[0];
    if (!next) { companion.move(false); return; }
    const dx = next.x - from.x;
    const dz = next.z - from.z;
    const gap = Math.hypot(dx, dz);
    if (gap < 0.06) { companionPath.shift(); return; }
    const step = Math.min(1, (MOVE_SPEED + 1.2) * seconds / gap);
    const to = harborRouteStep(from, { x: dx * step, z: dz * step });
    companionMount.rotation.y = Math.atan2(dx, dz);
    companion.move(Math.hypot(to.x - from.x, to.z - from.z) > 0.001);
    from.set(to.x, 0, to.z);
  }

  return {
    showHero, playAction, playHit,
    setPanelOpen(open: boolean) { panelOpen = open; if (open) cancelMovement(); },
    get panelOpen() { return panelOpen; },
    get previewing() { return previewing; },
    turnPreview(angle: number) { stand.rotation.y += angle; },
    get enemyMount() { return enemyMount; },
    update(seconds: number, walking: boolean) {
      current?.move(walking && !panelOpen && !previewing);
      if (previewing || panelOpen) return;
      if (companionVisible) updateCompanion(seconds);
      enemyRest = Math.max(0, enemyRest - seconds);
      const patrol = enemyRest === 0 && enemyDistance() < 20;
      enemy.move(patrol);
      if (patrol) {
        if (enemyMount.position.z >= 48) enemyHeading = -1;
        if (enemyMount.position.z <= 42) enemyHeading = 1;
        enemyMount.rotation.y = enemyHeading === 1 ? 0 : Math.PI;
        enemyMount.position.z += enemyHeading * seconds * 0.8;
      }
    },
  };
}
