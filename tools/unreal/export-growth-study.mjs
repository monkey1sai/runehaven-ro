import {createServer} from 'vite';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),target=resolve(root,'unreal/Runehaven/SourceData');
const check=process.argv.includes('--check');
const hash=b=>createHash('sha256').update(b).digest('hex');
const server=await createServer({root,configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true},appType:'custom'});
try {
 const load=p=>server.ssrLoadModule('/'+p);
 const [{freezeGrowthProfile,growthDuelKit,growthResourceMax,GROWTH_VERSION,GROWTH_SOURCE_DIGEST},{sixTraits},jobs]=await Promise.all([load('src/systems/growthStudy/profile.ts'),load('src/systems/archStudy/sixStatPolicy.ts'),load('src/data/stats/jobs.ts')]);
 const recorded=JSON.parse(await readFile(resolve(target,'sources.json'),'utf8')).sources,actual=[];
 for(const row of recorded){const value=hash(await readFile(resolve(root,row.path)));if(value.toUpperCase()!==row.sha256)throw Error('BASE_SOURCE_MISMATCH: '+row.path);actual.push([row.path,value]);}
 const digest=hash(JSON.stringify({sources:actual,catalog:hash(await readFile(resolve(target,'catalog.json'))),manifest:hash(await readFile(resolve(root,'src/data/generated/rathena-source-manifest.json')))}));
 if(digest!==GROWTH_SOURCE_DIGEST)throw Error('GROWTH_SOURCE_DIGEST_MISMATCH');
 const catalog=JSON.parse(await readFile(resolve(target,'catalog.json'),'utf8'));
 if(catalog.version!=='RH-UE-RULES-2A-v1'||catalog.baseLevel!==20||catalog.jobLevel!==10||catalog.initialPoints!==48)throw Error('BASE_CATALOG_MISMATCH');
 catalog.version=GROWTH_VERSION;catalog.growth={sourceDigest:digest,stages:{}};
 for(const level of [10,15,20]){const stage={};for(const job of ['swordsman','magician']){const row=jobs.getJobBasePoints(job,level);if(!Number.isSafeInteger(row.hp)||row.hp<1||!Number.isSafeInteger(row.sp)||row.sp<0)throw Error('INVALID_SOURCE_ROW');stage[job]=row;}catalog.growth.stages[String(level)]=stage;}
 const blank={str:1,agi:1,vit:1,int:1,dex:1,luk:1},cases=[];
 const add=(name,input,actor='player')=>{try{const profile=freezeGrowthProfile(input);const expected={profile,traits:sixTraits(profile.derived),resourceMax:growthResourceMax(profile),skills:growthDuelKit(actor,profile)};cases.push({name,input,actor,accepted:true,expected});}catch{cases.push({name,input,actor,accepted:false});}};
 for(const job of ['swordsman','magician'])for(const baseLevel of [10,15,20]){
  const common={job,stats:blank,baseLevel,jobLevel:10};add(job+'-'+baseLevel+'-minimum',common);
  for(const stat of Object.keys(blank))for(const value of [10,11,20,21,30,31,40,41])add(job+'-'+baseLevel+'-'+stat+'-'+value,{...common,stats:{...blank,[stat]:value}});
  const stats={...blank};
  for(const key of Object.keys(stats))for(let value=2;value<=99;value++){const next={...stats,[key]:value};try{freezeGrowthProfile({...common,stats:next});stats[key]=value;}catch{break;}}
  add(job+'-'+baseLevel+'-boundary-legal',{...common,stats});
  add(job+'-'+baseLevel+'-boundary-rejected',{...common,stats:{...stats,str:stats.str+1}});
 }
 for(const level of [0,9,11,14,16,19,21,10.5,'10',null])add('invalid-base-'+JSON.stringify(level),{job:'swordsman',stats:blank,baseLevel:level,jobLevel:10});
 for(const level of [0,9,11,10.5,'10',null])add('invalid-job-'+JSON.stringify(level),{job:'swordsman',stats:blank,baseLevel:10,jobLevel:level});
 const common={job:'swordsman',stats:blank,baseLevel:10,jobLevel:10};
 for(const [name,input] of [['missing-level',{job:'swordsman',stats:blank,jobLevel:10}],['extra',{...common,extra:1}],['bad-job',{...common,job:'novice'}],['bad-stat',{...common,stats:{...blank,str:1.5}}],['null',null],['array',[]]])add(name,input);
 for(const actor of ['', 'Player', 'player/a', 'a'.repeat(33), 'a_b-9'])add('actor-'+actor,common,actor);
 const outputs=[['growth-catalog.json',catalog],['growth-profile-fixtures.json',{version:GROWTH_VERSION,cases}]];
 for(const [name,data] of outputs){const bytes=JSON.stringify(data,null,2)+'\n',path=resolve(target,name);if(check){if(await readFile(path,'utf8')!==bytes)throw Error('Non-reproducible export: '+name);}else await writeFile(path,bytes);}
 console.log(JSON.stringify({status:'PASS',check,sourceDigest:digest,cases:cases.length,accepted:cases.filter(c=>c.accepted).length,rejected:cases.filter(c=>!c.accepted).length}));
}finally{await server.close();}
