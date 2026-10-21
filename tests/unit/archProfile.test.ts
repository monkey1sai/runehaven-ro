import { describe, it, expect } from 'vitest';
import { freezeProfile, skillsFor } from '../../src/systems/archStudy/profile';
export const swordInput = () => ({job:'swordsman',stats:{str:20,agi:1,vit:20,int:1,dex:10,luk:1}});
export const mageInput = () => ({job:'magician',stats:{str:1,agi:1,vit:10,int:20,dex:20,luk:1}});
describe('A0-01 real RO derivation and original quantity mapping',()=>{
 it('uses imported level20 HP/SP and Job10 bonuses, not hand filled power',()=>{
  // Independent table: sword HP282/SP50, bonuses STR1 VIT1 DEX1;
  // mage HP199/SP130, bonuses INT1 DEX2; apply SPEC mapping once.
  const s=freezeProfile(swordInput()),m=freezeProfile(mageInput());
  expect(s.ledger).toEqual({budget:139,spent:112,remaining:27});
  expect(m.ledger).toEqual(s.ledger);
  expect(s.derived).toMatchObject({maxHp:341,maxSp:50,statusAtk:27,matkMin:1,matkMax:1});
  expect(m.derived).toMatchObject({maxHp:218,maxSp:157,statusAtk:5,matkMin:30,matkMax:37});
  expect(s.quantities).toEqual({health:2508,mana:13333,physical:211,magical:200});
  expect(m.quantities).toEqual({health:2357,mana:16108,physical:202,magical:214});
 });
 it('same-cost reallocation changes actual physical skill damage without granting another job book',()=>{
  const p=freezeProfile({...swordInput(),stats:{str:10,agi:1,vit:20,int:1,dex:20,luk:1}});
  expect(p.ledger.spent).toBe(112);expect(p.quantities.physical).toBe(207);
  expect(skillsFor('sword',p).find((s:any)=>s.id==='sword/break')!.effects).toEqual([{type:'damage',amount:207}]);
  expect(skillsFor('sword',p).some((s:any)=>s.id==='sword/frost')).toBe(false);
 });
 it.each([null,{}, {...swordInput(),job:'warrior'}, {...swordInput(),equipment:[]}, {...swordInput(),stats:{...swordInput().stats,str:99}}, {...swordInput(),stats:{...swordInput().stats,dex:NaN}}])('rejects invalid or unsupported input %j',input=>expect(()=>freezeProfile(input)).toThrow(/profile/));
 it('isolates caller input and returns immutable derived state; clones cannot issue skills',()=>{
  const input=swordInput(),p=freezeProfile(input); input.stats.str=99;
  expect(p.derived.statusAtk).toBe(27);expect(()=>{p.quantities.physical=999;}).toThrow();
  expect(()=>skillsFor('a',structuredClone(p))).toThrow(/profile/);
  expect(()=>skillsFor('__proto__',p)).toThrow(/actor/);
  const skills=skillsFor('a',p); skills[0].cost=999;
  expect(skillsFor('a',p)[0].cost).toBe(200);
 });
 it.each([['swordsman'],new String('swordsman'),{toString:()=> 'swordsman'}])('rejects coercible non-string jobs without freezing caller objects',job=>{
  const input={...swordInput(),job};
  expect(()=>freezeProfile(input)).toThrow(/profile/);
  expect(Object.isFrozen(job)).toBe(false);expect(Object.isFrozen(input.stats)).toBe(false);
  expect(input.job).toBe(job);
 });
});
