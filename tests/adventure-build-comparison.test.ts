import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ADVENTURE_EXPERIENCE, readAdventureGrowth } from '../src/scenes/harbor/adventure-growth';
import { continentEncounters, continentOpponent, fieldCreatures, millPracticeBeetle } from '../src/data/world/continent-encounters';
import type { RoStatKey } from '../src/data/stats/types';
import { activeHarborCharacter, createHarborCharacterStore, HARBOR_JOBS, type HarborJob, type HarborRosterResult } from '../src/scenes/harbor/character-profile';
import { createMillCombat, MILL_COMBAT, millCombatStats, type MillCombatEvent, type MillCombatPositions, type MillEnemy } from '../src/scenes/harbor/mill-combat';

type Build = { stats: readonly [RoStatKey, RoStatKey]; skills: readonly string[] };
const builds: Record<HarborJob, readonly [Build, Build]> = {
  barbarian: [
    { stats: ['str', 'agi'], skills: ['smash', 'berserk', 'warcry', 'guard'] },
    { stats: ['vit', 'str'], skills: ['interrupt', 'control', 'guard', 'smash'] },
  ],
  paladin: [
    { stats: ['str', 'agi'], skills: ['verdict', 'control', 'guard', 'holyLight'] },
    { stats: ['int', 'vit'], skills: ['glory', 'holyLight', 'control', 'guard'] },
  ],
  assassin: [
    { stats: ['str', 'agi'], skills: ['backstab', 'eviscerate', 'poison', 'guard'] },
    { stats: ['agi', 'vit'], skills: ['poison', 'interrupt', 'guard', 'eviscerate'] },
  ],
  necromancer: [
    { stats: ['int', 'dex'], skills: ['corruption', 'drain', 'weaken', 'guard'] },
    { stats: ['int', 'vit'], skills: ['summon', 'command', 'frenzy', 'guard'] },
  ],
  druid: [
    { stats: ['int', 'dex'], skills: ['roots', 'rejuvenation', 'healing', 'guard'] },
    { stats: ['vit', 'str'], skills: ['form', 'maul', 'interrupt', 'rejuvenation'] },
  ],
};

beforeEach(() => {
  vi.stubGlobal('navigator', { locks: { request: (_key: string, _options: LockOptions, visit: LockGrantedCallback<void>) => visit({} as Lock) } });
});
afterEach(() => vi.unstubAllGlobals());

async function provision(job: HarborJob, build: Build) {
  let saved: unknown;
  const store = createHarborCharacterStore(async visit => {
    const change = visit(saved);
    if (change.next) saved = change.next;
    return change.result;
  });
  const active = ({ status, roster }: HarborRosterResult) => {
    expect(status).toBe('ok');
    return activeHarborCharacter(roster)!;
  };
  try {
    active(await store.create(job, '比較角色'));
    let character = active(await store.claimAdventureVictory(job, 0, {
      baseXp: ADVENTURE_EXPERIENCE.base[11], jobXp: ADVENTURE_EXPERIENCE.job[7],
    }, '0:comparison-xp'));
    for (const [index, stat] of build.stats.entries()) {
      const target = index === 0 ? 14 : 8;
      while (character.growth!.stats[stat] < target) {
        character = active(await store.allocateStat(job, stat, character.growth!));
      }
    }
    for (const skill of build.skills) character = active(await store.learnSkill(job, skill, character.growth!));
    active(await store.equip('primary', job));
    character = active(await store.equipRing(job, true));
    expect(character).toMatchObject({ gear: 'primary', ringTier: 1, ringEquipped: true });
    const growth = character.growth!;
    const view = readAdventureGrowth(job, growth);
    expect(view).toMatchObject({ baseLevel: 12, jobLevel: 8, statPoints: 1, skillPoints: 3 });
    expect(growth.learnedSkills).toEqual(build.skills);
    return millCombatStats(character, { ...view, learnedSkills: growth.learnedSkills });
  } finally {
    await store.close();
  }
}

const pressureHeron = continentEncounters.find(area => area.species === 'frostHeron')!;
const encounters = { shell: continentOpponent(millPracticeBeetle), pressure: continentOpponent(pressureHeron) };
const front: MillCombatPositions = {
  player: { x: 0, z: 2 }, enemy: { x: 0, z: 0 }, enemyFacing: { x: 0, z: 1 }, companion: { x: 1, z: 0 },
};

function play(stats: ReturnType<typeof millCombatStats>, enemy: MillEnemy, offensive: boolean) {
  const battle = createMillCombat(stats, enemy);
  const events: MillCombatEvent[] = [];
  let damageInWindow = 0;
  const windowHits = new Set<string>();
  let controlMs = 0;
  let warnings = 0;
  let cancels = 0;
  let minResource = battle.read().resource!;
  const starter = stats.skills![0].key;
  const rear = stats.job === 'assassin' && offensive ? -1 : 1;
  const tickMs = 50;
  battle.engage();
  for (let time = 0; time < MILL_COMBAT.limitMs && battle.read().phase === 'fighting'; time += tickMs) {
    const state = battle.read();
    // Both builds dodge the shell and every second lane. The other lanes expose mitigation and recovery.
    const dodge = !!state.warning && state.warning.remainingMs <= 400 && (!!enemy.shell || warnings % 2 === 0);
    const at = {
      ...front,
      player: { x: dodge && !enemy.shell ? 1.25 : 0, z: rear * (dodge && enemy.shell ? 3.2 : 2) },
      playerMoving: dodge && state.warning!.remainingMs > 100,
    };
    const pressured = !!state.warning && !enemy.shell && warnings % 2 === 1;
    const hurt = state.playerHp < stats.maxHp * 0.78;
    const opening = !!state.shellOpen || !enemy.shell;
    const priorities: Record<HarborJob, readonly (string | false)[]> = {
      barbarian: offensive
        ? [opening && 'smash', opening && 'berserk', !opening && 'warcry', starter]
        : [pressured && 'interrupt', pressured && 'control', pressured && 'guard',
          state.resource! >= 700 && 'smash', starter],
      paladin: offensive
        ? [opening && 'verdict', starter]
        : [pressured && 'control', pressured && 'guard', state.playerHp < stats.maxHp && 'glory', hurt && 'holyLight', starter],
      assassin: offensive
        ? [opening && 'eviscerate', 'backstab', starter]
        : [pressured && 'interrupt', pressured && 'guard', 'poison', starter],
      necromancer: offensive
        ? [pressured && 'weaken', hurt && 'drain', 'corruption', starter]
        : [!state.companionActive && 'summon', !!state.companionActive && !state.companionAttacking && 'command',
          !!state.companionAttacking && 'frenzy', pressured && 'guard', starter],
      druid: offensive
        ? [pressured && 'guard', hurt && 'rejuvenation', hurt && 'healing', !!state.warning && 'roots', starter]
        : [state.form === 'human' && 'rejuvenation', state.form === 'human' && 'form', pressured && 'interrupt', 'maul'],
    };
    const key = priorities[stats.job].find(skill => skill && battle.skillStatus(skill, at).ready);
    if (key) {
      const cast = battle.attack(at, key);
      expect(cast).toContainEqual(expect.objectContaining({ type: 'player-start', skillKey: key }));
      events.push(...cast);
    }
    const step = battle.step(tickMs, at);
    events.push(...step);
    const current = battle.read();
    warnings += step.filter(event => event.type === 'enemy-warn').length;
    minResource = Math.min(minResource, current.resource!);
    if (current.phase === 'fighting') {
      if (state.enemyMovementMultiplier! < 1 && current.enemyMovementMultiplier! < 1) controlMs += tickMs;
      cancels += step.filter(event => event.type === 'enemy-cancelled').length;
    }
    if (state.shellOpen && current.shellOpen) {
      damageInWindow += state.enemyHp - current.enemyHp;
      for (const event of step) {
        if (event.type === 'player-hit' && event.skillKey) windowHits.add(event.skillKey);
      }
    }
  }
  const result = battle.read();
  const count = (type: MillCombatEvent['type']) => events.filter(event => event.type === type).length;
  const casts = events.flatMap(event => event.type === 'player-start' ? [event.skillKey!] : []);
  return {
    phase: result.phase, ms: result.elapsedMs, damage: enemy.enemyMaxHp - result.enemyHp,
    maxHp: stats.maxHp, hp: result.playerHp,
    incoming: events.reduce((total, event) => total + (event.type === 'enemy-hit' ? event.amount : 0), 0),
    healing: events.reduce((total, event) => total + (event.type === 'player-heal' ? event.amount : 0), 0),
    resource: result.resource!, minResource, secondary: result.secondary!,
    warnings, dodges: count('enemy-dodge'), cancels, interrupts: count('enemy-interrupt'), controlMs, damageInWindow,
    windowHits: [...windowHits],
    petHits: count('pet-hit'), failedCasts: count('player-miss'),
    casts: Object.fromEntries([...new Set(casts)].map(key => [key, casts.filter(cast => cast === key).length])),
  };
}

it.each(HARBOR_JOBS)('compares two equally funded %s builds on both field encounters', async job => {
  const [offense, defense] = builds[job];
  const a = await provision(job, offense);
  const b = await provision(job, defense);
  const results = Object.entries(encounters).map(([encounter, enemy]) => ({ encounter, a: play(a, enemy, true), b: play(b, enemy, false) }));
  if (process.env.AGY_BUILD_COMPARISON === '1') process.stdout.write(JSON.stringify({ job, results }) + '\n');
  for (const { encounter, a, b } of results) {
    for (const run of [a, b]) {
      expect(run.warnings).toBeGreaterThan(0);
      expect(run.phase).toBe('victory');
      expect(run.damage).toBe(encounter === 'shell' ? encounters.shell.enemyMaxHp : encounters.pressure.enemyMaxHp);
      if (encounter === 'shell') expect(run.damageInWindow).toBeGreaterThan(0);
    }
  }
  const [shell, pressure] = results;
  expect(pressure.b.incoming).toBeLessThan(pressure.a.incoming);
  switch (job) {
    case 'barbarian':
      expect(shell.a.casts.berserk).toBeGreaterThan(0);
      expect(pressure.b.interrupts).toBeGreaterThan(0);
      break;
    case 'paladin':
      expect(shell.a.windowHits).toContain('verdict');
      expect(pressure.b.healing).toBeGreaterThan(0);
      break;
    case 'assassin':
      expect(shell.a.windowHits).toContain('eviscerate');
      expect(pressure.b.controlMs).toBeGreaterThan(0);
      expect(pressure.b.interrupts).toBeGreaterThan(0);
      break;
    case 'necromancer':
      expect(pressure.a.healing).toBeGreaterThan(0);
      expect(shell.b.petHits).toBeGreaterThan(0);
      break;
    case 'druid':
      expect(pressure.a.controlMs).toBeGreaterThan(0);
      expect(pressure.b.casts.maul).toBeGreaterThan(0);
      expect(pressure.b.healing).toBeGreaterThan(0);
      break;
  }
});

it('uses roots to delay the advancing pressure enemy and open time to back away', async () => {
  const stats = await provision('druid', builds.druid[0]);
  const measure = (root: boolean) => {
    const battle = createMillCombat(stats, encounters.pressure);
    let playerZ = 7.8;
    let enemyZ = 0;
    const at = (moving = false) => ({ ...front, player: { x: 0, z: playerZ }, enemy: { x: 0, z: enemyZ }, playerMoving: moving });
    const tickMs = 50;
    const speed = fieldCreatures.frostHeron.speed;
    const stopRange = Math.min(encounters.pressure.enemyRange * 0.78, stats.basicRange * 0.86);
    battle.engage();
    if (root) expect(battle.attack(at(), 'roots')).toContainEqual(expect.objectContaining({ type: 'player-start', skillKey: 'roots' }));
    for (let ms = 0; ms < 5_000; ms += tickMs) {
      const state = battle.read();
      const moving = ms >= 700 && ms < 1_300;
      if (moving) playerZ += 3 * tickMs / 1_000;
      enemyZ += Math.min(Math.max(0, playerZ - enemyZ - stopRange), speed * state.enemyMovementMultiplier! * tickMs / 1_000);
      if (battle.step(tickMs, at(moving)).some(event => event.type === 'enemy-warn')) return battle.read().elapsedMs;
    }
    throw new Error('The heron did not reach its warning range');
  };
  const withoutRoots = measure(false);
  const withRoots = measure(true);
  if (process.env.AGY_BUILD_COMPARISON === '1') process.stdout.write(JSON.stringify({ withoutRoots, withRoots }) + '\n');
  expect(withRoots - withoutRoots).toBeGreaterThan(2_000);
});
