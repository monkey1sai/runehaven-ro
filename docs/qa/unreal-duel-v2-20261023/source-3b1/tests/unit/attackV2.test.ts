import {describe,it,expect} from 'vitest';
import rules from '../../unreal/Runehaven/SourceData/attack-v2.json';
import {attackV2,type AttackInput} from '../../src/systems/duel/attackV2';
const input:AttackInput={amount:200,hit:100,flee:100,dex:40,cri:16,luk:1,reductionBp:1000,physical:true,basic:true,controlled:false,casting:false,sword:true,front:true};
describe('original v2 attack table',()=>{
 it('hand calculated absolute dodge/parry boundaries and final damage',()=>{
  expect(attackV2(input,rules,999,9999)).toEqual({dodge:1000,parry:428,crit:1500,amount:0,outcome:'dodge'});
  expect(attackV2(input,rules,1000,0).outcome).toBe('parry');
  expect(attackV2(input,rules,1427,0).outcome).toBe('parry');
  expect(attackV2(input,rules,1428,1499).amount).toBe(270);
  expect(attackV2(input,rules,1428,1500).amount).toBe(180);
 });
 it('caps a combined table and gates qualifications independently',()=>{
  expect(attackV2({...input,hit:0,flee:1000,dex:1e6},rules,2999,0)).toMatchObject({dodge:2500,parry:500,outcome:'parry'});
  expect(attackV2({...input,casting:true},rules,1000,9999)).toMatchObject({dodge:1000,parry:0,outcome:'hit'});
  expect(attackV2({...input,controlled:true},rules,0,9999)).toMatchObject({dodge:0,parry:0,outcome:'hit'});
  expect(attackV2({...input,front:false},rules,1000,9999).parry).toBe(0);
  expect(attackV2({...input,sword:false},rules,1000,9999).parry).toBe(0);
 });
 it('magic bypasses the table and active physical skills do not crit',()=>{
  expect(attackV2({...input,physical:false,basic:false},rules,0,0)).toMatchObject({dodge:0,parry:0,crit:0,amount:180,outcome:'hit'});
  expect(attackV2({...input,basic:false},rules,9999,0).crit).toBe(0);
 });
 it('rejects nonfinite inputs and invalid random values',()=>{
  expect(()=>attackV2({...input,dex:NaN},rules,0,0)).toThrow();
  expect(()=>attackV2(input,rules,10000,0)).toThrow();
  expect(()=>attackV2(input,rules,0,.5)).toThrow();
 });
});
