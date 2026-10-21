import { describe, expect, it } from 'vitest';
import { readScalar, getCatalog, SOURCE_IDENTITY, fixedRowMatches } from '../../src/data/pvp/catalog';
import bundle from '../../src/data/pvp/generated/ac-sql.json';

describe('source catalog values and whole-skill gates', () => {
  it('keeps zero, absent, infinite and unsupported negative values distinct', () => {
    expect(readScalar(0, 'ms')).toEqual({ kind: 'value', value: 0, unit: 'ms' });
    expect(readScalar(undefined, 'ms')).toEqual({ kind: 'missing', unit: 'ms' });
    expect(readScalar(-1, 'ms')).toEqual({ kind: 'sentinel', raw: -1, meaning: 'infinite', unit: 'ms' });
    expect(readScalar(-123, 'ms')).toMatchObject({ kind: 'unsupported', raw: -123 });
    expect(readScalar('0', 'ms')).toMatchObject({ kind: 'unsupported' });
  });
  it('pins the actual export and independently audited rank chains', () => {
    expect(SOURCE_IDENTITY.kind).toBe('AC_SQL_EXPORT');
    expect(SOURCE_IDENTITY.coreCommit).toBe('1b4717c9310a1e686064e63ebed1e80f1c61ced7');
    expect(SOURCE_IDENTITY.archiveSha256).toBe('2085d3fd22f7cf1b8810999567dbd531a473511cb4462fef75bc42f4dce51b2d');
    const catalog = getCatalog();
    expect(catalog).toHaveLength(10);
    for (const [id, duration, rank] of [[118,20000,1],[12824,30000,2],[12825,40000,3],[12826,50000,4],[853,3000,1],[5588,4000,2],[5589,5000,3],[10308,6000,4]]) {
      expect(catalog.find(s => s.id === id)).toMatchObject({ rank, duration: { kind: 'value', value: duration, unit: 'ms' } });
    }
  });
  it('keeps Polymorph disabled with explicit missing damage-break and regeneration semantics', () => {
    for (const id of [118,12824,12825,12826]) {
      const s = getCatalog().find(s => s.id === id)!;
      expect(s.status).toBe('catalog-only');
      expect(s.blockers.join(' ')).toMatch(/damage-break/);
      expect(s.blockers.join(' ')).toMatch(/regeneration/);
      expect(s.dr).toMatchObject({ group: 'disorient', capMs: 10000 });
      expect(s.skill).toBeUndefined();
    }
  });
  it('preserves separately verified interrupt costs and lock duration raw units', () => {
    const kick = getCatalog().find(s => s.id === 1766)!;
    const pummel = getCatalog().find(s => s.id === 6552)!;
    expect(kick).toMatchObject({ rawPowerType: 3, rawCost: 25, duration: { value: 5000 }, categoryCooldown: { value: 10000 } });
    expect(pummel).toMatchObject({ rawPowerType: 1, rawCost: 100, duration: { value: 4000 }, categoryCooldown: { value: 10000 } });
    expect(kick.dr).toMatchObject({ group: 'none', type: 'NONE' });
    expect(pummel.dr).toMatchObject({ group: 'none', type: 'NONE' });
  });
  it('enables only the six audited fixed-profile spells with complete mapped effects', () => {
    const catalog = getCatalog();
    expect(catalog.filter(s => s.status === 'executable').map(s => s.id).sort((a,b) => a-b)).toEqual([853,1766,5588,5589,6552,10308]);
    for (const [id, ms] of [[853,3000],[5588,4000],[5589,5000],[10308,6000]]) {
      expect(catalog.find(s => s.id === id)).toMatchObject({ blockers: [], drBasis: 'effective-fixed-config',
        skill: { id: `ac:${id}`, cost: 300, school: ['holy'], gcdMs: 1500, categoryId: 'ac:32', categoryCooldownMs: 60000,
          effects: [{ type: 'control', group: 'controlled-stun', durationMs: ms }] } });
    }
    for (const [id, cost, lockMs] of [[1766,25,5000],[6552,100,4000]]) {
      expect(catalog.find(s => s.id === id)).toMatchObject({ blockers: [], drBasis: 'effective-fixed-config',
        skill: { id: `ac:${id}`, cost, school: ['physical'], gcdMs: 0, categoryId: 'ac:88', categoryCooldownMs: 10000,
          effects: [{ type: 'interrupt', lockMs }] } });
    }
  });
  it('blocks changed prerequisites, effects, unknown fields and missing or changed joins', () => {
    const row = getCatalog().find(s => s.id === 6552)!.raw;
    const tables = bundle.tables as unknown as Record<string, { rows: Record<string, Record<string, number | string>> }>;
    const joins = Object.fromEntries([['spellduration_dbc','DurationIndex'],['spellcasttimes_dbc','CastingTimeIndex'],['spellrange_dbc','RangeIndex']]
      .map(([table,field]) => [table, { ...tables[table].rows[String(row[field])] }]));
    expect(fixedRowMatches({ ...row }, joins)).toBe(true);
    const changedRows: Record<string, number | string>[] = [{ ShapeshiftMask: 0 }, { Effect_2: 6 }, { EffectTriggerSpell_1: 123 }, { EquippedItemClass: 2 }, { unknownField: 0 }];
    for (const changed of changedRows) {
      expect(fixedRowMatches({ ...row, ...changed }, joins)).toBe(false);
    }
    expect(fixedRowMatches({ ...row }, {})).toBe(false);
    joins.spellduration_dbc.Duration = 5000;
    expect(fixedRowMatches({ ...row }, joins)).toBe(false);
  });
});
