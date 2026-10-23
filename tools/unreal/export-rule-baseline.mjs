// Offline export from the unchanged TS oracle. No network, credentials or engine mutation.
import { createServer } from 'vite';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const target=resolve(root,'unreal/Runehaven/SourceData');
const qa=resolve(root,'docs/qa/unreal-rules-2a-20261022');
const check=process.argv.includes('--check');
const hash=buffer=>createHash('sha256').update(buffer).digest('hex').toUpperCase();
const dependencies=new Set();
async function visit(path) {
  if(dependencies.has(path))return;
  if(!path.startsWith(root+"\\")&&!path.startsWith(root+'/'))throw Error('Source outside repository');
  dependencies.add(path);
  const source=await readFile(path,'utf8');
  for(const match of source.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)) {
    const base=resolve(dirname(path),match[1]);
    let next;
    for(const candidate of [base+'.ts',resolve(base,'index.ts')])try { await readFile(candidate); next=candidate; break; }catch{}
    if(!next)throw Error(`Missing dependency ${match[1]}`);
    await visit(next);
  }
}
for(const name of ['src/systems/archStudy/profile.ts','src/systems/archStudy/sixStatPolicy.ts','src/systems/duel/kit.ts'])await visit(resolve(root,name));
const sources=[];
for(const path of [...dependencies].sort())sources.push({path:relative(root,path).replaceAll('\\','/'),sha256:hash(await readFile(path))});
const server=await createServer({root,configFile:false,server:{middlewareMode:true},appType:'custom'});
try {
  const load=path=>server.ssrLoadModule('/'+path);
  const [{freezeProfile},{sixTraits},{duelKit,resourceMax},{DUEL_KITS},{SIX_PVP,SIX_PRESETS},{ARCH},jobs]=await Promise.all([
    load('src/systems/archStudy/profile.ts'),load('src/systems/archStudy/sixStatPolicy.ts'),load('src/systems/duel/kit.ts'),
    load('src/config/duel.ts'),load('src/config/sixStatPvp.ts'),load('src/config/archStudy.ts'),load('src/data/stats/jobs.ts')]);
  const blank={str:1,agi:1,vit:1,int:1,dex:1,luk:1};
  const catalog={version:'RH-UE-RULES-2A-v1',baseLevel:ARCH.baseLevel,jobLevel:ARCH.jobLevel,initialPoints:ARCH.initialPoints,six:SIX_PVP,jobs:{}};
  for(const job of ['swordsman','magician']) {
    const p=freezeProfile({job,stats:blank});
    catalog.jobs[job]={...jobs.getJobBasePoints(job,ARCH.baseLevel),bonus:jobs.getJobBonusStats(job,ARCH.jobLevel),
      delay:jobs.getJobAttackDelay(job,'barehand'),kit:duelKit('actor',p).map(skill=>{
        const row=DUEL_KITS[job].find(r=>r.key===skill.key);
        const template=structuredClone(skill);
        delete template.id;
        const result={key:skill.key,baseCastMs:row?.cast??0,template};
        const damage=template.effects.find(e=>e.type==='damage');
        if(damage){result.damageQuantity=skill.school.includes('physical')?'physical':'magical';result.damageCoefficient=damage.amount/p.quantities[result.damageQuantity];delete damage.amount;}
        return result;
      })};
  }
  const inputs=[];
  function add(name,job,stats,actor='player'){inputs.push({name,input:{job,stats},actor});}
  for(const job of ['swordsman','magician']) {
    add(`${job}-minimum`,job,blank);
    for(const [key,stats] of Object.entries(SIX_PRESETS))add(`${job}-${key}`,job,stats);
    // Cost 135 + two increments of 2 = exact budget 139; next increment is 141.
    add(`${job}-budget139`,job,{...SIX_PRESETS.str,agi:3});
    add(`${job}-budget141`,job,{...SIX_PRESETS.str,agi:4});
    add(`${job}-mixed`,job,{str:10,agi:10,vit:10,int:10,dex:10,luk:10});
    for(const key of Object.keys(blank))for(const value of [7,9,10,11,12,19,20,21,22,29,30,31,39,40,41,42])
      add(`${job}-${key}-${value}`,job,{...blank,[key]:value});
  }
  for(const value of [0,-1,1.5,100,'40',null])add(`invalid-stat-${JSON.stringify(value)}`,'swordsman',{...blank,str:value});
  inputs.push({name:'unknown-job',input:{job:'novice',stats:blank},actor:'player'},
    {name:'missing-stat',input:{job:'swordsman',stats:{str:1}},actor:'player'},
    {name:'extra-stat',input:{job:'swordsman',stats:{...blank,bonus:1}},actor:'player'},
    {name:'extra-profile',input:{job:'swordsman',stats:blank,level:20},actor:'player'},
    {name:'null-profile',input:null,actor:'player'},
    {name:'array-profile',input:[],actor:'player'});
  for(const actor of ['','Player','player/a','a'.repeat(33),'a_b-9'])add(`actor-${actor}`,'swordsman',blank,actor);
  const cases=inputs.map(test=>{
    try {const profile=freezeProfile(test.input);return {...test,accepted:true,expected:{profile,traits:sixTraits(profile.derived),resourceMax:resourceMax(profile),skills:duelKit(test.actor,profile)}};}
    catch{return {...test,accepted:false};}
  });
  const outputs=[['catalog.json',catalog],['profile-fixtures.json',{version:catalog.version,cases}],['sources.json',{sources,exporterSha256:hash(await readFile(fileURLToPath(import.meta.url)))}]];
  if(!check){await mkdir(target,{recursive:true});await mkdir(resolve(qa,'source'),{recursive:true});}
  for(const [name,data] of outputs){
    const bytes=JSON.stringify(data,null,2)+'\n',path=resolve(target,name);
    if(check){if(await readFile(path,'utf8')!==bytes)throw Error(`Non-reproducible export: ${name}`);}
    else await writeFile(path,bytes);
  }
  if(!check)for(const source of sources){const destination=resolve(qa,'source',source.path);await mkdir(dirname(destination),{recursive:true});await copyFile(resolve(root,source.path),destination);}
  console.log(JSON.stringify({status:'PASS',check,sources:sources.length,cases:cases.length,accepted:cases.filter(x=>x.accepted).length,rejected:cases.filter(x=>!x.accepted).length}));
} finally { await server.close(); }
