/** Port of pinned SpellMgr.cpp:107-398. Symbolic inputs must be derived from
 * verified effective SpellInfo; this classifier does not infer positivity. */
export type DrFamily = 'generic' | 'event' | 'mage' | 'warrior' | 'warlock' | 'priest' | 'druid' | 'rogue' | 'hunter' | 'paladin' | 'shaman' | 'potion' | 'deathknight' | 'pet';
export type Mechanic = 'charm' | 'silence' | 'sleep' | 'sapped' | 'polymorph' | 'shackle' | 'knockout' | 'disarm' | 'fear' | 'stun' | 'banish' | 'root' | 'horror' | 'other';
export type DrGroup = 'none' | 'limit-only' | 'taunt' | 'controlled-stun' | 'stun' | 'opening-stun' | 'cyclone' | 'charge' | 'root' | 'controlled-root' | 'dragons-breath' | 'mind-control' | 'silence' | 'sleep' | 'disorient' | 'disarm' | 'fear' | 'banish' | 'horror' | 'scatter-shot' | 'entrapment';
export interface DrSpell {
  id: number; positive: boolean | undefined; family: DrFamily; flags: readonly [number, number, number];
  icon: number; visual: number; mechanics: readonly Mechanic[]; tauntAura: boolean;
}
export type DrRule = { supported: false; reason: string } | {
  supported: true; group: DrGroup; type: 'NONE' | 'PLAYER' | 'ALL'; durationLimited: boolean;
  capMs: number; maxLevel: 'IMMUNE' | 'TAUNT_IMMUNE';
};
const families: readonly string[] = ['generic', 'event', 'mage', 'warrior', 'warlock', 'priest', 'druid', 'rogue', 'hunter', 'paladin', 'shaman', 'potion', 'deathknight', 'pet'];
const mechanics: readonly string[] = ['charm', 'silence', 'sleep', 'sapped', 'polymorph', 'shackle', 'knockout', 'disarm', 'fear', 'stun', 'banish', 'root', 'horror', 'other'];
const limited: readonly DrGroup[] = ['banish', 'controlled-stun', 'controlled-root', 'cyclone', 'disorient', 'entrapment', 'fear', 'horror', 'mind-control', 'opening-stun', 'root', 'stun', 'sleep', 'limit-only'];
const all: readonly DrGroup[] = ['taunt', 'controlled-stun', 'stun', 'opening-stun', 'cyclone', 'charge'];
const uint = (x: number) => Number.isInteger(x) && x >= 0 && x <= 0xffffffff;

function groupFor(s: DrSpell, triggered: boolean): DrGroup {
  if (s.positive) return 'none';
  if (s.tauntAura) return 'taunt';
  const [a, b, c] = s.flags;
  switch (s.family) {
    case 'generic':
      if ((s.visual === 2816 && s.icon === 15) || s.id === 47481) return 'controlled-stun';
      if (s.id === 7074) return 'none';
      break;
    case 'event': return 'none';
    case 'mage':
      if (s.id === 12494 || s.id === 55080) return 'root';
      if (s.icon === 2939 && s.visual === 9963) return 'controlled-stun';
      if (s.icon === 193) return 'controlled-root';
      if (a & 0x800000) return 'dragons-breath';
      break;
    case 'warrior':
      if (a & 0x2) return 'limit-only';
      if (s.id === 23694) return 'root';
      if (a & 0x01000000) return 'charge';
      break;
    case 'warlock':
      if ((a & 0x80000000) || (b & 0x200)) return 'limit-only';
      if (b & 0x10000000) return 'fear';
      break;
    case 'druid':
      if (a & 0x20000) return 'opening-stun';
      if (b & 0x20) return 'cyclone';
      if (a & 0x200) return 'controlled-root';
      if (a & 0x400) return 'limit-only';
      if (s.id === 45334) return 'none';
      break;
    case 'rogue':
      if (a & 0x8) return 'disorient';
      if (a & 0x1000000) return 'fear';
      if (a & 0x400) return 'opening-stun';
      if (s.icon === 163) return 'limit-only';
      break;
    case 'hunter':
      if ((a & 0x400) && s.icon === 538) return 'limit-only';
      if ((a & 0x40000) && s.icon === 132) return 'scatter-shot';
      if (s.visual === 7484 && s.icon === 20) return 'entrapment';
      if ((b & 0x1000) && s.icon === 1721) return 'disorient';
      if (a & 0x8) return 'disorient';
      break;
    case 'paladin':
      if (a & 0x100000) return 'limit-only';
      if ((b & 0x804000) && s.icon === 309) return 'fear';
      break;
    case 'shaman': if (c & 0x4000) return 'controlled-root'; break;
    case 'deathknight':
      if (s.icon === 2797) return 'disorient';
      if ((a & 0x10000000) && s.icon === 2285) return 'limit-only';
      break;
  }
  const has = (...values: Mechanic[]) => values.some(x => s.mechanics.includes(x));
  if (has('charm')) return 'mind-control';
  if (has('silence')) return 'silence';
  if (has('sleep')) return 'sleep';
  if (has('sapped', 'polymorph', 'shackle')) return 'disorient';
  if (has('knockout') && s.icon !== 292) return 'disorient';
  if (has('disarm')) return 'disarm';
  if (has('fear')) return 'fear';
  if (has('stun')) return triggered ? 'stun' : 'controlled-stun';
  if (has('banish')) return 'banish';
  if (has('root')) return triggered ? 'root' : 'controlled-root';
  if (has('horror')) return 'horror';
  return 'none';
}

function capFor(s: DrSpell, group: DrGroup): number {
  if (!limited.includes(group)) return 0;
  const [a, b, c] = s.flags;
  switch (s.family) {
    case 'druid': if (a & 0x400) return 40000; break;
    case 'hunter':
      if (b & 0x1000) return 6000;
      if (a & 0x400) return 120000;
      break;
    case 'paladin': if (a & 0x4) return 6000; break;
    case 'warlock':
      if (b & 0x8000000) return 6000;
      if (c & 0x800) return 12000;
      if (b & 0x200) return 120000;
      if (a & 0x400000) return 12000;
      break;
  }
  return 10000;
}

export function classifyDr(s: DrSpell, triggered: boolean): DrRule {
  if (!s || typeof s.positive !== 'boolean' || typeof s.tauntAura !== 'boolean' || typeof triggered !== 'boolean'
    || !uint(s.id) || !uint(s.icon) || !uint(s.visual) || !families.includes(s.family)
    || !Array.isArray(s.flags) || s.flags.length !== 3 || !s.flags.every(uint)
    || !Array.isArray(s.mechanics) || !s.mechanics.every(x => mechanics.includes(x))) {
    return { supported: false, reason: 'unproven-or-invalid-dr-input' };
  }
  const group = groupFor(s, triggered);
  return { supported: true, group, type: ['none', 'limit-only'].includes(group) ? 'NONE' : all.includes(group) ? 'ALL' : 'PLAYER',
    durationLimited: limited.includes(group), capMs: capFor(s, group), maxLevel: group === 'taunt' ? 'TAUNT_IMMUNE' : 'IMMUNE' };
}

/** Fixed player targets/casters, no duration modifiers. Unknown/sentinel duration
 * and NPC taunt progression are deliberately blocked. */
export function pvpDuration(rule: DrRule, baseMs: number, level: number): number | null {
  if (!rule.supported || rule.group === 'taunt' || !Number.isSafeInteger(baseMs) || baseMs < 0
    || !Number.isSafeInteger(level) || level < 0) return null;
  const capped = rule.capMs > 0 ? Math.min(baseMs, rule.capMs) : baseMs;
  return Math.trunc(capped * (rule.type === 'NONE' ? 1 : [1, .5, .25, 0][Math.min(level, 3)]));
}
