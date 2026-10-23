import { calculateDerivedStats } from '../combat/roFormula';
import { RO_JOBS } from '../../data/stats/jobs';
import type { RoBaseStats } from '../../data/stats/types';
import { PvpCombat, type SkillDefinition } from '../pvp';

export type StudyJob = 'swordsman' | 'magician';
export type StudyRole = 'warrior' | 'mage';
const integer = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max;
function requireInteger(n: number, min: number, max: number, name: string) {
  if (!integer(n, min, max)) throw new RangeError(`Invalid ${name}`);
}
export const STUDY_PROVENANCE = {
  wowCommit: '1b4717c9310a1e686064e63ebed1e80f1c61ced7',
  roCommit: 'e985006171d2eb320ee512a653f4c83aea3d81b6',
  roSkillGitBlob: '27c9e23729891169cd29fd0a68615f168a1623a0',
  status: 'source-study-only; raw candidates, not effective SpellInfo or official runtime',
  limits: 'No rewards, saving, equipment, learning qualification, spatial rules or frozen aura integration',
} as const;

/** Naked existing adapter subset, including job bonuses. 1..200 is a free
 * probe domain, not a legal stat-point build or a complete rAthena server. */
export function roStudy(stats: RoBaseStats, baseLv: number, jobLv: number, job: StudyJob) {
  if (!stats || !['str', 'agi', 'vit', 'int', 'dex', 'luk'].every(k => integer(stats[k as keyof RoBaseStats], 1, 200))) throw new RangeError('Invalid study stats');
  requireInteger(baseLv, 1, 99, 'baseLv'); requireInteger(jobLv, 1, 50, 'jobLv');
  if (job !== 'swordsman' && job !== 'magician') throw new RangeError('Invalid study job');
  const derived = calculateDerivedStats({ baseLv, jobLv, jobDef: RO_JOBS[job], baseStats: { ...stats }, equippedItems: [], cardLookup: {} });
  return { kind: 'ro-naked-adapter-subset' as const, legalBuildValidated: false, derived,
    castTimeRatio: 1 - derived.castTimeReductionRatio };
}

/** Pre-RE unmodified source terms: battle.cpp:6362-6387, skill.cpp:577-600.
 * Not final damage/healing; no target DEF, cards, passives, split or modifiers.
 * Blitz is the source base term before downstream hit-count processing,
 * explicitly Steel Crow rank 0 (not a claim about total multi-hit damage).
 * Input is total status after job bonuses, independently bounded to 1..1000
 * as a probe safety domain; this is not a source/legal-build stat cap. */
export function roSkillProbe(stats: RoBaseStats, baseLv: number, skillLv: number) {
  if (!stats || !['str', 'agi', 'vit', 'int', 'dex', 'luk'].every(k => integer(stats[k as keyof RoBaseStats], 1, 1000))) throw new RangeError('Invalid total status stats');
  requireInteger(baseLv, 1, 99, 'baseLv');
  requireInteger(skillLv, 1, 10, 'skillLv');
  return {
    landmineBaseDamage: skillLv <= 5 ? Math.trunc(skillLv * (stats.dex + 75) * (100 + stats.int) / 100) : null,
    landmineRankSupported: skillLv <= 5,
    blitzBeatBaseTerm: (Math.trunc(stats.dex / 10) + Math.trunc(stats.int / 2) + 40) * 2,
    healBaseAmount: Math.trunc((baseLv + stats.int) / 8) * (4 + 8 * skillLv),
    steelCrowRank: 0 as const,
    scope: 'unmodified-source-terms; input stats are total status values' as const,
  };
}

/** Unit.cpp:8381-8390,8986. Caller asserts frozen AND eligible Shatter spell;
 * a slow alone must be passed as frozen=false. No RNG or crit damage roll. */
export function frozenProbe(baseDamage: number, frozen: boolean, glyph: boolean, higherTarget: boolean, shatterRank: number, baseCrit: number) {
  if (!Number.isFinite(baseDamage) || baseDamage < 0 || baseDamage > 1e9 || !Number.isFinite(baseCrit) || baseCrit < 0 || baseCrit > 100
    || ![frozen, glyph, higherTarget].every(x => typeof x === 'boolean')) throw new RangeError('Invalid frozen probe');
  requireInteger(shatterRank, 0, 3, 'shatterRank');
  const multiplier = frozen ? (glyph && higherTarget ? 4 : 3) : 1;
  const critBonusPercentagePoints = frozen ? [0, 17, 34, 50][shatterRank] : 0;
  return { damage: baseDamage * multiplier, multiplier, critBonusPercentagePoints, critChance: Math.min(100, baseCrit + critBonusPercentagePoints),
    kind: 'conditional-calculation-only; no frozen aura' as const };
}

/** Base player_xp_for_level.sql at wowCommit, extracted in research inputs/
 * level-sources.json LEVEL-S3. Base table only, not effective live DB values. */
export const WOW_BASE_XP_THRESHOLDS: readonly number[] = Object.freeze([
  400,900,1400,2100,2800,3600,4500,5400,6500,7600,8700,9800,11000,12300,13600,15000,16400,17800,19300,20800,
  22400,24000,25500,27200,28900,30500,32200,33900,36300,38800,41600,44600,48000,51400,55000,58700,62400,66200,70200,74300,
  78500,82800,87100,91600,96300,101000,105800,110700,115700,120900,126100,131500,137000,142500,148200,154000,159900,165800,172000,290000,
  317000,349000,386000,428000,475000,527000,585000,648000,717000,1523800,1539600,1555700,1571800,1587900,1604200,1620700,1637400,1653900,1670800,
]);

/** Pure threshold arithmetic, no XP awards or character/resource mutation.
 * At cap, remainder is retained as an explicit probe policy, not GiveXP parity. */
export function levelingProbe(level: number, xp: number, gained: number, thresholds: readonly number[] = WOW_BASE_XP_THRESHOLDS) {
  if (!Array.isArray(thresholds) || !thresholds.length || thresholds.length > 1000 || !Array.from(thresholds).every(x => integer(x, 1, Number.MAX_SAFE_INTEGER))) throw new RangeError('Invalid thresholds');
  requireInteger(level, 1, thresholds.length + 1, 'level');
  requireInteger(xp, 0, Number.MAX_SAFE_INTEGER, 'xp'); requireInteger(gained, 0, Number.MAX_SAFE_INTEGER - xp, 'gained');
  let remainder = xp + gained;
  const initialLevel = level;
  while (level <= thresholds.length && remainder >= thresholds[level - 1]) remainder -= thresholds[level++ - 1];
  return { level, xp: remainder, levelsGained: level - initialLevel, capped: level === thresholds.length + 1,
    nextThreshold: thresholds[level - 1] ?? null, kind: 'threshold-probe-only' as const };
}

export interface StudySkill extends SkillDefinition { evidence: 'raw-source-candidate' | 'original-fixture'; sourceId?: number; caveat: string }
const common = { cooldownMs: 0, castMs: 0, gcdMs: 1500, cost: 0, target: 'enemy' as const, school: ['physical'], prevention: 'none' as const, interruptible: false };
export function sourceSkills(role: StudyRole): StudySkill[] {
  if (role !== 'warrior' && role !== 'mage') throw new RangeError('Invalid study role');
  const frost: StudySkill = { ...common, id: 'frostbolt', name: 'Frostbolt / raw candidate', school: ['frost'], castMs: 3000, cost: 110,
    prevention: 'silence', interruptible: true, effects: [{ type: 'damage', amount: 100 }], evidence: 'raw-source-candidate', sourceId: 42842,
    caveat: '100 damage fixture; 11% of fixture base mana 1000. No slow, talents, projectile or frozen aura.' };
  return [
    ...(role === 'warrior' ? [
      { ...common, id: 'strike', name: 'Study strike / original', effects: [{ type: 'damage' as const, amount: 100 }], evidence: 'original-fixture' as const, caveat: 'Original attack fixture, not a WoW skill.' },
      { ...common, id: 'pummel', name: 'Pummel / raw candidate', gcdMs: 0, cooldownMs: 10000, cost: 100,
        effects: [{ type: 'interrupt' as const, lockMs: 4000 }], evidence: 'raw-source-candidate' as const, sourceId: 6552, caveat: 'Raw rage 100 = display rage 10. Stance/equipment qualification not implemented; casting flag unverified and disabled.' },
    ] : [frost,
      { ...frost, id: 'ice-lance', name: 'Ice Lance / raw candidate', sourceId: 42914, castMs: 0, cost: 60, interruptible: false,
        caveat: '100 damage fixture; 6% of fixture base mana. No frozen interaction; use separate conditional probe.' },
      { ...frost, id: 'fire-probe', name: 'Fire probe / original', school: ['fire'], cost: 100, evidence: 'original-fixture' as const, sourceId: undefined,
        caveat: 'Original alternative-school cast fixture; not a source spell.' },
      { ...common, id: 'counterspell', name: 'Counterspell / raw candidate', school: ['arcane'], prevention: 'silence' as const,
        gcdMs: 0, cooldownMs: 24000, cost: 90, effects: [{ type: 'interrupt' as const, lockMs: 8000 }], evidence: 'raw-source-candidate' as const,
        sourceId: 2139, caveat: '9% fixture base mana; casting flag unverified and disabled. No Improved Counterspell silence.' },
    ]),
    { ...common, id: 'guard', name: 'Study guard / original', target: 'self', gcdMs: 0, cooldownMs: 30000, usableWhileCasting: true,
      effects: [{ type: 'modifier', kind: 'defense', multiplier: 0.5, durationMs: 3000 }], evidence: 'original-fixture', caveat: 'Original defense fixture; not Shield Wall, resilience or reflection.' },
  ];
}

/** Original deterministic two-actor harness; source candidates keep raw labels.
 * HP/resource 1000, damage 100, enemy cadence 8s and 120s cap are fixtures.
 * No RO stat can change these WoW clocks. No automatic attacks or rewards. */
export class SourceSession {
  private combat!: PvpCombat;
  private role: StudyRole;
  private nextEnemyAt = 0;
  private status: 'running' | 'death' | 'timeout' = 'running';
  skills!: StudySkill[];
  constructor(role: StudyRole = 'warrior') { this.role = role; this.reset(role); }
  reset(role: StudyRole = this.role) {
    const skills = sourceSkills(role);
    this.role = role; this.skills = skills; this.nextEnemyAt = 0; this.status = 'running';
    const enemy = sourceSkills('mage')[0];
    this.combat = new PvpCombat({ actors: [
      { id: 'player', name: role, maxHealth: 1000, maxResource: 1000 },
      { id: 'enemy', name: 'Scripted source candidate mage', maxHealth: 1000, maxResource: 1000 },
    ], skills: [...skills.map(s => ({ ...s, id: `player/${s.id}` })), { ...enemy, id: 'enemy/frostbolt' }] });
    this.enemyTurn();
    return this.snapshot();
  }
  private enemyTurn() {
    this.combat.execute({ type: 'cast', actorId: 'enemy', skillId: 'enemy/frostbolt', targetId: 'player' });
    this.nextEnemyAt += 8000;
  }
  private updateStatus() {
    const s = this.combat.snapshot();
    if (s.actors.some(a => a.health === 0)) this.status = 'death';
    else if (s.now >= 120000) this.status = 'timeout';
  }
  cast(skillId: string) {
    if (this.status !== 'running') return { ok: false, reason: this.status };
    if (!this.skills.some(s => s.id === skillId)) return { ok: false, reason: 'skill' };
    const result = this.combat.execute({ type: 'cast', actorId: 'player', skillId: `player/${skillId}`, targetId: skillId === 'guard' ? 'player' : 'enemy' });
    this.updateStatus(); return result;
  }
  cancel() {
    if (this.status !== 'running') return { ok: false, reason: this.status };
    return this.combat.execute({ type: 'cancel', actorId: 'player' });
  }
  step(deltaMs: number) {
    requireInteger(deltaMs, 0, 120000, 'deltaMs');
    if (this.status !== 'running') return this.snapshot();
    const target = Math.min(120000, this.combat.snapshot().now + deltaMs);
    // Stop at each cast/aura event before testing death, so large steps and
    // small steps produce the same terminal time and event order.
    while (this.combat.snapshot().now < target && this.status === 'running') {
      const s = this.combat.snapshot();
      const next = Math.min(target, this.nextEnemyAt, ...s.actors.flatMap(a => [
        ...(a.cast ? [a.cast.endsAt] : []), ...a.auras.map(x => x.expiresAt),
      ]));
      this.combat.advanceTo(next); this.updateStatus();
      if (this.status === 'running' && next === this.nextEnemyAt) this.enemyTurn();
    }
    return this.snapshot();
  }
  snapshot() {
    return { ...this.combat.snapshot(), role: this.role, status: this.status, skills: structuredClone(this.skills), provenance: { ...STUDY_PROVENANCE },
      resourceUnit: this.role === 'warrior' ? 'raw-rage (10 raw = 1 display)' : 'mana; fixture baseMana=1000',
      frozenIntegrated: false as const, rewardsEnabled: false as const };
  }
}
