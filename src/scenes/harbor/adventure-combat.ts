import { MILL_ATTACKS } from '../../data/world/mill-attacks';
import type { ClassSkill } from '../../systems/classes/profile';
import { PvpCombat, type SkillDefinition } from '../../systems/pvp';
import type { ClassPolicy } from '../../systems/pvp/classRuntime';
import { MILL_COMBAT, type MillCombatEvent, type MillCombatPhase, type MillCombatPositions, type MillCombatSnapshot,
  type MillCombatStats, type MillEnemy, type MillSkillStatus, type MillWarning } from './mill-combat';

const basicId = 'rh:duel/v1/player/basic';
const warningId = 'rh:duel/v1/enemy/warning';
const summonTargetId = 'rh:duel/v1/player/summon-target';
const fieldSkill = (id: string, name: string, castMs: number, amount: number): SkillDefinition => ({
  id, name, target: 'enemy', school: ['physical'], castMs, gcdMs: 0, cooldownMs: 0, cost: 0,
  prevention: 'silence', interruptible: true, effects: [{ type: 'damage', amount, damageKind: 'physical' }],
});

function inWarning(at: MillCombatPositions, warning: MillWarning): boolean {
  if (at.lineOfSight === false) return false;
  const dx = at.player.x - warning.center.x, dz = at.player.z - warning.center.z;
  if (!warning.lane) return Math.hypot(dx, dz) <= warning.radius;
  const { forward, length } = warning.lane;
  const depth = dx * forward.x + dz * forward.z;
  return depth >= 0 && depth <= length && Math.abs(dx * forward.z - dz * forward.x) <= warning.radius;
}

/** Bridges world positions and enemy warnings onto the shared deterministic combat rules. */
export function createAdventureCombat(stats: MillCombatStats, enemy: MillEnemy, skills: readonly ClassSkill[], policy: ClassPolicy) {
  const starter = MILL_ATTACKS[stats.job].key;
  const skillsByKey = new Map(skills.map(skill => [skill.key, skill]));
  const skillsById = new Map(skills.map(skill => [skill.id, skill]));
  let phase: MillCombatPhase = 'ready';
  let positions: MillCombatPositions | undefined;
  let elapsed = 0;
  let nextWarningAt = enemy.firstWarningMs;
  let nextBasicAt = 0;
  let warning: MillWarning | null = null;
  let warningEndsAt = 0;
  let shellOpenUntil = 0;
  let cursor = 0;

  function separation() {
    return positions ? Math.hypot(positions.player.x - positions.enemy.x, positions.player.z - positions.enemy.z) : Infinity;
  }

  function targeting(skill?: ClassSkill): string | undefined {
    if (!positions) return undefined;
    if (skill?.key && skill.school.some(school => school !== 'physical') && positions.playerMoving &&
        skill.interruptible && skill.castMs > 0) return 'moving';
    if (skill?.target === 'self') return undefined;
    if (positions.lineOfSight === false) return 'line-of-sight';
    if (separation() > (skill?.range ?? stats.basicRange)) return 'range';
    if (skill?.class?.rearOnly) {
      const { player, enemy: target, enemyFacing } = positions;
      if (!enemyFacing || (player.x - target.x) * enemyFacing.x + (player.z - target.z) * enemyFacing.z >= 0) return 'rear';
    }
  }

  const core: PvpCombat = new PvpCombat({
    rulesVersion: 'RH-CLASSES-v1',
    actors: [
      { id: 'enemy', name: 'Enemy', maxHealth: enemy.enemyMaxHp, maxResource: 0,
        classPolicy: { job: 'legacy', kind: 'legacy', initial: 0, max: 0, regenPerSecond: 0, secondaryMax: 0 } },
      { id: 'player', name: 'Player', maxHealth: stats.maxHp, maxResource: policy.max, classPolicy: policy },
    ],
    skills: [fieldSkill(warningId, 'Warning', enemy.warningMs, enemy.enemyDamage),
      fieldSkill(basicId, 'Basic attack', stats.basicWindupMs, stats.basicDamage), ...skills,
      ...(skillsByKey.has('summon') ? [{
        ...fieldSkill(summonTargetId, 'Summon target', 0, 0),
        effects: [{ type: 'petOrder' as const }],
        class: { requiresPet: true },
      }] : []),
    ],
    eligibility(actor, skillId) {
      if (actor === 'enemy') return undefined;
      if (skillId === summonTargetId) return separation() <= enemy.leashRange ? undefined : 'range';
      if (actor === 'player') return targeting(skillsById.get(skillId));
      const companion = positions?.companion;
      if (!positions || !companion || positions.lineOfSight === false ||
          Math.hypot(companion.x - positions.enemy.x, companion.z - positions.enemy.z) > stats.petRange) return 'range';
    },
    classDamagePolicy(actor, target, _skill, damage) {
      if (actor === 'enemy') {
        if (enemy.shell) shellOpenUntil = core.time + enemy.shell.recoveryMs;
        if (!positions || !warning || !inWarning(positions, warning)) return { amount: 0, outcome: 'dodge' };
        return { amount: damage * (1 - (stats.physicalReductionBp ?? 0) / 10_000), outcome: 'hit' };
      }
      const amount = target === 'enemy' && enemy.shell && core.time >= shellOpenUntil && damage > 0
        ? Math.max(1, Math.round(damage * enemy.shell.closedDamageMultiplier)) : damage;
      return { amount, outcome: 'hit' };
    },
  });

  function actors() {
    const [target, player, companion] = core.snapshot(false).actors;
    return { target, player, companion };
  }

  function readWarning(): MillWarning | null {
    return warning ? {
      center: { ...warning.center }, radius: warning.radius, remainingMs: Math.max(0, warningEndsAt - core.time),
      ...(warning.lane && { lane: { length: warning.lane.length, forward: { ...warning.lane.forward } } }),
    } : null;
  }

  function finish(result: 'victory' | 'defeat' | 'retreated'): MillCombatEvent {
    phase = result;
    warning = null;
    return { type: result };
  }

  function collect(events: MillCombatEvent[]) {
    for (const event of core.eventsSince(cursor)) {
      const skill = event.skillId ? skillsById.get(event.skillId) : undefined;
      const basic = event.skillId === basicId;
      const amount = Number(event.detail ?? 0);
      if (event.type === 'cast-started' && basic)
        events.push({ type: 'basic-start', windupMs: stats.basicWindupMs });
      if (event.type === 'cast-started' && skill)
        events.push({ type: 'player-start', windupMs: skill.castMs, skillKey: skill.key, selfTarget: skill.target === 'self' });
      if (event.type === 'cast-launched' && skill && !skill.effects.some(effect => ['damage', 'heal', 'lifesteal'].includes(effect.type)))
        events.push({ type: 'player-effect', skillKey: skill.key });
      // Engaging an encounter selects its enemy. An awakened skeleton starts on that target.
      // The learned command can still set it to follow and send it back into combat.
      if (event.type === 'pet-summoned' && phase === 'fighting')
        core.execute({ type: 'cast', actorId: 'player', skillId: summonTargetId, targetId: 'enemy' });
      if (event.type === 'damage') {
        if (event.actorId === 'enemy') {
          warning = null;
          events.push({ type: 'enemy-hit', amount });
        } else if (basic) events.push({ type: 'basic-hit', amount });
        else if (skill) events.push({ type: 'player-hit', amount, skillKey: skill.key });
        else if (stats.job === 'necromancer') events.push({ type: 'pet-hit', amount, ownerJob: 'necromancer' });
      }
      if (event.type === 'healed' && skill) events.push({ type: 'player-heal', amount, skillKey: skill.key });
      if (event.type === 'cast-cancelled' && event.actorId === 'enemy' && warning) {
        warning = null;
        events.push({ type: 'enemy-cancelled' });
      }
      if (event.type === 'interrupted' && skill)
        events.push({ type: 'enemy-interrupt', skillKey: skill.key, detail: event.detail });
      if (event.type === 'attack-dodged' && event.actorId === 'enemy') {
        warning = null;
        events.push({ type: 'enemy-dodge' });
      }
      if (event.type === 'cast-failed' && basic) events.push({ type: 'basic-miss' });
      if (skill && (event.type === 'cast-failed' || (event.type === 'cast-cancelled' && event.detail === 'movement')))
        events.push({ type: 'player-miss', skillKey: skill.key });
      if (event.type === 'death' && phase === 'fighting' && (event.actorId === 'enemy' || event.actorId === 'player'))
        events.push(finish(event.actorId === 'enemy' ? 'victory' : 'defeat'));
    }
    cursor = core.eventCount;
  }

  function canWarn() {
    return !warning && positions?.lineOfSight !== false && separation() <= enemy.enemyRange;
  }

  function startWarning(events: MillCombatEvent[], at: MillCombatPositions) {
    if (!core.execute({ type: 'cast', actorId: 'enemy', skillId: warningId, targetId: 'player' }).ok) {
      nextWarningAt = core.time + 100;
      return;
    }
    const origin = enemy.warningPlacement ? at.enemy : at.player;
    const center = { x: origin.x, z: origin.z };
    const gap = separation();
    const lane = enemy.warningPlacement === 'lane' && enemy.laneLength ? {
      length: enemy.laneLength,
      forward: gap > 0.001 ? { x: (at.player.x - center.x) / gap, z: (at.player.z - center.z) / gap } : { x: 0, z: 1 },
    } : undefined;
    warning = { center, radius: enemy.warningRadius, remainingMs: enemy.warningMs, lane };
    warningEndsAt = core.time + enemy.warningMs;
    nextWarningAt = core.time + enemy.enemyCooldownMs;
    events.push({ type: 'enemy-warn', ...readWarning()! });
  }

  function skillStatus(key: string, at?: MillCombatPositions): MillSkillStatus {
    const skill = skillsByKey.get(key);
    if (!skill) return { ready: false, reason: 'skill', cooldownMs: 0 };
    const { player, companion } = actors();
    const cooldownMs = Math.max(0, (player.cooldowns[skill.id] ?? 0) - core.time);
    const former = positions;
    if (at) positions = at;
    const targetReason = targeting(skill);
    positions = former;
    const reason = phase !== 'fighting' ? 'phase'
      : player.cast && player.cast.skillId !== basicId && !skill.usableWhileCasting ? 'casting'
      : cooldownMs ? 'cooldown'
      : skill.gcdMs && player.gcdUntil > core.time ? 'gcd'
      : skill.cost > player.resource ? 'resource'
      : (skill.class?.secondaryCost ?? 0) > (player.classState?.secondary ?? 0) ? 'secondary'
      : skill.class?.requiredForm && skill.class.requiredForm !== player.classState?.form ? 'form'
      : skill.class?.requiresPet && !companion?.health ? 'pet-missing'
      : targetReason;
    return { ready: !reason, reason, cooldownMs,
      ...(reason === 'gcd' && { gcdRemainingMs: player.gcdUntil - core.time }),
      ...(reason === 'resource' && { requiredResource: skill.cost }),
      ...(reason === 'secondary' && { requiredResource: skill.class?.secondaryCost }),
    };
  }

  function retreat(): MillCombatEvent[] {
    return phase === 'fighting' ? [finish('retreated')] : [];
  }

  return {
    read(): MillCombatSnapshot {
      const { target, player, companion } = actors();
      const basicWinding = phase === 'fighting' && player.cast?.skillId === basicId;
      const castEnd = phase === 'fighting' ? player.cast?.endsAt ?? 0 : 0;
      const primary = skillsByKey.get(starter);
      const effect = target.classAuras?.find(aura => aura.sourceId === 'player' && (aura.kind === 'dot' || aura.kind === 'root'));
      return {
        phase, playerHp: player.health, enemyHp: target.health, enemyMaxHp: enemy.enemyMaxHp,
        elapsedMs: phase === 'retreated' && elapsed === MILL_COMBAT.limitMs ? elapsed : core.time,
        cooldownMs: Math.max(0, (primary ? player.cooldowns[primary.id] ?? 0 : 0) - core.time),
        castMs: basicWinding ? 0 : Math.max(0, castEnd - core.time),
        basicRemainingMs: phase !== 'fighting' ? 0 : (basicWinding ? castEnd :
          Math.max(core.time, nextBasicAt, castEnd) + stats.basicWindupMs) - core.time,
        basicWinding, warning: readWarning(),
        ...(enemy.shell && { shellOpen: core.time < shellOpenUntil }),
        ...(effect && (effect.kind === 'root' || effect.kind === 'dot') && {
          targetEffect: { kind: effect.kind, remainingMs: effect.expiresAt - core.time },
        }),
        resource: player.resource, resourceKind: policy.kind, resourceMax: policy.max,
        secondary: player.classState?.secondary, secondaryMax: policy.secondaryMax, form: player.classState?.form,
        enemyMovementMultiplier: target.auras.some(aura => aura.kind === 'control') ? 0 : core.movementMultiplier('enemy'),
        companionActive: !!companion?.health,
        companionAttacking: !!companion?.health && companion.pet?.targetId === 'enemy',
      };
    },
    engage() { if (phase === 'ready') phase = 'fighting'; },
    skillStatus,
    attack(at: MillCombatPositions, key = starter): MillCombatEvent[] {
      if (!skillStatus(key, at).ready) return [];
      const skill = skillsByKey.get(key)!;
      positions = at;
      if (actors().player.cast?.skillId === basicId) core.execute({ type: 'cancel', actorId: 'player' });
      const events: MillCombatEvent[] = [];
      core.execute({ type: 'cast', actorId: 'player', skillId: skill.id, targetId: skill.target === 'self' ? 'player' : 'enemy' });
      collect(events);
      return events;
    },
    step(deltaMs: number, at: MillCombatPositions): MillCombatEvent[] {
      if (phase !== 'fighting' || !Number.isFinite(deltaMs) || deltaMs <= 0) return [];
      positions = at;
      if (separation() > enemy.leashRange) return retreat();
      elapsed = Math.min(MILL_COMBAT.limitMs, elapsed + deltaMs);
      // A hit at the encounter deadline cannot award a victory.
      const end = Math.min(MILL_COMBAT.limitMs - 1, Math.floor(elapsed));
      const events: MillCombatEvent[] = [];
      while (phase === 'fighting') {
        const cast = actors().player.cast;
        const warnAt = canWarn() ? Math.max(core.time, nextWarningAt) : Infinity;
        const basicAt = !cast && !targeting() ? Math.max(core.time, nextBasicAt) : Infinity;
        const next = Math.min(warnAt, basicAt, cast?.endsAt ?? Infinity, warning ? warningEndsAt : Infinity, end);
        core.advanceTo(next);
        collect(events);
        if (phase !== 'fighting') break;
        if (next === warnAt && canWarn()) startWarning(events, at);
        if (next === basicAt) {
          nextBasicAt = core.time + stats.basicIntervalMs;
          core.execute({ type: 'cast', actorId: 'player', skillId: basicId, targetId: 'enemy' });
          collect(events);
        }
        if (core.time >= end) break;
      }
      if (phase === 'fighting' && elapsed === MILL_COMBAT.limitMs) events.push(finish('retreated'));
      return events;
    },
    retreat,
  };
}
