export interface ActorDefinition { id: string; name: string; maxHealth: number; maxResource: number }
export type Effect =
  | { type: 'damage'; amount: number }
  | { type: 'resource'; amount: number }
  | { type: 'interrupt'; lockMs: number }
  | { type: 'control'; group: string; durationMs: number; exclusiveKey?: string }
  | { type: 'cleanse'; group?: string }
  | { type: 'modifier'; kind: 'attack' | 'defense'; multiplier: number; durationMs: number };
export interface SkillDefinition {
  id: string; name: string; target: 'self' | 'enemy'; school: string[];
  castMs: number; gcdMs: number; cooldownMs: number; cost: number;
  categoryId?: string; categoryCooldownMs?: number;
  prevention: 'silence' | 'none'; interruptible: boolean;
  controlGroup?: string; usableWhileControlled?: boolean; usableWhileCasting?: boolean; effects: Effect[];
}
export interface CastSnapshot { skillId: string; targetId: string; startedAt: number; endsAt: number; gcdToken: number }
export interface AuraSnapshot { id: number; skillId: string; sourceId: string; expiresAt: number; group?: string; kind: 'control' | 'attack' | 'defense'; multiplier?: number; exclusiveKey?: string }
export interface DrSnapshot { group: string; level: number; activeCount: number; resetAt: number | null }
export interface ActorSnapshot {
  id: string; name: string; health: number; resource: number; cast: CastSnapshot | null;
  auras: AuraSnapshot[]; cooldowns: Record<string, number>; categoryCooldowns: Record<string, number>;
  schoolLocks: Record<string, number>; gcdUntil: number; dr: DrSnapshot[];
}
export interface CombatEvent { at: number; type: string; actorId: string; targetId?: string; skillId?: string; detail?: string }
export interface DamageResolution { amount:number; outcome:'hit'|'miss'|'critical' }
type DamagePolicy = (actorId:string,targetId:string,skillId:string,amount:number)=>DamageResolution;
export type Command = { type: 'cast'; actorId: string; skillId: string; targetId?: string } | { type: 'cancel'; actorId: string };
type Actor = ActorSnapshot & { gcdToken: number };
const copy = <T>(value: T): T => structuredClone(value);
const validNumber = (n: number) => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER / 4;
const validTime = (n: number) => validNumber(n) && Number.isSafeInteger(n);
const validId = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && !['__proto__', 'constructor', 'prototype'].includes(s);

/** Deterministic lab adapter. Default has no RNG, channels, NPC rules or complete WoW damage.
 * Expiry before launch, ordered effects and same-time actor order are original.
 */
export class PvpCombat {
  private now = 0;
  private actors: Actor[];
  private resourceCaps: Map<string, number>;
  private skills: SkillDefinition[];
  private events: CombatEvent[] = [];
  private serial = 0;
  private damagePolicy?: DamagePolicy;
  // Optional world-owned eligibility query; default preserves archived source/lab policy.
  private eligibility?: (actorId: string, skillId: string, targetId: string, atMs: number) => string | undefined;
  constructor(config: { actors: ActorDefinition[]; skills: SkillDefinition[];
    damagePolicy?: DamagePolicy;
    eligibility?: (actorId: string, skillId: string, targetId: string, atMs: number) => string | undefined }) {
    if (!config || !Array.isArray(config.actors) || !Array.isArray(config.skills)) throw new Error('Invalid combat config');
    const ids = new Set<string>();
    for (const a of config.actors) {
      if (!a || !validId(a.id) || ids.has(a.id) || typeof a.name !== 'string' || !validNumber(a.maxHealth) || a.maxHealth === 0 || !validNumber(a.maxResource)) throw new Error('Invalid actor');
      ids.add(a.id);
    }
    ids.clear();
    for (const s of config.skills) {
      if (!s || !validId(s.id) || ids.has(s.id) || typeof s.name !== 'string' || !['self', 'enemy'].includes(s.target)
        || !['silence', 'none'].includes(s.prevention) || typeof s.interruptible !== 'boolean'
        || !Array.isArray(s.school) || !s.school.length || !s.school.every(validId)
        || ![s.castMs, s.gcdMs, s.cooldownMs, s.categoryCooldownMs ?? 0].every(validTime) || !validNumber(s.cost)
        || (s.categoryId !== undefined && !validId(s.categoryId)) || (!s.categoryId && (s.categoryCooldownMs ?? 0) > 0)
        || ('channelMs' in s) || ('channel' in s) || ('channelled' in s) || ('channeled' in s) || !Array.isArray(s.effects)
        || (s.usableWhileCasting && (s.castMs > 0 || s.gcdMs > 0))) throw new Error('Invalid skill / unsupported channel');
      // A source spell hit advances DR once, not once per aura effect. Until
      // multi-aura spell application is modeled, reject that unsupported shape.
      if (s.effects.filter(e => e?.type === 'control').length > 1) throw new Error('Unsupported multi-control spell');
      for (const e of s.effects) {
        if (!e) throw new Error('Invalid effect');
        if (e.type === 'damage' && validNumber(e.amount)) continue;
        if (e.type === 'resource' && s.target === 'self' && validNumber(e.amount)) continue;
        if (e.type === 'interrupt' && validTime(e.lockMs)) continue;
        if (e.type === 'control' && s.target === 'enemy' && validId(e.group) && validTime(e.durationMs) && e.durationMs > 0
          && (e.exclusiveKey === undefined || validId(e.exclusiveKey))) continue;
        if (e.type === 'cleanse' && (e.group === undefined || validId(e.group))) continue;
        if (e.type === 'modifier' && ['attack', 'defense'].includes(e.kind) && validNumber(e.multiplier) && e.multiplier <= 100 && validTime(e.durationMs) && e.durationMs > 0) continue;
        throw new Error('Invalid effect');
      }
      ids.add(s.id);
    }
    this.eligibility = config.eligibility;
    this.damagePolicy = config.damagePolicy;
    this.skills = copy(config.skills);
    this.resourceCaps = new Map(config.actors.map(a => [a.id, a.maxResource]));
    this.actors = config.actors.map(a => ({ id: a.id, name: a.name, health: a.maxHealth, resource: a.maxResource,
      // User-defined IDs are dictionary keys, including names such as toString.
      // Never inherit Object.prototype values when reading timers.
      cast: null, auras: [], cooldowns: Object.create(null), categoryCooldowns: Object.create(null), schoolLocks: Object.create(null), gcdUntil: 0, gcdToken: 0, dr: [] }));
  }
  get time(): number { return this.now; }
  get eventCount(): number { return this.events.length; }
  eventsSince(cursor: number): CombatEvent[] {
    if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > this.events.length) throw new Error('Invalid event cursor');
    return copy(this.events.slice(cursor));
  }
  snapshot(includeEvents = true): { now: number; actors: ActorSnapshot[]; events: CombatEvent[] } {
    return copy({ now: this.now, actors: this.actors.map(({ gcdToken: _, ...a }) => a), events: includeEvents ? this.events : [] });
  }
  private emit(type: string, a: Actor, skillId?: string, targetId?: string, detail?: string) {
    this.events.push({ at: this.now, type, actorId: a.id, skillId, targetId, detail });
  }
  private cancel(a: Actor, reason: string) {
    if (!a.cast) return;
    const c = a.cast;
    if (a.gcdToken === c.gcdToken) a.gcdUntil = Math.min(a.gcdUntil, this.now);
    a.cast = null;
    this.emit('cast-cancelled', a, c.skillId, c.targetId, reason);
  }
  private removeAura(a: Actor, aura: AuraSnapshot, reason: string) {
    a.auras = a.auras.filter(x => x.id !== aura.id);
    if (aura.group) {
      const dr = a.dr.find(x => x.group === aura.group)!;
      dr.activeCount--;
      if (!dr.activeCount) dr.resetAt = this.now;
    }
    this.emit('aura-removed', a, aura.skillId, a.id, `${reason}:${aura.kind}:${aura.group ?? ''}`);
  }
  private blocked(a: Actor, s: SkillDefinition): string | undefined {
    if (a.health <= 0) return 'dead';
    if (!s.usableWhileControlled && a.auras.some(x => x.kind === 'control')) return 'controlled';
    if (s.prevention === 'silence' && s.school.some(x => (a.schoolLocks[x] ?? 0) > this.now)) return 'school-locked';
    if ((a.cooldowns[s.id] ?? 0) > this.now) return 'cooldown';
    if (s.categoryId && (a.categoryCooldowns[s.categoryId] ?? 0) > this.now) return 'category-cooldown';
    if (a.resource < s.cost) return 'resource';
    if (s.effects.some(e => e.type === 'resource') && a.resource >= this.resourceCaps.get(a.id)!) return 'resource-full';
  }
  execute(command: Command): { ok: boolean; reason?: string } {
    if (!command || !['cast', 'cancel'].includes(command.type)) return { ok: false, reason: 'invalid-command' };
    const a = this.actors.find(x => x.id === command.actorId);
    if (!a) return { ok: false, reason: 'actor' };
    if (a.health <= 0) return { ok: false, reason: 'dead' };
    if (command.type === 'cancel') {
      if (!a.cast) return { ok: false, reason: 'no-cast' };
      this.cancel(a, 'manual'); return { ok: true };
    }
    const s = this.skills.find(x => x.id === command.skillId);
    if (!s) return { ok: false, reason: 'skill' };
    const t = s.target === 'self' ? a : this.actors.find(x => x.id === command.targetId && x !== a);
    if (!t || t.health <= 0 || (s.target === 'self' && command.targetId !== undefined && command.targetId !== a.id)) return { ok: false, reason: 'target' };
    const reason = this.eligibility?.(a.id, s.id, t.id, this.now) ?? this.blocked(a, s) ?? (a.cast && !s.usableWhileCasting ? 'casting' : undefined) ?? (s.gcdMs > 0 && a.gcdUntil > this.now ? 'gcd' : undefined);
    if (reason) return { ok: false, reason };
    const token = ++this.serial;
    if (s.gcdMs > 0) { a.gcdUntil = this.now + s.gcdMs; a.gcdToken = token; }
    this.emit('cast-started', a, s.id, t.id);
    if (s.castMs > 0) a.cast = { skillId: s.id, targetId: t.id, startedAt: this.now, endsAt: this.now + s.castMs, gcdToken: token };
    else this.launch(a, t, s);
    return { ok: true };
  }
  advanceTo(timeMs: number): void {
    if (!validTime(timeMs) || timeMs < this.now) throw new Error('Invalid time');
    while (true) {
      const next = Math.min(...this.actors.flatMap(a => [...a.auras.map(x => x.expiresAt), ...(a.cast ? [a.cast.endsAt] : [])]));
      if (next > timeMs) break;
      this.now = next;
      for (const a of this.actors) for (const aura of [...a.auras]) if (aura.expiresAt <= next) this.removeAura(a, aura, 'expired');
      for (const a of this.actors) if (a.cast && a.cast.endsAt <= next) {
        const c = a.cast;
        if (this.eligibility?.(a.id, c.skillId, c.targetId, this.now) === 'moving') { this.cancel(a, 'movement'); continue; }
        a.cast = null;
        const t = this.actors.find(x => x.id === c.targetId)!;
        this.launch(a, t, this.skills.find(x => x.id === c.skillId)!);
      }
    }
    this.now = timeMs;
    for (const a of this.actors) if (a.cast && this.eligibility?.(a.id, a.cast.skillId, a.cast.targetId, this.now) === 'moving') this.cancel(a, 'movement');
  }
  private launch(a: Actor, t: Actor, s: SkillDefinition) {
    const reason = this.eligibility?.(a.id, s.id, t.id, this.now) ?? this.blocked(a, s) ?? (t.health <= 0 ? 'target-dead' : undefined);
    if (reason) { this.emit('cast-failed', a, s.id, t.id, reason); return; }
    a.resource -= s.cost;
    a.cooldowns[s.id] = Math.max(a.cooldowns[s.id] ?? 0, this.now + s.cooldownMs);
    if (s.categoryId) a.categoryCooldowns[s.categoryId] = Math.max(a.categoryCooldowns[s.categoryId] ?? 0, this.now + (s.categoryCooldownMs ?? 0));
    this.emit('cast-launched', a, s.id, t.id);
    for (const e of s.effects) {
      if (t.health <= 0) break;
      if (e.type === 'damage') {
        const resolved=this.damagePolicy?.(a.id,t.id,s.id,e.amount)??{amount:e.amount,outcome:'hit'};
        if(!validNumber(resolved.amount)||!['hit','miss','critical'].includes(resolved.outcome)||(resolved.outcome==='miss'&&resolved.amount!==0))throw new Error('Invalid damage policy result');
        if(resolved.outcome==='miss'){this.emit('attack-missed',a,s.id,t.id);continue;}
        if(resolved.outcome==='critical')this.emit('critical',a,s.id,t.id);
        const attack = a.auras.filter(x => x.kind === 'attack').reduce((v, x) => v * x.multiplier!, 1);
        const defense = t.auras.filter(x => x.kind === 'defense').reduce((v, x) => v * x.multiplier!, 1);
        const amount = Math.round(resolved.amount * attack * defense);
        t.health = Math.max(0, t.health - amount);
        this.emit('damage', a, s.id, t.id, String(amount));
        if (!t.health) { this.cancel(t, 'death'); for (const aura of [...t.auras]) this.removeAura(t, aura, 'death'); this.emit('death', t); }
      } else if (e.type === 'resource') {
        const before = a.resource;
        a.resource = Math.min(this.resourceCaps.get(a.id)!, a.resource + e.amount);
        this.emit('resource-restored', a, s.id, a.id, String(a.resource - before));
      } else if (e.type === 'interrupt') {
        const castSkill = t.cast && this.skills.find(x => x.id === t.cast!.skillId);
        if (castSkill && castSkill.interruptible && castSkill.prevention === 'silence') {
          this.cancel(t, 'interrupt');
          for (const school of castSkill.school) t.schoolLocks[school] = Math.max(t.schoolLocks[school] ?? 0, this.now + e.lockMs);
          this.emit('interrupted', a, s.id, t.id, castSkill.school.join(','));
        } else this.emit('interrupt-missed', a, s.id, t.id, 'no-interruptible-cast');
      } else if (e.type === 'cleanse') {
        for (const aura of [...t.auras]) if (aura.kind === 'control' && (!e.group || e.group === aura.group)) this.removeAura(t, aura, 'cleanse');
      } else if (e.type === 'control') {
        let dr = t.dr.find(x => x.group === e.group);
        if (!dr) { dr = { group: e.group, level: 0, activeCount: 0, resetAt: null }; t.dr.push(dr); }
        if (!dr.activeCount && dr.resetAt !== null && this.now - dr.resetAt > 15000) dr.level = 0;
        const factor = [1, .5, .25, 0][Math.min(dr.level, 3)];
        if (!factor) { this.emit('control-immune', a, s.id, t.id, e.group); continue; }
        // AzerothCore converts scaled duration to int32, truncating positive ms.
        // Hit advances DR even when truncation leaves no aura to register.
        const duration = Math.trunc(e.durationMs * factor);
        dr.level++;
        if (!duration) { this.emit('control-immune', a, s.id, t.id, `${e.group}:zero-duration`); continue; }
        // Source-qualified rank chains may exclude one another across casters.
        // Compute this hit's DR first; an immune hit never removes a live aura.
        for (const aura of [...t.auras]) if (aura.kind === 'control' && (
          (e.exclusiveKey !== undefined && aura.exclusiveKey === e.exclusiveKey)
          || (aura.skillId === s.id && aura.sourceId === a.id && aura.group === e.group))) this.removeAura(t, aura, 'refresh');
        dr.activeCount++; dr.resetAt = null;
        this.cancel(t, 'control');
        t.auras.push({ id: ++this.serial, skillId: s.id, sourceId: a.id, expiresAt: this.now + duration, group: e.group, kind: 'control',
          ...(e.exclusiveKey !== undefined ? { exclusiveKey: e.exclusiveKey } : {}) });
        this.emit('control-applied', a, s.id, t.id, `${e.group}:${duration}`);
      } else {
        for (const aura of [...t.auras]) if (aura.kind === e.kind && aura.sourceId === a.id && aura.skillId === s.id) this.removeAura(t, aura, 'refresh');
        t.auras.push({ id: ++this.serial, skillId: s.id, sourceId: a.id, expiresAt: this.now + e.durationMs, kind: e.kind, multiplier: e.multiplier });
        this.emit('modifier-applied', a, s.id, t.id, `${e.kind}:${e.multiplier}`);
      }
    }
  }
}
