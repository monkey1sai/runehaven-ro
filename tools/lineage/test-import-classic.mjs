import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseInsertTable, importClassicRewardData, importClassicDirectory } from './import-classic.mjs';

function table(name, columns, rows) {
  return `CREATE TABLE \`${name}\` (\n${columns.map(c => `  \`${c}\` text`).join(',\n')}\n) ENGINE=InnoDB;\n` +
    rows.map(r => `INSERT INTO \`${name}\` VALUES (${r.map(v => v === null ? 'NULL' : `'${String(v).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`).join(',')});`).join('\n');
}
function fixture() {
  return {
    sql: [
      table('npc', ['npcid','name','lvl','exp'], [[45006,'Sample A',1,2],[45008,'Sample B',2,5],[45009,'Sample C',2,5]]),
      table('droplist', ['mobId','mob_name','itemId','item_name','min','max','chance'], [[45008,'Sample B',40308,'Currency',10,30,1000000],[45008,'Sample B',40010,'Item A',1,1,100000]]),
      table('mapids', ['mapid','locationname','drop_rate'], [[0,'Map A',1],[303,'Map B',1]]),
      table('drop_item', ['item_id','drop_rate','drop_amount'], [[40308,1,1]])
    ].join('\n'),
    rates: 'RateXp=1\nRateXp52=1\nRateDropItems=1\nRateDropAdena=1\n',
    chars: Array.from({length:50}, (_,i) => `Lv${50+i}Exp=${i < 15 ? 1 : 2}`).join('\n'),
    // Synthetic parser fixture, not a claim about the real source XP curve.
    expTable: `private static final int _expTable[] = {0,0x7d,300,${Array.from({length:97},(_,i)=>(i+4)*100).join(',')}};`
  };
}

test('SQL rows honor named columns and quoted commas, apostrophes, backslashes and NULL', () => {
  const sql = table('npc', ['npcid','name','exp'], [[45008,"Sample, O'Brien\\test",5],[45009,null,10]]);
  assert.deepEqual(parseInsertTable(sql,'npc'), [
    {npcid:'45008',name:"Sample, O'Brien\\test",exp:'5'}, {npcid:'45009',name:null,exp:'10'}
  ]);
});
test('malformed tuple width and multi-row statements fail rather than losing columns', () => {
  assert.throws(() => parseInsertTable('CREATE TABLE `npc` (\n`id` int,\n`exp` int\n) ENGINE=X;\nINSERT INTO `npc` VALUES (1);','npc'));
  assert.throws(() => parseInsertTable('CREATE TABLE `npc` (\n`id` int\n) ENGINE=X;\nINSERT INTO `npc` VALUES (1),(2);','npc'));
});
test('import maps source column names, explicit rates, hex XP entries and penalty array', () => {
  const d = importClassicRewardData(fixture());
  assert.equal(d.schema,'rh-classic-reward-study/1');
  assert.deepEqual(d.defaults,{xpRate:1,xpRateBelow52:1,itemRate:1,adenaRate:1});
  assert.deepEqual(d.xpThresholds.slice(0,3),[0,125,300]);
  assert.equal(d.xpThresholds.length,100);
  assert.equal(d.xpPenaltyDivisors.length,50);
  assert.equal(d.xpPenaltyDivisors[15],2);
  assert.deepEqual(d.mobs.find(x=>x.npcId===45008),{npcId:45008,level:2,baseXp:5,drops:[{itemId:40308,min:10,max:30,chance:1000000},{itemId:40010,min:1,max:1,chance:100000}]});
  assert.deepEqual(d.mapRates,{'0':1,'303':1});
  assert.deepEqual(d.itemModifiers,{'40308':{chanceRate:1,amountRate:1}});
});
test('column order changes do not turn level into experience', () => {
  const f=fixture();f.sql=f.sql.replace(table('npc',['npcid','name','lvl','exp'],[[45006,'Sample A',1,2],[45008,'Sample B',2,5],[45009,'Sample C',2,5]]),table('npc',['exp','name','npcid','lvl'],[[2,'Sample A',45006,1],[5,'Sample B',45008,2],[5,'Sample C',45009,2]]));
  assert.equal(importClassicRewardData(f).mobs.find(x=>x.npcId===45008).baseXp,5);
});
test('missing NPC coverage and duplicate droplist keys reject the entire import', () => {
  const missing=fixture();missing.sql=missing.sql.replace(/^INSERT INTO `npc` VALUES \('45009'.*\n?/m,'');
  assert.throws(()=>importClassicRewardData(missing));
  const duplicate=fixture();duplicate.sql+="\nINSERT INTO `droplist` VALUES ('45008','Sample B','40308','Currency','10','30','1000000');";
  assert.throws(()=>importClassicRewardData(duplicate));
});
test('invalid count ranges, negative chance and zero penalty cannot become defaults', () => {
  for(const [old,replacement] of [["'10','30','1000000'","'31','30','1000000'"],["'10','30','1000000'","'10','30','-1'"]]){
    const f=fixture();f.sql=f.sql.replace(old,replacement);assert.throws(()=>importClassicRewardData(f));
  }
  const f=fixture();f.chars=f.chars.replace('Lv65Exp=2','Lv65Exp=0');assert.throws(()=>importClassicRewardData(f));
});
test('missing, duplicate and non-finite explicit settings reject rather than guessing rates', () => {
  for(const rates of ['RateXp=1\n','RateXp=1\nRateXp=2\n','RateXp=NaN\nRateXp52=1\nRateDropItems=1\nRateDropAdena=1']){
    const f=fixture();f.rates=rates;assert.throws(()=>importClassicRewardData(f));
  }
});
test('unconsumed duplicate regen properties in the real source do not block XP/drop import', () => {
  const f=fixture();f.rates+='RateMpIllusionisttown=5\nRateMpIllusionisttown=3\n';
  assert.equal(importClassicRewardData(f).defaults.xpRate,1);
});
test('XP table with wrong length, duplicates or expression tokens fails closed', () => {
  for(const expTable of ['_expTable[] = {0,125};',fixture().expTable.replace('0x7d','0'),fixture().expTable.replace('0x7d','100+25')]){
    assert.throws(()=>importClassicRewardData({...fixture(),expTable}));
  }
});

test('real filesystem import checks all declared hashes before atomic publication and --check is readonly', async () => {
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'rh-classic-import-')),source=path.join(tmp,'source'),output=path.join(tmp,'generated.json');
  const f=fixture(),entries=[['db/l1jdb_m10.sql',f.sql],['config/rates.properties',f.rates],['config/charsettings.properties',f.chars],['src/l1j/server/server/datatables/ExpTable.java',f.expTable]];
  const lock={repository:'monkey1sai/classic',commit:'103e6f6c9dd83545959d8e87d3f59f8de1f40ef0',databaseProfile:'m10-baseline-no-updates',appliedUpdates:[],files:[]};
  try{
    for(const[p,text]of entries){await fs.mkdir(path.dirname(path.join(source,p)),{recursive:true});await fs.writeFile(path.join(source,p),text);lock.files.push({path:p,sha256:crypto.createHash('sha256').update(text).digest('hex')});}
    await importClassicDirectory({source,output,sourceLock:lock});
    const good=await fs.readFile(output);
    await importClassicDirectory({source,output,sourceLock:lock,check:true});assert.deepEqual(await fs.readFile(output),good);
    for(const unsupported of [{...lock,databaseProfile:'m9'},{...lock,appliedUpdates:['db/update_086.sql']}]){
      await assert.rejects(importClassicDirectory({source,output,sourceLock:unsupported}));
      assert.deepEqual(await fs.readFile(output),good);
    }
    await fs.writeFile(path.join(source,entries[3][0]),'tampered');
    await assert.rejects(importClassicDirectory({source,output,sourceLock:lock}));assert.deepEqual(await fs.readFile(output),good);
    await fs.writeFile(path.join(source,entries[3][0]),entries[3][1]);await fs.writeFile(output,'not generated');
    await assert.rejects(importClassicDirectory({source,output,sourceLock:lock,check:true}));assert.equal(await fs.readFile(output,'utf8'),'not generated');
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

test('source entries cannot traverse or use linked source files', async () => {
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'rh-classic-path-')),source=path.join(tmp,'source');await fs.mkdir(source);
  const base={repository:'monkey1sai/classic',commit:'103e6f6c9dd83545959d8e87d3f59f8de1f40ef0',databaseProfile:'m10-baseline-no-updates',appliedUpdates:[],files:[{path:'../escape',sha256:'0'.repeat(64)}]};
  try{
    await assert.rejects(importClassicDirectory({source,output:path.join(tmp,'out.json'),sourceLock:base}));
    const real=path.join(tmp,'outside');await fs.mkdir(real);await fs.writeFile(path.join(real,'dummy.sql'),'safe');await fs.symlink(real,path.join(source,'db'),'junction');
    const linked={...base,files:[{path:'db/dummy.sql',sha256:crypto.createHash('sha256').update('safe').digest('hex')}]};
    await assert.rejects(importClassicDirectory({source,output:path.join(tmp,'out.json'),sourceLock:linked}));
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
