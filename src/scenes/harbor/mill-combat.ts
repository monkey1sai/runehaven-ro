import { MILL_ATTACKS } from '../../data/world/mill-attacks';
import { BRIAR_BAND, millPrimaryStat } from '../../data/world/harbor-progression';
import { FIELD_ARMOR } from '../../data/world/continent-loot';
import type { RoBaseStats } from '../../data/stats/types';
import { sixTraits } from '../../systems/archStudy/sixStatPolicy';
import { adventureClassProfile, classAttackIntervalMs, classKit, freezeClassProfile, type ClassSkill } from '../../systems/classes/profile';
import type { ClassPolicy } from '../../systems/pvp/classRuntime';
import { harborProgress, type HarborCharacter, type HarborJob } from './character-profile';
import type { GroundPoint } from './movement';
import { createAdventureCombat } from './adventure-combat';

export const MILL_COMBAT = {
  enemyMaxHp: 610,
  enemyDamage: 360,
  enemyRange: 2.4,
  firstWarningMs: 1300,
  warningMs: 1100,
  warningRadius: 2.1,
  enemyCooldownMs: 3200,
  leashRange: 15,
  limitMs: 60_000,
  meleeCooldownMs: 3900,
  rangedCooldownMs: 5600,
  meleeWindupMs: 480,
  rangedWindupMs: 920,
  rangedLimit: 8,
  petDelayMs: 350,
  alternateGearAgi: 20,
  basicIntervalMultiplier: 4,
  meleeBasicWindupMs: 240,
  rangedBasicWindupMs: 360,
} as const;

export interface MillCombatStats {
  readonly attributes: Readonly<RoBaseStats>;
  readonly job: HarborJob;
  readonly level: number;
  readonly maxHp: number;
  readonly skillDamage: number;
  readonly petDamage: number;
  readonly petRange: number;
  readonly range: number;
  readonly windupMs: number;
  readonly cooldownMs: number;
  readonly basicRange: number;
  readonly basicIntervalMs: number;
  readonly basicWindupMs: number;
  readonly basicDamage: number;
  readonly effectiveAgi: number;
  readonly skills?: readonly ClassSkill[];
  readonly adventurePolicy?: ClassPolicy;
  readonly physicalReductionBp?: number;
}

export interface MillCombatGrowth {
  baseLevel: number;
  jobLevel: number;
  stats: RoBaseStats;
  learnedSkills: readonly string[];
}

export function millCombatStats(
  character: Pick<HarborCharacter, 'job' | 'wins' | 'ringTier' | 'ringEquipped'> & Partial<Pick<HarborCharacter, 'gear' | 'fieldInventory'>>,
  growth?: MillCombatGrowth,
): MillCombatStats {
  const { job, wins, ringTier, ringEquipped, gear = 'primary' } = character;
  const level = growth?.baseLevel ?? harborProgress(wins).level;
  const { key, ranged, pet: hasPet, basicDamage } = MILL_ATTACKS[job];
  const primary = millPrimaryStat(job);
  const ringBonus = ringEquipped ? ringTier * BRIAR_BAND.primaryStatPerTier : 0;
  const builtInStats = { str: 1, agi: 1, vit: 5 + (growth ? 1 : level), int: 1, dex: 1, luk: 1, [primary]: 15 + ringBonus };
  let armorStrength = 0;
  if (growth) {
    for (const stat of Object.keys(builtInStats) as (keyof RoBaseStats)[]) {
      builtInStats[stat] = Math.min(99, builtInStats[stat] + growth.stats[stat] - 1);
    }
    const armorId = character.fieldInventory?.equipped;
    if (armorId) {
      const { stat, bonus } = FIELD_ARMOR[armorId];
      const added = Math.min(bonus, 99 - builtInStats[stat]);
      builtInStats[stat] += added;
      if (stat === 'str') armorStrength = added;
    }
  }
  const profile = growth ? adventureClassProfile(job, growth.baseLevel, builtInStats) : freezeClassProfile({
    job,
    baseLevel: 10,
    jobLevel: 10,
    stats: builtInStats,
  });
  const skills = classKit('player', profile);
  const skill = skills.find(entry => entry.key === key && entry.hotkey === '1');
  const basic = skills.find(entry => entry.key === 'basic');
  const damage = skill?.effects.find(effect => effect.type === 'damage');
  if (!skill || !damage || !basic) throw new Error(`Missing Mill attack for ${job}`);
  const pet = hasPet ? skills.find(entry => entry.key === 'summon')?.effects.find(effect => effect.type === 'pet') : undefined;
  const range = Math.min(skill.range / 1000, MILL_COMBAT.rangedLimit);
  const effectiveAgi = profile.derived.totalStats.agi + (gear === 'alternate' ? MILL_COMBAT.alternateGearAgi : 0);
  const interval = gear === 'primary' ? profile.derived.attackIntervalMs :
    classAttackIntervalMs(job, { agi: effectiveAgi, dex: profile.derived.totalStats.dex });
  const windupMs = growth && skill.castMs ? Math.round(skill.castMs * 0.6) :
    ranged ? MILL_COMBAT.rangedWindupMs : MILL_COMBAT.meleeWindupMs;
  const cooldownMs = ranged ? MILL_COMBAT.rangedCooldownMs : MILL_COMBAT.meleeCooldownMs;
  const supportedSkills = growth && skills
    .filter(entry => entry.key === key || (entry.key !== 'basic' && entry.key !== 'release' && growth.learnedSkills.includes(entry.key)))
    .map(entry => ({
      ...entry,
      range: Math.min(entry.range / 1000, MILL_COMBAT.rangedLimit),
      castMs: entry.key === key ? windupMs : Math.max(180, Math.round(entry.castMs * 0.6)),
      cooldownMs: entry.key === key ? cooldownMs : entry.cooldownMs,
    }));
  return {
    job, level,
    maxHp: profile.quantities.health,
    skillDamage: Math.round(damage.amount),
    petDamage: Math.round(pet?.amount ?? 0),
    petRange: (pet?.range ?? 0) / 1000,
    range,
    windupMs,
    cooldownMs,
    basicRange: ranged ? range : basic.range / 1000,
    basicIntervalMs: MILL_COMBAT.basicIntervalMultiplier * interval,
    basicWindupMs: ranged ? MILL_COMBAT.rangedBasicWindupMs : MILL_COMBAT.meleeBasicWindupMs,
    basicDamage: growth ? Math.round(basicDamage + (growth.stats.str - 1 + armorStrength) * 0.5 + (growth.stats.luk - 1) * 0.35) : basicDamage,
    effectiveAgi,
    attributes: { ...profile.derived.totalStats, agi: effectiveAgi },
    ...(supportedSkills && {
      skills: supportedSkills,
      adventurePolicy: profile.resourcePolicy,
      physicalReductionBp: sixTraits(profile.derived).physicalReductionBp,
    }),
  };
}

export type MillCombatPhase = 'ready' | 'fighting' | 'victory' | 'defeat' | 'retreated';

export interface MillCombatPositions {
  player: GroundPoint;
  enemy: GroundPoint;
  companion?: GroundPoint;
  lineOfSight?: boolean;
  enemyFacing?: GroundPoint;
  playerMoving?: boolean;
}

export interface MillWarning {
  center: GroundPoint;
  radius: number;
  remainingMs: number;
  lane?: { forward: GroundPoint; length: number };
}

export interface MillCombatSnapshot {
  phase: MillCombatPhase;
  playerHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  elapsedMs: number;
  cooldownMs: number;
  castMs: number;
  basicRemainingMs: number;
  basicWinding: boolean;
  warning: MillWarning | null;
  shellOpen?: boolean;
  resource?: number;
  resourceKind?: ClassPolicy['kind'];
  resourceMax?: number;
  secondary?: number;
  secondaryMax?: number;
  enemyMovementMultiplier?: number;
  targetEffect?: { kind: 'dot' | 'root'; remainingMs: number };
  companionActive?: boolean;
  companionAttacking?: boolean;
  form?: 'human' | 'bear';
}

export type MillCombatEvent =
  | { type: 'player-start'; windupMs: number; skillKey?: string; selfTarget?: boolean }
  | { type: 'player-hit'; amount: number; skillKey?: string }
  | { type: 'player-heal'; amount: number; skillKey: string }
  | { type: 'player-effect' | 'enemy-interrupt'; skillKey: string; detail?: string }
  | { type: 'basic-start'; windupMs: number }
  | { type: 'basic-hit'; amount: number }
  | { type: 'basic-miss' }
  | { type: 'enemy-hit'; amount: number }
  | { type: 'pet-hit'; amount: number; ownerJob: 'necromancer' }
  | ({ type: 'enemy-warn' } & MillWarning)
  | { type: 'player-miss'; skillKey?: string }
  | { type: 'enemy-cancelled' | 'enemy-dodge' | 'victory' | 'defeat' | 'retreated' };

export interface MillSkillStatus { ready: boolean; reason?: string; cooldownMs: number; gcdRemainingMs?: number; requiredResource?: number }

interface MillCombat {
  read(): MillCombatSnapshot;
  engage(): void;
  attack(positions: MillCombatPositions, skillKey?: string): MillCombatEvent[];
  skillStatus(key: string, positions?: MillCombatPositions): MillSkillStatus;
  step(deltaMs: number, positions: MillCombatPositions): MillCombatEvent[];
  retreat(): MillCombatEvent[];
}

const distance = (from: GroundPoint, to: GroundPoint) => Math.hypot(from.x - to.x, from.z - to.z);

export type MillEnemy = {
  [Field in 'enemyMaxHp' | 'enemyDamage' | 'enemyRange' | 'firstWarningMs' | 'warningMs' |
    'warningRadius' | 'enemyCooldownMs' | 'leashRange']: number;
} & {
  warningPlacement?: 'enemy' | 'lane';
  laneLength?: number;
  shell?: { closedDamageMultiplier: number; recoveryMs: number };
};

export function createMillCombat(stats: MillCombatStats, enemy: MillEnemy = MILL_COMBAT): MillCombat {
  if (stats.skills && stats.adventurePolicy) return createAdventureCombat(stats, enemy, stats.skills, stats.adventurePolicy);
  let phase: MillCombatPhase = 'ready';
  let elapsedMs = 0;
  let playerHp = stats.maxHp;
  let enemyHp = enemy.enemyMaxHp;
  let cooldownAt = 0;
  let strikeAt = Infinity;
  let basicReadyAt = 0;
  let basicStrikeAt = Infinity;
  let petStrikeAt = Infinity;
  let nextWarningAt = enemy.firstWarningMs;
  let warning: (Omit<MillWarning, 'remainingMs'> & { hitAt: number }) | undefined;
  let shellOpenUntil = 0;

  function snapshotWarning(): MillWarning | null {
    return warning ? {
      center: { ...warning.center },
      radius: enemy.warningRadius,
      remainingMs: Math.max(0, warning.hitAt - elapsedMs),
      ...(warning.lane ? { lane: { ...warning.lane, forward: { ...warning.lane.forward } } } : {}),
    } : null;
  }

  function finish(outcome: 'victory' | 'defeat' | 'retreated'): MillCombatEvent {
    phase = outcome;
    strikeAt = basicStrikeAt = petStrikeAt = Infinity;
    warning = undefined;
    return { type: outcome };
  }

  function retreat(): MillCombatEvent[] {
    return phase === 'fighting' ? [finish('retreated')] : [];
  }

  function damageEnemy(amount: number) {
    if (!enemy.shell || elapsedMs < shellOpenUntil || amount <= 0) return Math.min(enemyHp, amount);
    return Math.min(enemyHp, Math.max(1, Math.round(amount * enemy.shell.closedDamageMultiplier)));
  }

  function warningContains(player: GroundPoint, hazard: NonNullable<typeof warning>) {
    if (!hazard.lane) return distance(player, hazard.center) <= hazard.radius;
    const { forward, length } = hazard.lane;
    const dx = player.x - hazard.center.x, dz = player.z - hazard.center.z;
    const depth = dx * forward.x + dz * forward.z;
    const side = Math.abs(dx * forward.z - dz * forward.x);
    return depth >= 0 && depth <= length && side <= hazard.radius;
  }

  function step(deltaMs: number, positions: MillCombatPositions): MillCombatEvent[] {
    if (phase !== 'fighting' || !Number.isFinite(deltaMs) || deltaMs <= 0) return [];
    const separation = distance(positions.player, positions.enemy);
    if (separation > enemy.leashRange) return retreat();
    const canReach = positions.lineOfSight !== false;
    const inBasicRange = canReach && separation <= stats.basicRange;
    const events: MillCombatEvent[] = [];
    const end = Math.min(MILL_COMBAT.limitMs, elapsedMs + deltaMs);
    while (phase === 'fighting') {
      const warnAt = !warning && canReach && separation <= enemy.enemyRange ? Math.max(elapsedMs, nextWarningAt) : Infinity;
      const enemyStrikeAt = warning?.hitAt ?? Infinity;
      const basicStartAt = inBasicRange && basicStrikeAt === Infinity && strikeAt === Infinity ?
        Math.max(elapsedMs, basicReadyAt) : Infinity;
      const nextAt = Math.min(strikeAt, petStrikeAt, enemyStrikeAt, warnAt, basicStrikeAt, basicStartAt);
      if (nextAt > end || nextAt >= MILL_COMBAT.limitMs) break;
      elapsedMs = nextAt;

      // Resolve the enemy first at equal timestamps so a dead player cannot win the encounter.
      if (warning && enemyStrikeAt === nextAt) {
        if (enemy.shell) shellOpenUntil = elapsedMs + enemy.shell.recoveryMs;
        if (canReach && warningContains(positions.player, warning)) {
          const amount = Math.min(playerHp, enemy.enemyDamage);
          playerHp -= amount;
          events.push({ type: 'enemy-hit', amount });
          if (playerHp === 0) events.push(finish('defeat'));
        } else {
          events.push({ type: 'enemy-dodge' });
        }
        warning = undefined;
        continue;
      }
      if (strikeAt === nextAt) {
        strikeAt = Infinity;
        if (canReach && separation <= stats.range) {
          const amount = damageEnemy(stats.skillDamage);
          enemyHp -= amount;
          events.push({ type: 'player-hit', amount });
          if (enemyHp === 0) events.push(finish('victory'));
          else if (stats.petDamage > 0) petStrikeAt = elapsedMs + MILL_COMBAT.petDelayMs;
        } else {
          events.push({ type: 'player-miss' });
        }
        continue;
      }
      if (petStrikeAt === nextAt) {
        petStrikeAt = Infinity;
        if (canReach && stats.job === 'necromancer' && positions.companion && distance(positions.companion, positions.enemy) <= stats.petRange) {
          const amount = damageEnemy(stats.petDamage);
          enemyHp -= amount;
          events.push({ type: 'pet-hit', amount, ownerJob: stats.job });
          if (enemyHp === 0) events.push(finish('victory'));
        }
        continue;
      }

      if (warnAt === nextAt) {
        const origin = enemy.warningPlacement ? positions.enemy : positions.player;
        const center = { x: origin.x, z: origin.z };
        const lane = enemy.warningPlacement === 'lane' && enemy.laneLength ? {
          length: enemy.laneLength,
          forward: separation > 0.001 ? { x: (positions.player.x - center.x) / separation, z: (positions.player.z - center.z) / separation } : { x: 0, z: 1 },
        } : undefined;
        warning = { center, radius: enemy.warningRadius, hitAt: elapsedMs + enemy.warningMs, lane };
        nextWarningAt = elapsedMs + enemy.enemyCooldownMs;
        events.push({ type: 'enemy-warn', ...snapshotWarning()! });
        continue;
      }
      if (basicStrikeAt === nextAt) {
        basicStrikeAt = Infinity;
        if (inBasicRange) {
          const amount = damageEnemy(stats.basicDamage);
          enemyHp -= amount;
          events.push({ type: 'basic-hit', amount });
          if (enemyHp === 0) events.push(finish('victory'));
        } else {
          events.push({ type: 'basic-miss' });
        }
        continue;
      }
      basicReadyAt = elapsedMs + stats.basicIntervalMs;
      basicStrikeAt = elapsedMs + stats.basicWindupMs;
      events.push({ type: 'basic-start', windupMs: stats.basicWindupMs });
    }
    if (phase === 'fighting') {
      elapsedMs = end;
      if (elapsedMs >= MILL_COMBAT.limitMs) events.push(finish('retreated'));
    }
    return events;
  }

  return {
    read(): MillCombatSnapshot {
      const basicWinding = basicStrikeAt !== Infinity;
      const nextBasicImpact = basicWinding ? basicStrikeAt :
        Math.max(elapsedMs, basicReadyAt, strikeAt === Infinity ? 0 : strikeAt) + stats.basicWindupMs;
      return {
        phase, playerHp, enemyHp, enemyMaxHp: enemy.enemyMaxHp, elapsedMs,
        cooldownMs: Math.max(0, cooldownAt - elapsedMs),
        castMs: Number.isFinite(strikeAt) ? Math.max(0, strikeAt - elapsedMs) : 0,
        basicRemainingMs: phase === 'fighting' ? nextBasicImpact - elapsedMs : 0,
        basicWinding,
        warning: snapshotWarning(),
        ...(enemy.shell ? { shellOpen: elapsedMs < shellOpenUntil } : {}),
      };
    },
    engage() { if (phase === 'ready') phase = 'fighting'; },
    skillStatus(key, positions) {
      const cooldownMs = Math.max(0, cooldownAt - elapsedMs);
      const reason = key !== MILL_ATTACKS[stats.job].key ? 'skill'
        : phase !== 'fighting' ? 'phase'
        : strikeAt !== Infinity ? 'casting'
        : cooldownMs ? 'cooldown'
        : positions?.lineOfSight === false ? 'line-of-sight'
        : positions && distance(positions.player, positions.enemy) > stats.range ? 'range'
        : undefined;
      return { ready: !reason, reason, cooldownMs };
    },
    attack(positions: MillCombatPositions, skillKey?: string): MillCombatEvent[] {
      if (skillKey !== undefined && skillKey !== MILL_ATTACKS[stats.job].key) return [];
      if (phase !== 'fighting' || strikeAt !== Infinity || cooldownAt > elapsedMs || positions.lineOfSight === false ||
          distance(positions.player, positions.enemy) > stats.range) return [];
      basicStrikeAt = Infinity;
      cooldownAt = elapsedMs + stats.cooldownMs;
      strikeAt = elapsedMs + stats.windupMs;
      return [{ type: 'player-start', windupMs: stats.windupMs }];
    },
    step,
    retreat,
  };
}
