/** Local rAthena Pre-Renewal data import. No network or Git access. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { load } from 'js-yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const elements = { neutral:'Neutral', water:'Water', earth:'Earth', fire:'Fire', wind:'Wind', poison:'Poison', holy:'Holy', shadow:'Dark', ghost:'Ghost', undead:'Undead' };
const weapons = { barehand:'Fist', dagger:'Dagger', sword:'1hSword', twohand_sword:'2hSword', rod:'Staff', mace:'Mace', bow:'Bow', axe:'1hAxe' };
const jobs = { novice:'Novice', swordsman:'Swordman', magician:'Mage', acolyte:'Acolyte', archer:'Archer', thief:'Thief', merchant:'Merchant' };
const monsters = { PORING:'PORING', FABRE:'FABRE', LUNATIC:'LUNATIC', POPORING:'POPORING', ANGELING:'ANGELING', ZOMBIE:'ZOMBIE', ARCHER_SKELETON:'ARCHER_SKELETON', BAPHOMET_JR:'BAPHOMET_', MVP_GTB:'GOLDEN_BUG', MVP_MOONLIGHT:'MOONLIGHT', MVP_BAPHOMET:'BAPHOMET' };
const statNames = { str:'Str', agi:'Agi', vit:'Vit', int:'Int', dex:'Dex', luk:'Luk' };
function assert(ok, message) { if (!ok) throw new Error(message); }
function number(value, label, min = 0, max = Number.MAX_SAFE_INTEGER) {
  assert(Number.isSafeInteger(value) && value >= min && value <= max, `Invalid ${label}: ${value}`); return value;
}
function merge(old, patch) {
  const result = { ...old };
  for (const [key, value] of Object.entries(patch)) {
    if (Array.isArray(value)) {
      // rAthena JobDatabase updates per level/per stat; omitted fields survive.
      const rows = new Map((result[key] ?? []).map(row => [row.Level, row]));
      for (const row of value) { assert(Number.isInteger(row.Level), `Invalid ${key} level`); rows.set(row.Level, merge(rows.get(row.Level), row)); }
      result[key] = [...rows.values()].sort((a,b) => a.Level-b.Level);
    } else if (value && typeof value === 'object') result[key] = merge(result[key], value);
    else result[key] = value;
  }
  return result;
}

export async function buildData(source) {
  source = resolve(source);
  const hashes = {};
  async function read(path) {
    const full = resolve(source, path);
    assert(relative(source, full).split(/[\\/]/)[0] !== '..', `Source escapes root: ${path}`);
    const bytes = await readFile(full);
    hashes[path] = createHash('sha256').update(bytes).digest('hex');
    return bytes.toString('utf8');
  }
  async function database(path, type) {
    const doc = load(await read(path));
    assert(doc?.Header?.Type === type, `Wrong database type: ${path}`);
    const body = doc.Body ?? [];
    assert(Array.isArray(body), `Invalid Body: ${path}`);
    const rows = [...body];
    for (const entry of doc.Footer?.Imports ?? []) {
      if (entry.Mode && entry.Mode !== 'Prerenewal') continue;
      // Deliberately import the stock baseline only, never db/import custom overrides.
      if (entry.Path.startsWith('db/import/')) continue;
      rows.push(...await database(entry.Path, type));
    }
    return rows;
  }
  const elementRows = await database('db/attr_fix.yml', 'ATTRIBUTE_DB');
  const ELEMENT_TABLE = {};
  for (let level=1; level<=4; level++) {
    const row = elementRows.filter(r => r.Level === level).reduce((a,r) => merge(a,r), {});
    assert(row.Level === level, `Missing attribute level ${level}`);
    ELEMENT_TABLE[level] = Object.fromEntries(Object.entries(elements).map(([attack, srcAttack]) => [attack,
      Object.fromEntries(Object.entries(elements).map(([defense, srcDefense]) => [defense,
        number(row[srcAttack]?.[srcDefense] ?? 100, `attribute ${level}/${attack}/${defense}`, -100, 200)/100]))]));
  }
  const sizeRows = await database('db/size_fix.yml', 'SIZE_FIX_DB');
  const sizes = new Map();
  for (const row of sizeRows) sizes.set(row.Weapon, { ...sizes.get(row.Weapon), ...row });
  const WEAPON_SIZE_PENALTY = Object.fromEntries(Object.entries(weapons).map(([id,name]) => {
    assert(sizes.has(name), `Missing weapon size ${name}`);
    return [id, Object.fromEntries(['small','medium','large'].map(size => [size, number(sizes.get(name)[size[0].toUpperCase()+size.slice(1)] ?? 100, `size ${name}/${size}`,0,100)/100]))];
  }));
  const mobRows = await database('db/mob_db.yml', 'MOB_DB');
  const mobHeader = await read('src/map/mob.hpp');
  const aiModes = new Map([...mobHeader.matchAll(/MONSTER_TYPE_(\w+)\s*=\s*(0x[\dA-Fa-f]+|\d+)/g)].map(match=>[match[1],Number(match[2])]));
  const mobMap = new Map();
  for (const row of mobRows) mobMap.set(row.Id, { ...mobMap.get(row.Id), ...row });
  const MONSTER_STATS = {};
  for (const [id,name] of Object.entries(monsters)) {
    const row = [...mobMap.values()].find(r => r.AegisName === name);
    assert(row, `Missing monster ${name}`);
    const baseStats = Object.fromEntries(Object.entries(statNames).map(([stat,key]) => [stat, number(row[key] ?? 1, `${name}/${key}`)]));
    const element = Object.keys(elements).find(key => elements[key] === (row.Element ?? 'Neutral'));
    const race = ({DemiHuman:'demihuman'})[row.Race] ?? (row.Race ?? 'Formless').toLowerCase();
    assert(element, `Invalid monster element ${name}`);
    assert(['formless','undead','brute','plant','insect','fish','demon','demihuman','angel','dragon'].includes(race), `Invalid monster race ${name}`);
    assert(['Small','Medium','Large'].includes(row.Size ?? 'Small'), `Invalid monster size ${name}`);
    const ai = String(row.Ai ?? '06').padStart(2,'0');
    assert(aiModes.has(ai), `Unknown monster AI ${ai}`);
    // RO mode mask 0x4 is Aggressive. Preserve explicit Modes overrides after Ai.
    const aggressive = row.Modes?.Aggressive ?? Boolean(aiModes.get(ai) & 0x4);
    MONSTER_STATS[id] = { sourceId:number(row.Id,`${name}/Id`,1), sourceAegisName:name,
      level:number(row.Level ?? 1,`${name}/Level`,1), maxHp:number(row.Hp ?? 1,`${name}/Hp`,1),
      atkMin:number(row.Attack ?? 0,`${name}/Attack`), atkMax:number(row.Attack2 ?? 0,`${name}/Attack2`),
      def:number(row.Defense ?? 0,`${name}/Defense`), mdef:number(row.MagicDefense ?? 0,`${name}/MagicDefense`),
      baseStats, hit:(row.Level ?? 1)+baseStats.dex, flee:(row.Level ?? 1)+baseStats.agi,
      race, size:(row.Size ?? 'Small').toLowerCase(), element, elementLv:number(row.ElementLevel ?? 1,`${name}/ElementLevel`,1,4),
      baseExp:number(row.BaseExp ?? 0,`${name}/BaseExp`), jobExp:number(row.JobExp ?? 0,`${name}/JobExp`),
      aggressive, attackIntervalMs:Math.max(number(row.AttackDelay ?? 0,`${name}/AttackDelay`),number(row.AttackMotion ?? 0,`${name}/AttackMotion`)), sourceWalkSpeed:number(row.WalkSpeed ?? 150,`${name}/WalkSpeed`,1),
      sourceAttackRange:number(row.AttackRange ?? 0,`${name}/AttackRange`),
      sourceDrops:(row.Drops ?? []).map(drop => ({ item:drop.Item, rate:number(drop.Rate ?? 1,`${name}/Drop rate`,0,10000) })) };
  }
  const jobRows = await database('db/job_stats.yml', 'JOB_STATS');
  const JOB_STATS = {};
  for (const [id,name] of Object.entries(jobs)) {
    let row = { MaxWeight:20000, HpFactor:0, HpIncrease:500, SpFactor:0, SpIncrease:100, BaseASPD:{} };
    const relevant = jobRows.filter(r => Object.hasOwn(r.Jobs ?? {},name));
    assert(relevant.length, `Missing job ${name}`);
    for (const patch of relevant) row = merge(row, patch);
    const maxBaseLevel=number(row.MaxBaseLevel, `${name}/MaxBaseLevel`,1,275);
    const maxJobLevel=number(row.MaxJobLevel, `${name}/MaxJobLevel`,1,275);
    function points(field, key, start, factor, increase) {
      const byLevel = new Map((row[field] ?? []).map(r=>[r.Level,r[key]]));
      return Array.from({length:maxBaseLevel}, (_,i) => {
        const level=i+1;
        let fallback=start+Math.floor(level*increase/100);
        for(let lv=2;lv<=level;lv++) fallback+=Math.floor(factor/100*lv+0.5);
        return number(byLevel.get(level) || fallback,`${name}/${field}/${level}`,1);
      });
    }
    JOB_STATS[id] = { maxBaseLevel,maxJobLevel,maxWeight:number(row.MaxWeight,`${name}/weight`),
      hpFactor:number(row.HpFactor,`${name}/HpFactor`),hpIncrease:number(row.HpIncrease,`${name}/HpIncrease`),
      spFactor:number(row.SpFactor,`${name}/SpFactor`),spIncrease:number(row.SpIncrease,`${name}/SpIncrease`),
      baseHp:points('BaseHp','Hp',35,row.HpFactor,row.HpIncrease),baseSp:points('BaseSp','Sp',10,row.SpFactor,row.SpIncrease),
      baseAspdDelayByWeapon:Object.fromEntries(Object.entries(weapons).map(([weapon,src])=>[weapon,number(row.BaseASPD[src] ?? 2000,`${name}/ASPD/${src}`,1)])),
      bonusStats:(row.BonusStats ?? []).filter(r=>r.Level<=maxJobLevel).map(r=>({level:number(r.Level,`${name}/bonus level`,1,maxJobLevel),stats:Object.fromEntries(Object.entries(statNames).filter(([,key])=>r[key] !== undefined).map(([key,src])=>[key,number(r[src],`${name}/bonus/${src}`,-32768,32767)]))})) };
  }
  // Hash implementation evidence as well as every imported YAML file.
  for (const path of ['src/map/pc.cpp','src/map/mob.cpp','src/map/status.cpp','src/map/status.hpp','src/map/battle.cpp','db/pre-re/skill_db.yml',
    'src/map/skills/swordman/bash.cpp','src/map/skills/merchant/mammonite.cpp','src/map/skills/merchant/cartrevolution.cpp',
    'src/map/skills/archer/doublestrafe.cpp','src/map/skills/archer/arrowshower.cpp','LICENSE']) await read(path);
  const manifest = { schemaVersion:1, upstream:'https://github.com/monkey1sai/rathena', claimedSnapshot:'e985006', snapshotVerification:'User-supplied commit label; Git metadata not inspected. SHA256 identifies actual input bytes.', mode:'Pre-Renewal stock database; db/import excluded', hpSpMode:'HP_SP_TABLES data with JobDatabase formula fallback for zero/missing levels', files:Object.fromEntries(Object.entries(hashes).sort(([a],[b])=>a.localeCompare(b))) };
  return { ELEMENT_TABLE,WEAPON_SIZE_PENALTY,MONSTER_STATS,JOB_STATS,manifest };
}

export function render(data) {
  const notice = `/**\n * GENERATED by tools/rathena/import-pre-re.mjs; do not hand edit.\n * Data derived from rAthena, Copyright (C) rAthena Development Team.\n * Licensed under GNU GPL version 3 or (at your option) any later version.\n * Distributed WITHOUT ANY WARRANTY. See tools/rathena/LICENSE.rathena.\n * Provenance: rathena-source-manifest.json. This is a source import, not REA output.\n */\nimport type { RoBaseStats, RoElement, RoJobId, RoRace, RoSize, RoWeaponType } from '../stats/types';\n\nexport interface ImportedMonsterStats {\n  sourceId:number; sourceAegisName:string; level:number; maxHp:number; atkMin:number; atkMax:number; def:number; mdef:number;\n  baseStats:RoBaseStats; hit:number; flee:number; race:RoRace; size:RoSize; element:RoElement; elementLv:1|2|3|4;\n  baseExp:number; jobExp:number; attackIntervalMs:number; sourceWalkSpeed:number; sourceAttackRange:number;\n  sourceDrops:{item:string;rate:number}[];\n}\nexport interface ImportedJobStats {\n  maxBaseLevel:number; maxJobLevel:number; maxWeight:number; hpFactor:number; hpIncrease:number; spFactor:number; spIncrease:number;\n  /** Arrays use base level minus one as index. */\n  baseHp:number[]; baseSp:number[]; baseAspdDelayByWeapon:Record<RoWeaponType,number>;\n  /** Per-level increments; consumers sum only entries up to the current job level. */\n  bonusStats:{level:number;stats:Partial<RoBaseStats>}[];\n}\n`;
  const types={ELEMENT_TABLE:'Record<1|2|3|4,Record<RoElement,Record<RoElement,number>>>',WEAPON_SIZE_PENALTY:'Record<RoWeaponType,Record<RoSize,number>>',MONSTER_STATS:'Record<string,ImportedMonsterStats & { aggressive: boolean }>',JOB_STATS:'Record<RoJobId,ImportedJobStats>'};
  return notice+Object.entries(types).map(([name,type])=>`\nexport const ${name}: ${type} = ${JSON.stringify(data[name],null,2)};\n`).join('');
}

export async function run(argv=process.argv.slice(2)) {
  const args=[...argv]; let source; let check=false;
  while(args.length) { const arg=args.shift(); if(arg==='--source') source=args.shift(); else if(arg==='--check') check=true; else throw new Error(`Unknown argument ${arg}`); }
  assert(source,'Usage: node tools/rathena/import-pre-re.mjs --source D:/rathena-ref [--check]');
  const data=await buildData(source);
  const outputs={ 'src/data/generated/rathenaPreRe.ts':render(data), 'src/data/generated/rathena-source-manifest.json':JSON.stringify(data.manifest,null,2)+'\n', 'tools/rathena/LICENSE.rathena':(await readFile(resolve(source,'LICENSE'),'utf8')).replace(/\r\n/g,'\n') };
  for(const [path,content] of Object.entries(outputs)) {
    const target=resolve(root,path);
    if(check) assert(await readFile(target,'utf8')===content,`Generated output differs: ${path}`);
    else { await mkdir(dirname(target),{recursive:true}); await writeFile(target,content); }
  }
  console.log(`${check?'PASS checked':'Generated'} ${Object.keys(outputs).length} files; 4 attribute levels, ${Object.keys(monsters).length} monsters, ${Object.keys(jobs).length} jobs.`);
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) run().catch(error=>{console.error(error.message);process.exitCode=1;});
