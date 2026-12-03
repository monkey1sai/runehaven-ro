import type { HarborCharacter } from './character-profile';
import { createMillCombat, millCombatStats, MILL_COMBAT, type MillCombatEvent, type MillCombatPhase } from './mill-combat';
import type { GroundPoint } from './movement';

type MillJob = 'barbarian' | 'necromancer';
export const millPatrolStart = { x: 12.9, z: 43 };
export interface HarborBattleView {
  phase: MillCombatPhase;
  job: MillJob | null;
  ownerId: string | null;
  expectedWins: number;
  near: boolean;
  inRange: boolean;
  missed: boolean;
  playerHp: number;
  maxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  lastSkillDamage: number;
  lastPetDamage: number;
  lastEnemyDamage: number;
  warningMs: number;
  cooldownMs: number;
  castMs: number;
  dodged: boolean;
}

interface MillWorld {
  player: GroundPoint;
  enemy: GroundPoint;
  companion: GroundPoint;
  panelOpen(): boolean;
  walkTo(target: GroundPoint): void;
  cancelWalk(): void;
  rest(): void;
  resetEnemy(): void;
  chase(seconds: number): void;
  animate(event: MillCombatEvent, job: MillJob): void;
}

export function createMillEncounter(world: MillWorld) {
  let hero: HarborCharacter | null = null;
  let stats: ReturnType<typeof millCombatStats> | undefined;
  let combat: ReturnType<typeof createMillCombat> | undefined;
  let expectedWins = 0;
  let lastSkillDamage = 0, lastPetDamage = 0, lastEnemyDamage = 0;
  let dodged = false;
  let missed = false;
  let nextReadout = 0;
  let lastReadout = '';
  const listeners = new Set<(state: HarborBattleView) => void>();

  const job = () => hero?.job === 'barbarian' || hero?.job === 'necromancer' ? hero.job : null;
  const distance = () => Math.hypot(world.player.x - world.enemy.x, world.player.z - world.enemy.z);
  const phase = () => combat?.read().phase ?? 'ready';
  const positions = () => ({ player: world.player, enemy: world.enemy, companion: job() === 'necromancer' ? world.companion : undefined });
  const read = (): HarborBattleView => {
    const current = combat?.read();
    return {
      phase: current?.phase ?? 'ready', job: job(), ownerId: hero?.id ?? null, expectedWins,
      near: Boolean(stats && distance() <= 8), inRange: Boolean(stats && distance() <= stats.range), missed,
      playerHp: current?.playerHp ?? 0, maxHp: stats?.maxHp ?? 0,
      enemyHp: current?.enemyHp ?? 0, enemyMaxHp: current?.enemyMaxHp ?? 0,
      lastSkillDamage, lastPetDamage, lastEnemyDamage, dodged,
      warningMs: Math.ceil((current?.warning?.remainingMs ?? 0) / 100) * 100,
      cooldownMs: Math.ceil((current?.cooldownMs ?? 0) / 100) * 100,
      castMs: Math.ceil((current?.castMs ?? 0) / 100) * 100,
    };
  };
  function publish() {
    if (!listeners.size) return;
    const view = read();
    const compact = JSON.stringify(view);
    if (lastReadout === compact) return;
    lastReadout = compact;
    for (const listener of listeners) listener(view);
  }
  function reset() {
    const fighter = job();
    stats = hero && fighter ? millCombatStats({job: fighter, wins: hero.wins, ringEquipped: hero.ringEquipped}) : undefined;
    combat = stats ? createMillCombat(stats) : undefined;
    expectedWins = hero?.wins ?? 0;
    lastSkillDamage = lastPetDamage = lastEnemyDamage = 0;
    dodged = false;
    missed = false;
    world.resetEnemy();
    publish();
  }
  function dispatch(events: readonly MillCombatEvent[]) {
    const fighter = job();
    if (!fighter) return;
    for (const event of events) {
      if (event.type === 'player-start') missed = false;
      if (event.type === 'player-miss') missed = true;
      if (event.type === 'player-hit') lastSkillDamage = event.amount;
      if (event.type === 'pet-hit') lastPetDamage = event.amount;
      if (event.type === 'enemy-hit') lastEnemyDamage = event.amount;
      if (event.type === 'enemy-warn') dodged = false;
      if (event.type === 'enemy-dodge') dodged = true;
      world.animate(event, fighter);
    }
    if (events.length) publish();
  }
  function challenge() {
    if (!combat || world.panelOpen() || phase() !== 'ready' || distance() > 8) return;
    world.cancelWalk();
    combat.engage();
    publish();
  }
  return {
    setFighter(next: HarborCharacter | null) {
      const changed = hero?.id !== next?.id;
      const growthChanged = hero?.wins !== next?.wins || hero?.ringEquipped !== next?.ringEquipped;
      hero = next;
      if (changed) {
        world.rest();
        reset();
      } else if (growthChanged && phase() === 'ready') reset();
    },
    watchBattle(listener: (view: HarborBattleView) => void) {
      listeners.add(listener);
      listener(read());
      return () => { listeners.delete(listener); };
    },
    walkToMill() {
      if (!stats || world.panelOpen() || phase() !== 'ready') return;
      world.walkTo({ x: millPatrolStart.x, z: millPatrolStart.z - 1.6 });
    },
    challenge,
    attack() {
      if (!combat || world.panelOpen() || phase() !== 'fighting') return;
      dispatch(combat.attack(positions()));
    },
    retreatBattle() {
      if (combat && !world.panelOpen() && phase() === 'fighting') dispatch(combat.retreat());
    },
    restartAtYard() {
      const state = phase();
      if (world.panelOpen() || state === 'ready' || state === 'fighting' || (state === 'victory' && (hero?.wins ?? 0) <= expectedWins)) return;
      world.rest();
      reset();
    },
    tick(seconds: number) {
      if (world.panelOpen() || !combat) return;
      if (phase() === 'fighting') {
        const current = combat.read();
        if (!current.warning && distance() > MILL_COMBAT.enemyRange * 0.8) world.chase(seconds);
        dispatch(combat.step(seconds * 1000, positions()));
      }
      nextReadout -= seconds;
      if (nextReadout <= 0) { publish(); nextReadout = 0.1; }
    },
    get phase() { return phase(); },
    get supported() { return Boolean(stats); },
    get approachRange() { return stats ? Math.max(1.5, stats.range - 0.45) : 2.25; },
  };
}
