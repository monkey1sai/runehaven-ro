import { describe, expect, it } from 'vitest';
import { ELEMENT_TABLE, JOB_STATS, MONSTER_STATS, WEAPON_SIZE_PENALTY } from '../../src/data/generated/rathenaPreRe';

describe('rAthena Pre-Renewal imported baseline', () => {
  it('keeps all 400 attribute cells and uses defense level rather than a guessed scale', () => {
    expect(Object.keys(ELEMENT_TABLE)).toHaveLength(4);
    for (const table of Object.values(ELEMENT_TABLE)) {
      expect(Object.keys(table)).toHaveLength(10);
      for (const row of Object.values(table)) {
        expect(Object.keys(row)).toHaveLength(10);
        for (const value of Object.values(row)) expect(value).toBeGreaterThanOrEqual(-1);
      }
    }
    expect(ELEMENT_TABLE[1].water.fire).toBe(1.5);
    expect(ELEMENT_TABLE[1].water.wind).toBe(0.5);
    expect(ELEMENT_TABLE[1].fire.undead).toBe(1.25);
    expect(ELEMENT_TABLE[1].neutral.ghost).toBe(0.25);
    expect(ELEMENT_TABLE[3].neutral.ghost).toBe(0);
    expect(ELEMENT_TABLE[4].water.water).toBe(-0.5);
  });

  it('retains base size rows when the Pre-RE file only overrides Knuckle and Whip', () => {
    expect(WEAPON_SIZE_PENALTY.dagger).toEqual({ small:1, medium:0.75, large:0.5 });
    expect(WEAPON_SIZE_PENALTY.sword).toEqual({ small:0.75, medium:1, large:0.75 });
    expect(WEAPON_SIZE_PENALTY.bow.large).toBe(0.75);
    expect(WEAPON_SIZE_PENALTY.rod).toEqual({ small:1, medium:1, large:1 });
  });

  it('imports Baphomet source stats without single-player scaling', () => {
    expect(MONSTER_STATS.MVP_BAPHOMET).toMatchObject({ sourceId:1039, maxHp:668000, atkMin:3220, atkMax:4040,
      def:35,mdef:45,baseStats:{agi:152,vit:30,int:85,dex:120,luk:95},hit:201,flee:233 });
    expect(MONSTER_STATS.MVP_BAPHOMET.sourceDrops.find(drop=>drop.item==='Baphomet_Card')?.rate).toBe(1);
  });

  it('honors omitted monster stat defaults and the BAPHOMET_ source alias', () => {
    expect(Object.keys(MONSTER_STATS)).toHaveLength(11);
    expect(MONSTER_STATS.PORING).toMatchObject({ sourceId:1002,maxHp:50,def:0,baseExp:2,jobExp:1,hit:7,flee:2,baseStats:{str:1,agi:1,vit:1,int:0} });
    expect(MONSTER_STATS.BAPHOMET_JR).toMatchObject({sourceId:1101,sourceAegisName:'BAPHOMET_',maxHp:8578,level:50});
    expect(MONSTER_STATS.MVP_GTB.aggressive).toBe(false);
    expect(MONSTER_STATS.MVP_BAPHOMET.aggressive).toBe(true);
  });

  it('merges separate job caps, HP/SP tables, ASPD delays, and bonus schedules', () => {
    expect(JOB_STATS.novice).toMatchObject({maxBaseLevel:99,maxJobLevel:10});
    for (const job of Object.values(JOB_STATS)) {
      expect(job.baseHp).toHaveLength(99);
      expect(job.baseSp).toHaveLength(99);
      expect(job.baseHp[0]).toBe(40);
    }
    expect(JOB_STATS.swordsman.baseHp[98]).toBe(3999);
    expect(JOB_STATS.magician.baseSp[98]).toBe(604);
    expect(JOB_STATS.swordsman.baseAspdDelayByWeapon.sword).toBe(550);
    expect(JOB_STATS.magician.baseAspdDelayByWeapon.sword).toBe(2000);
    expect(JOB_STATS.swordsman.bonusStats.filter(row=>row.level<=10)).toEqual([
      {level:2,stats:{str:1}}, {level:6,stats:{vit:1}}, {level:10,stats:{dex:1}}
    ]);
    const total = JOB_STATS.swordsman.bonusStats.reduce<Record<string,number>>((sum,row)=>{
      for(const [key,value] of Object.entries(row.stats)) sum[key]=(sum[key]??0)+value;
      return sum;
    },{});
    expect(total).toEqual({str:7,vit:4,dex:3,luk:2,agi:2});
  });
});
