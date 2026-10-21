import { PvpCombat, type SkillDefinition } from '.';
import { getCatalog } from '../../data/pvp/catalog';
export type StudyClass = 'rogue' | 'warrior' | 'paladin';
export interface SpellbookQualification { exists: boolean; removed: boolean; active: boolean; currentSpec: boolean; passive: boolean }
export type SpellbookRestrictions = Record<string, Record<number, Partial<SpellbookQualification>>>;
export interface StudyProfile { id: string; className: StudyClass | 'mage'; knownSpells: number[]; spellbook: Record<number, SpellbookQualification>; powerType: number; maxResource: number; stance: number }
export interface StudyConditions { los?: boolean; distanceYards?: number; facing?: boolean; targetKind?: string; stance?: number; powerType?: number }
type Result = { ok: boolean; reason?: string };
export class SourceDuel {
  private core: PvpCombat;
  private actors: StudyProfile[];
  private catalog = getCatalog();
  constructor(kind: StudyClass, restrictions: SpellbookRestrictions = {}) {
    if (!['rogue', 'warrior', 'paladin'].includes(kind)) throw new Error('Unknown study profile');
    const known = { rogue: [1766], warrior: [6552], paladin: [853, 5588, 5589, 10308] };
    this.actors = Array.from({ length: kind === 'paladin' ? 4 : 1 }, (_, i) => ({
      id: `p${i + 1}`, className: kind, knownSpells: [...known[kind]], spellbook: {}, powerType: { rogue: 3, warrior: 1, paladin: 0 }[kind],
      maxResource: { rogue: 100, warrior: 1000, paladin: 10000 }[kind], stance: kind === 'warrior' ? 19 : 0,
    }));
    this.actors.push({ id: 'mage', className: 'mage', knownSpells: [12826], spellbook: {}, powerType: 0, maxResource: 10000, stance: 0 });
    for (const actor of this.actors) for (const id of actor.knownSpells) {
      actor.spellbook[id] = { exists: true, removed: false, active: true, currentSpec: true, passive: false };
    }
    // A bounded fixture may only remove qualification from the fixed spellbook.
    // It cannot teach another spell, change a class/resource/stance, or enable a spell.
    const restrictive: SpellbookQualification = { exists: false, removed: true, active: false, currentSpec: false, passive: true };
    if (!restrictions || typeof restrictions !== 'object' || Array.isArray(restrictions)) throw new Error('Invalid spellbook override');
    for (const [actorId, spells] of Object.entries(restrictions)) {
      const actor = this.actors.find(a => a.id === actorId);
      if (!actor || !spells || typeof spells !== 'object' || Array.isArray(spells)) throw new Error('Invalid spellbook override');
      for (const [spellId, flags] of Object.entries(spells)) {
        const qualification = actor.spellbook[Number(spellId)];
        if (!qualification || String(Number(spellId)) !== spellId || !flags || typeof flags !== 'object' || Array.isArray(flags)) throw new Error('Invalid spellbook override');
        for (const [key, value] of Object.entries(flags)) {
          if (!Object.hasOwn(restrictive, key) || value !== restrictive[key as keyof SpellbookQualification]) throw new Error('Invalid spellbook override');
          qualification[key as keyof SpellbookQualification] = value as boolean;
        }
      }
    }
    const castProbe: SkillDefinition = { id: 'probe:cast', name: 'Synthetic frost cast probe', target: 'enemy', school: ['frost'],
      castMs: 2000, gcdMs: 1500, cooldownMs: 0, cost: 0, prevention: 'silence', interruptible: true, effects: [{ type: 'damage', amount: 200 }] };
    this.core = new PvpCombat({ actors: this.actors.map(a => ({ id: a.id, name: `${a.className} ${a.id}`, maxHealth: 2000, maxResource: a.maxResource })),
      skills: [castProbe, ...this.catalog.filter(s => s.status === 'executable' && s.skill).map(s => s.skill!)] });
  }
  profiles(): StudyProfile[] { return structuredClone(this.actors); }
  cast(actorId: string, spellId: number, targetId: string, conditions: StudyConditions = {}): Result {
    const actor = this.actors.find(a => a.id === actorId);
    if (!actor) return { ok: false, reason: 'actor' };
    const entry = this.catalog.find(s => s.id === spellId);
    if (!entry) return { ok: false, reason: 'unknown-spell' };
    if (actor.className !== entry.className) return { ok: false, reason: 'class' };
    if (!actor.knownSpells.includes(spellId)) return { ok: false, reason: 'unlearned-spell' };
    const qualification = actor.spellbook[spellId];
    if (!qualification?.exists) return { ok: false, reason: 'unlearned-spell' };
    if (qualification.removed) return { ok: false, reason: 'removed-spell' };
    if (!qualification.active) return { ok: false, reason: 'inactive-spell' };
    if (!qualification.currentSpec) return { ok: false, reason: 'wrong-spec' };
    if (qualification.passive) return { ok: false, reason: 'passive-spell' };
    if (!this.actors.some(a => a.id === targetId && a.id !== actorId)) return { ok: false, reason: 'target' };
    if (!conditions || typeof conditions !== 'object') return { ok: false, reason: 'invalid-context' };
    // These are fixed study preconditions, not a movement/LOS/class engine.
    const context = { los: true, distanceYards: 3, facing: true, targetKind: 'player', stance: actor.stance, powerType: actor.powerType, ...conditions };
    if (context.los !== true || context.facing !== true || context.targetKind !== 'player') return { ok: false, reason: 'fixed-target-conditions' };
    if (context.distanceYards !== 3) return { ok: false, reason: 'fixed-range' };
    if (context.stance !== actor.stance || context.powerType !== actor.powerType || actor.powerType !== entry.rawPowerType) return { ok: false, reason: 'profile-conditions' };
    if (entry.status !== 'executable' || !entry.skill) return { ok: false, reason: 'catalog-only' };
    return this.core.execute({ type: 'cast', actorId, skillId: entry.skill.id, targetId });
  }
  probe(actorId: string, action: 'cast' | 'cancel', targetId?: string): Result {
    if (actorId !== 'mage') return { ok: false, reason: 'probe-profile' };
    if (action === 'cancel') return this.core.execute({ type: 'cancel', actorId });
    if (action !== 'cast') return { ok: false, reason: 'probe-action' };
    return this.core.execute({ type: 'cast', actorId, skillId: 'probe:cast', targetId });
  }
  advanceTo(ms: number) { this.core.advanceTo(ms); }
  snapshot() { return this.core.snapshot(); }
}
