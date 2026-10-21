import type { SkillDefinition } from '../../systems/pvp';
import { classifyDr, pvpDuration, type DrRule, type DrFamily, type Mechanic } from '../../systems/pvp/dr.ts';
import bundle from './generated/ac-sql.json' with { type: 'json' };
import sourceLock from '../../../tools/azerothcore/effective-source-lock.json' with { type: 'json' };

export type Scalar = { kind: 'value'; value: number; unit: string } | { kind: 'missing'; unit: string }
  | { kind: 'sentinel'; raw: -1; meaning: 'infinite'; unit: string }
  | { kind: 'unsupported'; raw: unknown; unit: string };
export interface CatalogEntry {
  id: number; name: string; rank: number; className: string; rawPowerType: number; rawCost: number;
  duration: Scalar; castTime: Scalar; gcd: Scalar; cooldown: Scalar; categoryCooldown: Scalar;
  dr: DrRule; status: 'catalog-only' | 'executable'; blockers: string[]; skill?: SkillDefinition;
  rawCostPercent: number; categoryId: number; rangeMin: Scalar; rangeMax: Scalar;
  raw: Readonly<Record<string, number | string>>; trace: string[];
  drBasis: 'raw-export' | 'effective-fixed-config';
}
export const SOURCE_IDENTITY = {
  kind: 'AC_SQL_EXPORT', coreCommit: '1b4717c9310a1e686064e63ebed1e80f1c61ced7',
  archiveSha256: '2085d3fd22f7cf1b8810999567dbd531a473511cb4462fef75bc42f4dce51b2d',
  client12340Attested: false,
} as const;
export function readScalar(raw: unknown, unit: string): Scalar {
  if (raw === undefined) return { kind: 'missing', unit };
  if (raw === -1 && unit === 'ms') return { kind: 'sentinel', raw: -1, meaning: 'infinite', unit };
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && (unit !== 'ms' || Number.isSafeInteger(raw))) {
    return { kind: 'value', value: raw, unit };
  }
  return { kind: 'unsupported', raw, unit };
}

type RawRow = Record<string, number | string>;
const tables = bundle.tables as unknown as Record<string, { rows: Record<string, RawRow> }>;
const familyNames: Record<number, DrFamily> = { 0: 'generic', 1: 'event', 3: 'mage', 4: 'warrior', 5: 'warlock', 6: 'priest', 7: 'druid', 8: 'rogue', 9: 'hunter', 10: 'paladin', 11: 'shaman', 13: 'potion', 15: 'deathknight', 17: 'pet' };
// SharedDefines.h:1311-1352; unrelated but known mechanics use the source fallback.
const mechanicNames: Partial<Record<number, Mechanic>> = { 1: 'charm', 3: 'disarm', 5: 'fear', 7: 'root', 9: 'silence', 10: 'sleep', 12: 'stun', 14: 'knockout', 17: 'polymorph', 18: 'banish', 20: 'shackle', 24: 'horror', 30: 'sapped' };
const n = (r: RawRow, field: string) => typeof r[field] === 'number' ? r[field] as number : NaN;
export const FIXED_CONFIGURATION = Object.freeze({ ...sourceLock.configuration });
const eligible = [853, 5588, 5589, 10308, 1766, 6552];
const equalRow = (a: RawRow | undefined, b: RawRow | undefined) => !!a && !!b
  && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k]);

/** An audited row is executable only in this named research fixture. This is
 * an explicit selected-key projection, not a SQL interpreter or server build. */
export function fixedRowMatches(row: RawRow, joins: Record<string, RawRow>): boolean {
  const id = n(row, 'ID');
  const expected = sourceLock.selectedRawRows as Record<string, RawRow>;
  const expectedJoins = sourceLock.selectedJoins as Record<string, Record<string, RawRow>>;
  const c = sourceLock.configuration;
  return eligible.includes(id) && sourceLock.coreCommit === SOURCE_IDENTITY.coreCommit
    && bundle.canonicalDigest === sourceLock.rawCanonicalDigest
    && c.name === 'fixed-player-no-scripts-v1' && c.scripts === 'none' && c.modules === 'none'
    && c.perScriptOverrides.length === 0 && c.moduleSources.length === 0
    && c.addScriptsList.length === 0 && c.addScriptsInclude.length === 0
    && !c.cmakeHookInjection && !c.dynamicScriptLoading && c.globalSpellCustomAttrHookInstances.length === 0
    && c.baseMana === 10000 && c.distanceYards === 3 && c.lineOfSight && c.facing && c.targets === 'players'
    && c.hit && !c.immunity && c.talents.length === 0 && c.glyphs.length === 0 && c.equipmentModifiers.length === 0
    && c.hastePercent === 0 && !c.passiveResourceRegeneration && c.otherAuraStates.length === 0
    && (n(row, 'Effect_1') !== 6 || sourceLock.hammerOfJusticeRankChain.includes(id))
    && equalRow(row, expected[String(id)]) && Object.keys(expectedJoins[String(id)] ?? {}).length === 3
    && Object.entries(expectedJoins[String(id)] ?? {}).every(([table, r]) => equalRow(joins[table], r));
}

function rawDr(row: RawRow): DrRule {
  // Bounded subset of SpellInfo::_IsPositiveEffect: no immune shield/stealth or
  // early positive effects; selected effect0 targets an enemy (target enum6).
  // This is a raw-export projection, never a claim that DB custom attrs ran.
  const hostileShape = n(row, 'ImplicitTargetA_1') === 6 && n(row, 'Effect_3') === 0 && (
    (n(row, 'Effect_1') === 68 && n(row, 'Effect_2') === 0)
    || (n(row, 'Effect_1') === 6 && n(row, 'EffectAura_1') === 12 && n(row, 'Effect_2') === 0)
    || (n(row, 'Effect_1') === 6 && n(row, 'EffectAura_1') === 5 && n(row, 'Effect_2') === 6 && n(row, 'EffectAura_2') === 56));
  const values = [n(row, 'Mechanic'), ...[1, 2, 3].filter(i => n(row, `Effect_${i}`) > 0).map(i => n(row, `EffectMechanic_${i}`))];
  if (values.some(x => !Number.isInteger(x) || x < 0 || x > 36)) return { supported: false, reason: 'unknown-mechanic' };
  return classifyDr({ id: n(row, 'ID'), positive: hostileShape ? false : undefined, family: familyNames[n(row, 'SpellClassSet')],
    flags: [n(row, 'SpellClassMask_1'), n(row, 'SpellClassMask_2'), n(row, 'SpellClassMask_3')],
    icon: n(row, 'SpellIconID'), visual: n(row, 'SpellVisualID_1'), tauntAura: false,
    mechanics: values.filter(x => x !== 0).map(x => mechanicNames[x] ?? 'other') }, false);
}

export function getCatalog(): CatalogEntry[] {
  if (bundle.sourceKind !== SOURCE_IDENTITY.kind || bundle.source.archiveSha256 !== SOURCE_IDENTITY.archiveSha256) throw new Error('Unpinned source bundle');
  return [...bundle.selectedIds].sort((a, b) => a - b).map(id => {
    const row = tables.spell_dbc.rows[String(id)];
    if (!row) throw new Error('Missing selected spell');
    const join = (table: string, field: string, column: string): unknown => {
      const key = n(row, field);
      return key === 0 ? 0 : tables[table]?.rows[String(key)]?.[column];
    };
    const joins: Record<string, RawRow> = {};
    for (const [table, field] of [['spellduration_dbc','DurationIndex'], ['spellcasttimes_dbc','CastingTimeIndex'], ['spellrange_dbc','RangeIndex']]) {
      joins[table] = tables[table]?.rows[String(row[field])];
    }
    const fixed = fixedRowMatches(row, joins);
    const blockers: string[] = [];
    if (!fixed && eligible.includes(id)) blockers.push('fixed-source-or-preconditions-mismatch');
    if ([118,12824,12825,12826].includes(id)) blockers.push('damage-break-unimplemented', 'regeneration-and-transform-unimplemented');
    const dr = rawDr(row);
    if (!dr.supported) blockers.push(dr.reason);
    const durationMs = join('spellduration_dbc', 'DurationIndex', 'Duration') as number;
    const cappedDurationMs = pvpDuration(dr, durationMs, 0);
    if (fixed && cappedDurationMs === null) blockers.push('unsupported-player-duration');
    const skill: SkillDefinition | undefined = fixed && blockers.length === 0 ? {
      id: `ac:${id}`, name: String(row.Name_Lang_enUS), target: 'enemy', school: [n(row, 'SchoolMask') === 2 ? 'holy' : 'physical'],
      castMs: 0, gcdMs: n(row, 'StartRecoveryTime'), cooldownMs: n(row, 'RecoveryTime'),
      cost: n(row, 'ManaCost') + sourceLock.configuration.baseMana * n(row, 'ManaCostPct') / 100,
      categoryId: `ac:${row.Category}`, categoryCooldownMs: n(row, 'CategoryRecoveryTime'),
      prevention: n(row, 'PreventionType') === 1 ? 'silence' : 'none', interruptible: false,
      effects: n(row, 'Effect_1') === 68 ? [{ type: 'interrupt', lockMs: durationMs }]
        : [{ type: 'control', group: dr.supported ? dr.group : 'unsupported', durationMs: cappedDurationMs!, exclusiveKey: `ac:rank:${sourceLock.hammerOfJusticeRankChain[0]}` }],
    } : undefined;
    return { id, name: String(row.Name_Lang_enUS), rank: Number(String(row.NameSubtext_Lang_enUS).match(/^Rank (\d+)$/)?.[1] ?? 0),
      className: familyNames[n(row, 'SpellClassSet')] ?? 'unknown', rawPowerType: n(row, 'PowerType'), rawCost: n(row, 'ManaCost'), rawCostPercent: n(row, 'ManaCostPct'),
      duration: readScalar(join('spellduration_dbc', 'DurationIndex', 'Duration'), 'ms'),
      castTime: readScalar(join('spellcasttimes_dbc', 'CastingTimeIndex', 'Base'), 'ms'),
      gcd: readScalar(row.StartRecoveryTime, 'ms'), cooldown: readScalar(row.RecoveryTime, 'ms'), categoryCooldown: readScalar(row.CategoryRecoveryTime, 'ms'),
      categoryId: n(row, 'Category'), rangeMin: readScalar(join('spellrange_dbc', 'RangeIndex', 'RangeMin_1'), 'yd'), rangeMax: readScalar(join('spellrange_dbc', 'RangeIndex', 'RangeMax_1'), 'yd'),
      dr, drBasis: fixed ? 'effective-fixed-config' : 'raw-export', status: skill ? 'executable' : 'catalog-only', blockers, raw: { ...row }, ...(skill ? { skill } : {}),
      trace: [`AC_SQL_EXPORT spell_dbc:${id}`, `duration:${row.DurationIndex}; cast:${row.CastingTimeIndex}; range:${row.RangeIndex}`,
        'DR: SpellInfo.cpp:3057-3295 / SpellMgr.cpp:107-398',
        fixed ? 'effective-source-lock.json: selected DB/code operations identity; fixed empty GlobalScript instance registry; active spellbook fixture required'
          : 'catalog-only: necessary whole-spell behavior unavailable'] };
  });
}
