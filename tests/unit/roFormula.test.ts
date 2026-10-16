import { describe, expect, it } from 'vitest';
import { calculateDerivedStats, calculateMonsterToPlayerDamage, calculatePlayerToMonsterDamage,
  formatEquipmentDisplayName, getCriticalChance, getElementMultiplier, getPhysicalHitChance,
  getSoftDefReduction, getStatPointCost } from '../../src/systems/combat/roFormula';
import { RO_JOBS, getJobBonusStats, getJobBasePoints } from '../../src/data/stats/jobs';
import { RO_EQUIPMENTS, RO_CARDS } from '../../src/data/stats/items';
import { RO_MONSTERS } from '../../src/data/stats/monsters';
import { RO_SKILLS, getSkillCosts, getSkillMultiplier } from '../../src/data/stats/skills';
import type { RoDerivedStats, RoMonsterDef } from '../../src/data/stats/types';

function player(overrides: Partial<RoDerivedStats> = {}): RoDerivedStats {
  return { ...calculateDerivedStats({baseLv:30,jobLv:1,jobDef:RO_JOBS.swordsman,
    baseStats:{str:30,agi:40,vit:20,int:15,dex:30,luk:30},equippedItems:[],cardLookup:RO_CARDS}),
    statusAtk:100,weaponAtk:100,weaponLevel:1,refineAtk:0,cri:0,hit:200,
    totalStats:{str:30,agi:40,vit:20,int:15,dex:100,luk:30}, ...overrides };
}
const target: RoMonsterDef = { ...RO_MONSTERS.PORING, def:0,mdef:0,flee:0,element:'neutral',size:'medium',
  baseStats:{str:1,agi:1,vit:0,int:0,dex:1,luk:0} };

describe('rAthena Pre-RE status baseline', () => {
  it('retains stepwise stat costs', () => {
    expect([1,10,11,20,35,99].map(getStatPointCost)).toEqual([2,2,3,3,5,999]);
  });
  it('removes Renewal HIT/FLEE terms, preserves per-mille precision and VIT Def2', () => {
    const d=calculateDerivedStats({baseLv:30,jobLv:1,jobDef:RO_JOBS.swordsman,
      baseStats:{str:33,agi:40,vit:20,int:15,dex:30,luk:31},equippedItems:[],cardLookup:RO_CARDS});
    expect(d.hit).toBe(60); expect(d.flee).toBe(70);
    expect(d.softDef).toBe(20); expect(d.softMdef).toBe(25);
    expect(d.cri).toBe(11.3); expect(d.perfectDodge).toBe(4.1);
    expect(d.statusAtk).toBe(54); expect(d.matkMin).toBe(19); expect(d.matkMax).toBe(24);
  });
  it('accumulates actual JobLv events and uses HP/SP tables', () => {
    expect(getJobBonusStats('swordsman',1)).toEqual({str:0,agi:0,vit:0,int:0,dex:0,luk:0});
    expect(getJobBonusStats('swordsman',10)).toEqual({str:1,agi:0,vit:1,int:0,dex:1,luk:0});
    expect(getJobBonusStats('swordsman',50)).toEqual({str:7,agi:2,vit:4,int:0,dex:3,luk:2});
    expect(getJobBonusStats('novice',50)).toEqual(getJobBonusStats('novice',10));
    expect(getJobBasePoints('swordsman',99).hp).toBe(3999);
    const d=calculateDerivedStats({baseLv:99,jobLv:1,jobDef:RO_JOBS.swordsman,
      baseStats:{str:1,agi:1,vit:100,int:100,dex:1,luk:1},equippedItems:[],cardLookup:RO_CARDS});
    expect(d.maxHp).toBe(7998); expect(d.maxSp).toBe(416);
  });
  it('uses the source weapon delay and integer stat reduction', () => {
    const d=calculateDerivedStats({baseLv:30,jobLv:1,jobDef:RO_JOBS.swordsman,
      baseStats:{str:1,agi:40,vit:1,int:1,dex:30,luk:1},cardLookup:RO_CARDS,
      equippedItems:[{def:RO_EQUIPMENTS.W_HAEDONGGUM,instance:{uid:'w',itemId:'W_HAEDONGGUM',refineLevel:0,insertedCardIds:[]}}]});
    expect(d.attackIntervalMs).toBe(446); expect(d.aspd).toBe(177.7);
  });
});

describe('element, accuracy, critical and defense boundaries', () => {
  it('looks up actual levels including immunity and absorption', () => {
    expect(getElementMultiplier('water','fire',1)).toBe(1.5);
    expect(getElementMultiplier('water','wind',1)).toBe(0.5);
    expect(getElementMultiplier('holy','shadow',1)).toBe(1.25);
    expect(getElementMultiplier('neutral','ghost',3)).toBe(0);
    expect(getElementMultiplier('water','water',4)).toBe(-0.5);
  });
  it('applies Bash percentage to hit rate before clamp; exact threshold misses', () => {
    expect(getPhysicalHitChance(0,40,10)).toBe(60);
    expect(getPhysicalHitChance(500,0)).toBe(100); expect(getPhysicalHitChance(0,500,10)).toBe(5);
    const args={attacker:player({hit:0}),weaponType:'sword' as const,defender:{...target,flee:40},skill:{def:RO_SKILLS.SM_BASH,level:10}};
    expect(calculatePlayerToMonsterDamage({...args,rng:()=>0.599}).isMiss).toBe(false);
    expect(calculatePlayerToMonsterDamage({...args,rng:()=>0.6}).isMiss).toBe(true);
  });
  it('subtracts target LUK from critical probability', () => {
    expect(getCriticalChance(20,95)).toBe(1); expect(getCriticalChance(10,95)).toBe(0);
    const args={attacker:player({cri:20}),weaponType:'sword' as const,defender:{...target,baseStats:{...target.baseStats,luk:95}}};
    expect(calculatePlayerToMonsterDamage({...args,rng:()=>0.009}).isCritical).toBe(true);
    expect(calculatePlayerToMonsterDamage({...args,rng:()=>0.01}).isCritical).toBe(false);
  });
  it('uses the distinct player and monster VIT random ranges', () => {
    expect(getSoftDefReduction(100,true,()=>0)).toBe(80);
    expect(getSoftDefReduction(100,true,()=>0.99999)).toBe(115);
    expect(getSoftDefReduction(100,false,()=>0)).toBe(100);
    expect(getSoftDefReduction(100,false,()=>0.99999)).toBe(124);
    expect(getSoftDefReduction(1,false,()=>0.5)).toBe(1);
  });
  it('uses 90% equipment DEF without an invented 80/85% cap', () => {
    expect(calculatePlayerToMonsterDamage({attacker:player(),weaponType:'sword',
      defender:{...target,def:90,baseStats:{...target.baseStats,vit:5}},rng:()=>0.5}).totalDamage).toBe(15);
    expect(calculateMonsterToPlayerDamage({monster:{...target,atkMin:1000,atkMax:1000,hit:1000},
      player:player({hardDef:90,softDef:0,perfectDodge:0}),rng:()=>0.5}).totalDamage).toBe(100);
  });
  it('critical ignores DEF and uses max weapon damage without Renewal 1.4x', () => {
    const result=calculatePlayerToMonsterDamage({attacker:player({cri:100}),weaponType:'sword',
      defender:{...target,def:99,flee:1000,baseStats:{...target.baseStats,vit:100}},rng:()=>0});
    expect(result.isCritical).toBe(true); expect(result.totalDamage).toBe(200);
  });
  it('normal weapon rolls use DEX and an exclusive upper bound', () => {
    const args={attacker:player({totalStats:{str:1,agi:1,vit:1,int:1,dex:10,luk:0},weaponLevel:3}),
      weaponType:'sword' as const,defender:target};
    expect(calculatePlayerToMonsterDamage({...args,rng:()=>0}).totalDamage).toBe(114);
    expect(calculatePlayerToMonsterDamage({...args,rng:()=>0.99999}).totalDamage).toBe(199);
  });
  it('supports fractional perfect dodge and zero-damage elemental immunity', () => {
    expect(calculateMonsterToPlayerDamage({monster:target,player:player({perfectDodge:4.1}),rng:()=>0.04}).isPerfectDodge).toBe(true);
    expect(calculatePlayerToMonsterDamage({attacker:player(),weaponType:'sword',
      defender:{...target,element:'ghost',elementLv:3},rng:()=>0.5}).totalDamage).toBe(0);
  });
  it('stock attribute recovery returns signed healing for negative table entries', () => {
    const result=calculatePlayerToMonsterDamage({attacker:player({weaponElement:'water'}),weaponType:'sword',
      defender:{...target,element:'water',elementLv:4},skill:{def:RO_SKILLS.SM_BASH,level:10},rng:()=>0.5});
    expect(result.isMiss).toBe(false); expect(result.totalDamage).toBe(-400);
  });
});

describe('five source skill ratios and resource costs', () => {
  it('Bash has an SP jump at Lv6; Mammonite costs increase every level', () => {
    expect([1,5,6,10].map(lv=>getSkillCosts(RO_SKILLS.SM_BASH,lv).sp)).toEqual([8,8,15,15]);
    expect(Array.from({length:10},(_,i)=>getSkillCosts(RO_SKILLS.MC_MAMMONITE,i+1))).toEqual(
      Array.from({length:10},(_,i)=>({sp:5,zeny:100*(i+1)})));
    expect(getSkillMultiplier(RO_SKILLS.SM_BASH,10)).toBe(4);
    expect(getSkillMultiplier(RO_SKILLS.MC_MAMMONITE,10)).toBe(6);
  });
  it('Double Strafe resolves two hits; Shower uses Pre-RE low/high ratios', () => {
    expect([1,10].map(lv=>getSkillMultiplier(RO_SKILLS.AC_SHOWER,lv))).toEqual([0.8,1.25]);
    expect([1,10].map(lv=>getSkillMultiplier(RO_SKILLS.AC_DOUBLE,lv))).toEqual([1,1.9]);
    const result=calculatePlayerToMonsterDamage({attacker:player(),weaponType:'bow',defender:target,
      skill:{def:RO_SKILLS.AC_DOUBLE,level:10},rng:()=>0.5});
    expect(result.hitDamages).toEqual([380,380]); expect(result.totalDamage).toBe(760);
  });
  it('Cart Revolution uses empty/half/full cart and truncates integer percent', () => {
    expect([0,4000,4079,8000,9000].map(w=>getSkillMultiplier(RO_SKILLS.MC_CARTREVOLUTION,1,w,8000))).toEqual([1.5,2,2,2.5,2.5]);
    expect(()=>getSkillMultiplier(RO_SKILLS.MC_CARTREVOLUTION,1,100,0)).toThrow(RangeError);
    expect(()=>getSkillMultiplier(RO_SKILLS.MC_CARTREVOLUTION,1,NaN,8000)).toThrow(RangeError);
    expect(calculatePlayerToMonsterDamage({attacker:player(),weaponType:'sword',defender:target,
      skill:{def:RO_SKILLS.MC_CARTREVOLUTION,level:1,cartWeight:8000,cartMaxWeight:8000},rng:()=>0.5}).totalDamage).toBe(500);
  });
  it('physical skills inherit weapon element', () => {
    const result=calculatePlayerToMonsterDamage({attacker:player({weaponElement:'water'}),weaponType:'sword',
      defender:{...target,element:'fire'},skill:{def:RO_SKILLS.SM_BASH,level:10},rng:()=>0.5});
    expect(result.elementMultiplier).toBe(1.5); expect(result.totalDamage).toBe(1200);
  });
  it('Cart applies a second Neutral pass after the weapon element pass', () => {
    const result=calculatePlayerToMonsterDamage({attacker:player({weaponElement:'water'}),weaponType:'sword',
      defender:{...target,element:'ghost',elementLv:3},skill:{def:RO_SKILLS.MC_CARTREVOLUTION,level:1},rng:()=>0.5});
    expect(result.elementMultiplier).toBe(0); expect(result.totalDamage).toBe(0);
    expect(calculatePlayerToMonsterDamage({attacker:player({weaponElement:'water'}),weaponType:'sword',
      defender:{...target,element:'fire'},skill:{def:RO_SKILLS.MC_CARTREVOLUTION,level:1},rng:()=>0.5}).totalDamage).toBe(450);
  });
});

describe('equipment and existing spell integration regressions', () => {
  it('keeps refined card names, splash and card damage modifiers', () => {
    const instance={uid:'w',itemId:'W_HAEDONGGUM',refineLevel:7,insertedCardIds:['CARD_HYDRA','CARD_HYDRA']};
    expect(formatEquipmentDisplayName(RO_EQUIPMENTS.W_HAEDONGGUM,instance,RO_CARDS)).toBe('+7 雙倍血腥的 海東劍 [2/2]');
    const d=calculateDerivedStats({baseLv:30,jobLv:1,jobDef:RO_JOBS.swordsman,
      baseStats:{str:30,agi:40,vit:20,int:15,dex:30,luk:30},cardLookup:RO_CARDS,
      equippedItems:[{def:RO_EQUIPMENTS.W_HAEDONGGUM,instance:{...instance,insertedCardIds:['CARD_BAPHOMET','CARD_MINOROUS']}}]});
    expect(d.splashAttackRadiusPx).toBeGreaterThan(100);
    expect(d.cardAtkFlat).toBe(30); expect(d.sizeDamageMods.large).toBe(0.15);
  });
  it('still resolves ten bolt hits without a physical accuracy check', () => {
    const result=calculatePlayerToMonsterDamage({attacker:player({matkMin:100,matkMax:100}),weaponType:'rod',
      defender:{...target,flee:10000,element:'earth'},skill:{def:RO_SKILLS.MG_FIREBOLT,level:10},rng:()=>0.5});
    expect(result.isMiss).toBe(false); expect(result.hitDamages).toHaveLength(10);
    expect(result.elementMultiplier).toBe(1.5);
  });
});
