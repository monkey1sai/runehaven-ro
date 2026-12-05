import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { soundEngine } from '../../audio/roSoundEngine';
import { harborCreatures, harborHeroes } from '../../data/world/harbor-assets';
import { MILL_ATTACKS } from '../../data/world/mill-attacks';
import { loadAnimatedModel, type HarborModel } from './animated-model';
import type { HarborCharacter, HarborGear, HarborJob } from './character-profile';
import { createMillEncounter, millPatrolStart, type HarborBattleView } from './mill-encounter';
import { loadMillEffects } from './mill-effects';
import { MILL_COMBAT } from './mill-combat';
import { hasWeaponSweep, meleeActionSpeed, weaponSweepSampler } from './mill-weapon-sweep';
import { MOVE_SPEED, type GroundPoint } from './movement';
import { harborClickPath, harborRouteStep } from './route-navigation';

export type { HarborBattleView };
export interface HarborActors {
  showHero(job: HarborJob, gear: HarborGear, preview: boolean): Promise<void>;
  playAction(): void;
  playHit(): void;
  setPanelOpen(open: boolean): void;
  setFighter(hero: HarborCharacter | null): void;
  watchBattle(listener: (view: HarborBattleView) => void): () => void;
  walkToMill(): void;
  challenge(): void;
  retreatBattle(): void;
  restartAtYard(): void;
}

export const fittingRoom = { x: 2.5, z: -2 };

export async function createHarborActors(scene: Scene, player: TransformNode, shadows: ShadowGenerator,
  cancelMovement: () => void, walkTo: (target: GroundPoint) => void, beginPursuit: () => void) {
  const stand = new TransformNode('character fitting', scene);
  stand.position.set(fittingRoom.x, 0, fittingRoom.z);
  stand.rotation.y = Math.PI - 0.16;
  const companionMount = new TransformNode('summoned companion', scene);
  const enemyMount = new TransformNode('briarback patrol', scene);
  enemyMount.position.set(millPatrolStart.x, 0, millPatrolStart.z);
  const [companion, enemy, effects] = await Promise.all([
    loadAnimatedModel(scene, harborCreatures.minion.url, companionMount, shadows),
    loadAnimatedModel(scene, harborCreatures.enemy.url, enemyMount, shadows),
    loadMillEffects(scene),
  ]);
  companion.setVisible(false);
  let companionVisible = false;
  let current: HarborModel | undefined;
  let currentJob: HarborJob | undefined;
  let saved: HarborCharacter | null = null;
  let worldJob: HarborJob | undefined;
  let request = 0;
  let previewing = false;
  let panelOpen = true;
  let enemyHeading = 1;
  let companionPlanIn = 0;
  let winding = false;
  let casting = false;
  let basicWinding = false;
  let companionPath: GroundPoint[] = [];
  const library = new Map<HarborJob, Promise<HarborModel>>();
  const weaponSamplers = new WeakMap<HarborModel, ReturnType<typeof weaponSweepSampler>>();

  function rest() {
    cancelMovement();
    player.position.set(fittingRoom.x, 0, fittingRoom.z);
    player.rotation.y = Math.PI + 0.25;
    companionMount.position.copyFrom(player.position);
    companionPath = [];
    companionPlanIn = 0;
    companion.move(false);
  }

  function faceEnemy() {
    player.rotation.y = Math.atan2(enemyMount.position.x - player.position.x, enemyMount.position.z - player.position.z);
  }

  function cancelBasic() {
    if (!basicWinding) return;
    basicWinding = false;
    current?.cancelAction();
    effects.clearBasic();
  }

  const battle = createMillEncounter({
    player: player.position, enemy: enemyMount.position, companion: companionMount.position,
    panelOpen: () => panelOpen || previewing, walkTo, rest,
    resetEnemy() {
      cancelBasic();
      effects.clear();
      winding = casting = false;
      enemyHeading = 1;
      enemyMount.position.set(millPatrolStart.x, 0, millPatrolStart.z);
      enemy.move(false);
      enemy.setVisible(!previewing);
    },
    chase(seconds) {
      const at = enemyMount.position;
      const dx = player.position.x - at.x, dz = player.position.z - at.z;
      const gap = Math.hypot(dx, dz);
      const step = Math.min(1, 2.6 * seconds / gap);
      const next = harborRouteStep(at, {x: dx * step, z: dz * step});
      enemyMount.rotation.y = Math.atan2(dx, dz);
      at.set(next.x, 0, next.z);
      enemy.move(true);
    },
    animate(event, job) {
      switch (event.type) {
        case 'basic-start': {
          basicWinding = true;
          const ranged = job === 'necromancer' || job === 'druid';
          faceEnemy();
          // These clips reach their contact pose at Blender frame 15 (from frame 1 at 30 fps).
          const contactMs = ranged ? event.windupMs / 2 : event.windupMs;
          current?.act('Action', 14_000 / (30 * contactMs));
          if (ranged) effects.basicBolt(job, player.position, enemyMount.position, event.windupMs);
          break;
        }
        case 'basic-hit':
          basicWinding = false;
          if (!MILL_ATTACKS[job].ranged) faceEnemy();
          effects.landBasic(enemyMount.position);
          if (!winding) enemy.act('Hit');
          soundEngine.playHitNormal();
          break;
        case 'basic-miss':
          cancelBasic();
          break;
        case 'player-start':
          cancelBasic();
          casting = true;
          faceEnemy();
          current?.act('Action', hasWeaponSweep(job) ? meleeActionSpeed(job, event.windupMs) : 1);
          let readWeapon;
          if (current && hasWeaponSweep(job)) {
            readWeapon = weaponSamplers.get(current) ?? weaponSweepSampler(current.root, job);
            weaponSamplers.set(current, readWeapon);
          }
          effects.strike(job, player.position, enemyMount.position, event.windupMs, readWeapon);
          if (MILL_ATTACKS[job].ranged) soundEngine.playCastStart();
          break;
        case 'player-hit':
          casting = false;
          effects.landStrike(enemyMount.position);
          if (job === 'necromancer') {
            companionMount.rotation.y = Math.atan2(enemyMount.position.x - companionMount.position.x, enemyMount.position.z - companionMount.position.z);
            // The skeleton's authored swing reaches its target at frame 14, starting at frame 1 at 30 fps.
            companion.act('Action', 13_000 / (30 * MILL_COMBAT.petDelayMs));
          }
          if (!winding) enemy.act('Hit');
          soundEngine.playHitNormal();
          break;
        case 'pet-hit':
          if (!winding) enemy.act('Hit');
          soundEngine.playHitNormal();
          break;
        case 'enemy-warn':
          winding = true;
          enemy.move(false);
          enemyMount.rotation.y = Math.atan2(event.center.x - enemyMount.position.x, event.center.z - enemyMount.position.z);
          // Match the charge's full forward extension (Blender frames 1–15 at 30 fps) to the rules clock.
          enemy.act('Action', 14_000 / (30 * event.remainingMs));
          effects.showWarning(event.center, event.radius);
          break;
        case 'enemy-hit':
          winding = false;
          if (!casting && !basicWinding) current?.act('Hit');
          soundEngine.playHitNormal();
          effects.clearWarning();
          break;
        case 'enemy-dodge':
          winding = false;
          effects.clearWarning();
          break;
        case 'player-miss':
          casting = false;
          effects.clearStrike();
          break;
        case 'victory':
        case 'defeat':
        case 'retreated':
          cancelMovement();
          cancelBasic();
          if (event.type === 'victory') effects.clearWarning();
          else effects.clear();
          enemy.move(false);
          if (event.type === 'victory') enemy.setVisible(false);
          break;
      }
    },
  });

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
    effects.wearRing(model.root, saved?.job === job && saved.ringEquipped);
    enemy.setVisible(!preview && battle.phase !== 'victory');
    shadows.getShadowMap()?.resetRefreshCounter();
  }

  function enemyDistance() {
    return Math.hypot(player.position.x - enemyMount.position.x, player.position.z - enemyMount.position.z);
  }

  function playPracticeAction() {
    if (!current) return;
    if (!previewing && (panelOpen || battle.phase !== 'ready')) return;
    current.act('Action');
    if (companionVisible) companion.act('Action');
    if (currentJob && MILL_ATTACKS[currentJob].ranged) soundEngine.playCastStart();
    else soundEngine.playHitNormal();
  }

  function playAction() {
    if (previewing) playPracticeAction();
    else if (current && !panelOpen && battle.phase === 'fighting') battle.attack();
  }

  function playHit() {
    if (!current || !previewing) return;
    current.act('Hit');
    if (companionVisible) companion.act('Hit');
    soundEngine.playHitNormal();
  }

  function updateCompanion(seconds: number) {
    const from = companionMount.position;
    const yaw = player.rotation.y;
    const attacking = battle.phase === 'fighting';
    const facingEnemy = attacking && companion.playingAction;
    if (facingEnemy) {
      companionMount.rotation.y = Math.atan2(enemyMount.position.x - from.x, enemyMount.position.z - from.z);
    }
    const x = attacking ? enemyMount.position.x - 0.78 : player.position.x - 0.7 * Math.cos(yaw) - 0.95 * Math.sin(yaw);
    const z = attacking ? enemyMount.position.z - 0.65 : player.position.z + 0.7 * Math.sin(yaw) - 0.95 * Math.cos(yaw);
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
    if (!facingEnemy) companionMount.rotation.y = Math.atan2(dx, dz);
    companion.move(Math.hypot(to.x - from.x, to.z - from.z) > 0.001);
    from.set(to.x, 0, to.z);
  }

  return {
    showHero, playAction, playPracticeAction, playHit,
    setFighter(hero: HarborCharacter | null) {
      saved = hero;
      battle.setFighter(hero);
      effects.wearRing(current?.root ?? null, Boolean(hero?.ringEquipped && currentJob === hero.job));
    },
    watchBattle: battle.watchBattle, walkToMill: battle.walkToMill,
    challenge() {
      if (battle.supported && !panelOpen && !previewing && (battle.phase === 'ready' || battle.phase === 'fighting')) {
        beginPursuit();
      }
    },
    retreatBattle: battle.retreatBattle, restartAtYard: battle.restartAtYard,
    get approachRange() { return battle.approachRange; },
    get travelAllowed() { return battle.phase === 'ready' || battle.phase === 'fighting'; },
    engageTarget() {
      if (battle.supported && !panelOpen && !previewing && battle.phase === 'ready') battle.challenge();
    },
    step(seconds: number) {
      if (panelOpen || previewing) return;
      effects.aim(enemyMount.position, player.position);
      effects.update(seconds * 1000);
      if (companionVisible) updateCompanion(seconds);
      battle.tick(seconds);
    },
    setPanelOpen(open: boolean) { panelOpen = open; if (open) cancelMovement(); },
    get panelOpen() { return panelOpen; },
    get previewing() { return previewing; },
    turnPreview(angle: number) { stand.rotation.y += angle; },
    get enemyMount() { return enemyMount; },
    update(seconds: number, walking: boolean) {
      current?.move(walking && !panelOpen && !previewing);
      if (previewing || panelOpen) return;
      if (battle.phase !== 'ready') return;
      const patrol = enemyDistance() < 20;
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
