import {createServer} from 'vite';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),target=resolve(root,'unreal/Runehaven/SourceData');
const check=process.argv.includes('--check');
const server=await createServer({root,configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true},appType:'custom'});
try{
 const load=p=>server.ssrLoadModule('/'+p);
 const [{CLASS_CATALOG:C},{freezeClassProfile,classKit},{sixTraits},{PvpCombat}]=await Promise.all([load('src/config/classes.ts'),load('src/systems/classes/profile.ts'),load('src/systems/archStudy/sixStatPolicy.ts'),load('src/systems/pvp/index.ts')]);
 const unsigned=structuredClone(C);delete unsigned.growth.sourceDigest;
 const digest=createHash('sha256').update(JSON.stringify(unsigned)).digest('hex');if(digest!==C.growth.sourceDigest)throw Error('CLASS_DIGEST_DRIFT');
 const stats={str:1,agi:1,vit:1,int:1,dex:1,luk:1},cases=[],combatCases=[];
 const add=(name,input,actor='player')=>{try{const profile=freezeClassProfile(input);cases.push({name,input,actor,accepted:true,expected:{profile,traits:sixTraits(profile.derived),resourceMax:profile.resourcePolicy.max,resourcePolicy:profile.resourcePolicy,skills:classKit(actor,profile)}});}catch{cases.push({name,input,actor,accepted:false});}};
 for(const job of Object.keys(C.jobs))for(const baseLevel of [10,15,20]){
 const input={job,stats,baseLevel,jobLevel:10};add(job+'-'+baseLevel,input);
 for(const stat of Object.keys(stats))for(const value of [10,11,30,40,99])add(job+'-'+baseLevel+'-'+stat+'-'+value,{...input,stats:{...stats,[stat]:value}});
 }
 for(const job of ['swordsman','magician','constructor','bad'])add('reject-'+job,{job,stats,baseLevel:20,jobLevel:10});
 for(const baseLevel of [0,11,19,21,10.5,'10',null])add('reject-level-'+baseLevel,{job:'druid',stats,baseLevel,jobLevel:10});
 for(const job of Object.keys(C.jobs)){
 const p=freezeClassProfile({job,stats,baseLevel:20,jobLevel:10}),q=freezeClassProfile({job:'barbarian',stats,baseLevel:20,jobLevel:10});
 const kit=classKit('player',p),enemy=classKit('enemy',q);
 for(const skill of kit){
 const config={rulesVersion:C.version,actors:[{id:'player',name:'player',maxHealth:10000,maxResource:1000,classPolicy:p.resourcePolicy},{id:'enemy',name:'enemy',maxHealth:10000,maxResource:1000,classPolicy:q.resourcePolicy}],skills:[...kit,...enemy]};
 const core=new PvpCombat(config),steps=[];
 const action=(at,key)=>{core.advanceTo(at);const s=kit.find(x=>x.key===key);const command={type:'cast',actorId:'player',skillId:s.id,targetId:s.target==='self'?'player':'enemy'};const result=core.execute(command);steps.push({at,command,result});};
 let at=0;
 if(job==='barbarian'&&skill.cost>200){action(0,'cleave');at=1500;}
 if(skill.class?.requiredForm==='bear'){action(at,'form');at+=1500;}
 if(skill.class?.requiresPet){action(at,'summon');at+=3000;}
 if(skill.class?.secondaryCost){const builder=job==='assassin'?'pierce':'holyStrike';for(let i=0;i<skill.class.secondaryCost;i++){action(at,builder);at+=4000;}}
 action(at,skill.key);const end=at+skill.castMs+12000;core.advanceTo(end);
 combatCases.push({name:job+'/'+skill.key,config,steps,end,expected:core.snapshot()});
 }
 }
 const rootCase=structuredClone(combatCases.find(c=>c.name==='druid/roots'));rootCase.name='boundary/root-refresh-immunity';rootCase.steps=[];
 const rootSkill=rootCase.config.skills.find(s=>s.id==='rh:duel/v1/player/roots');Object.assign(rootSkill,{castMs:0,gcdMs:0,cooldownMs:0,cost:0});const rootCore=new PvpCombat(rootCase.config);
 for(const at of [0,100,200,300]){rootCore.advanceTo(at);const command={type:'cast',actorId:'player',skillId:rootSkill.id,targetId:'enemy'};rootCase.steps.push({at,command,result:rootCore.execute(command)});}
 rootCase.end=500;rootCore.advanceTo(500);rootCase.expected=rootCore.snapshot();
 if(rootCase.expected.actors[1].classAuras[0]?.expiresAt!==950)throw Error('ROOT_DR_BOUNDARY');combatCases.push(rootCase);
 for(const [name,data] of [['classes-catalog.json',C],['classes-profile-fixtures.json',{version:C.version,cases}],['classes-combat-fixtures.json',{version:C.version,cases:combatCases}]]){
 const bytes=JSON.stringify(data,null,2)+'\n',path=resolve(target,name);if(check){if(await readFile(path,'utf8')!==bytes)throw Error('Non-reproducible export: '+name);}else await writeFile(path,bytes);
 }
 console.log(JSON.stringify({status:'PASS',check,digest,profiles:cases.length,combat:combatCases.length,rejectedCommands:combatCases.flatMap(c=>c.steps.filter(s=>!s.result.ok).map(s=>({case:c.name,...s.result})))}));
}finally{await server.close();}
