// Original TS core is the oracle. Inputs are data; expected is never an implementation input.
import { createServer } from 'vite';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),check=process.argv.includes('--check');
const target=resolve(root,'unreal/Runehaven/SourceData'),qa=resolve(root,'docs/qa/unreal-rules-2b-20261022');
const hash=b=>createHash('sha256').update(b).digest('hex').toUpperCase();
const server=await createServer({root,configFile:false,server:{middlewareMode:true},appType:'custom'});
const clean=v=>JSON.parse(JSON.stringify(v));
try {
 const [{PvpCombat},{freezeProfile},{SixStatPolicy,sixSkillId},{duelKit,resourceMax},{SIX_PRESETS}]=await Promise.all([
  server.ssrLoadModule('/src/systems/pvp/index.ts'),server.ssrLoadModule('/src/systems/archStudy/profile.ts'),server.ssrLoadModule('/src/systems/archStudy/sixStatPolicy.ts'),server.ssrLoadModule('/src/systems/duel/kit.ts'),server.ssrLoadModule('/src/config/sixStatPvp.ts')]);
 const actors=[{id:'a',name:'A',maxHealth:2000,maxResource:100},{id:'b',name:'B',maxHealth:2000,maxResource:100}];
 const skill=(id,effects=[],more={})=>({id,name:id,target:'enemy',school:['frost'],castMs:0,gcdMs:0,cooldownMs:0,cost:0,prevention:'silence',interruptible:true,effects,...more});
 const hit=(id='hit',amount=200,more={})=>skill(id,[{type:'damage',amount}],more);
 const cc=(id='cc',durationMs=8000,group='stun',more={})=>skill(id,[{type:'control',group,durationMs,...more}]);
 const cleanse=skill('cleanse',[{type:'cleanse'}],{target:'self',prevention:'none',usableWhileControlled:true});
 const bolt=hit('bolt',200,{castMs:2000,gcdMs:1500,cooldownMs:8000,cost:40});
 const kick=skill('kick',[{type:'interrupt',lockMs:5000}],{prevention:'none',cooldownMs:10000,cost:10});
 const mod=(id,kind,multiplier,durationMs,more={})=>skill(id,[{type:'modifier',kind,multiplier,durationMs}],{target:'self',usableWhileCasting:true,...more});
 const cast=(skillId,actorId='a',targetId='b')=>({op:'command',command:{type:'cast',skillId,actorId,...(targetId===undefined?{}:{targetId})}});
 const cancel=(actorId='a')=>({op:'command',command:{type:'cancel',actorId}});
 const advance=at=>({op:'advance',at});const query=rules=>({op:'query',rules});const cursor=value=>({op:'cursor',cursor:value});
 const scenarios=[];
 function add(name,skills,steps,extras={}){scenarios.push({name,mode:'core',config:{actors,skills},steps,...extras});}
 add('gcd-cost-category-launch',[{...bolt,categoryId:'shared',categoryCooldownMs:4000},skill('sibling',[],{categoryId:'shared',categoryCooldownMs:4000})],
  [cast('bolt'),advance(1499),advance(1500),advance(1999),advance(2000),cast('bolt'),cast('sibling'),advance(6000),cast('sibling'),advance(10000),cast('bolt'),cursor(0),cursor(2)]);
 add('fake-cast-offgcd-and-empty-interrupt',[bolt,kick,mod('guard','defense',.5,3000,{cooldownMs:9000})],
  [cast('bolt'),advance(100),cast('guard','a','a'),cancel(),cast('kick','b','a'),cast('bolt'),advance(2100)]);
 add('interrupt-multischool-boundary',[{...bolt,school:['frost','fire']},kick,hit('holy',70,{school:['holy'],gcdMs:1500,cost:15})],
  [cast('bolt'),advance(100),cast('kick','b','a'),cast('bolt'),cast('holy'),advance(1600),cast('bolt'),advance(5099),cast('bolt'),advance(5100),cast('bolt'),advance(7100)]);
 for(const [name,overrides] of [['uninterruptible',{interruptible:false}],['no-silence-prevention',{prevention:'none'}]])
  add(name,[{...bolt,...overrides},kick],[cast('bolt'),advance(100),cast('kick','b','a'),advance(2000)]);
 add('launch-resource-recheck',[bolt,skill('spend',[],{cost:80,usableWhileCasting:true})],[cast('bolt'),advance(100),cast('spend'),advance(2000),cast('bolt')]);
 add('resource-fractional-cap-and-full',[skill('spend',[],{target:'self',cost:33.3}),skill('recover',[{type:'resource',amount:20.1}],{target:'self',castMs:100,cooldownMs:1})],
  [cast('recover','a','a'),cast('spend','a','a'),cast('recover','a','a'),advance(100),advance(101),cast('recover','a','a'),advance(201),cast('recover','a','a')]);
 for(const ms of [14999,15000,15001])add(`dr-reset-${ms}`,[cc(),cleanse],[cast('cc'),advance(1000),cast('cleanse','b','b'),advance(1000+ms),cast('cc')]);
 add('dr-full-half-quarter-immune',[cc(),cleanse],[cast('cc'),cast('cleanse','b','b'),cast('cc'),cast('cleanse','b','b'),cast('cc'),cast('cleanse','b','b'),cast('cc')]);
 for(const duration of [3,5])add(`dr-trunc-${duration}`,[cc('odd',duration),cleanse],[cast('odd'),cast('cleanse','b','b'),cast('odd'),cast('cleanse','b','b'),cast('odd')]);
 add('dr-overlap-selective-cleanse',[cc('long',10000),cc('short',2000),cc('poly',4000,'disorient'),skill('stun-cleanse',[{type:'cleanse',group:'stun'}],{target:'self',usableWhileControlled:true})],
  [cast('long'),advance(500),cast('short'),cast('poly'),advance(1500),cast('stun-cleanse','b','b'),advance(4500),advance(10000)]);
 add('dr-immune-keeps-active-refresh',[cc(),cleanse],[cast('cc'),advance(100),cast('cc'),advance(200),cast('cc'),advance(300),cast('cc'),advance(2200)]);
 add('exclusive-cross-caster',[cc('rank1',8000,'stun',{exclusiveKey:'chain'}),cc('rank2',6000,'stun',{exclusiveKey:'chain'})],
  [cast('rank1'),advance(100),cast('rank2','c','b'),advance(200),cast('rank1'),advance(300),cast('rank2','c','b'),advance(2200)],{config:{actors:[...actors,{id:'c',name:'C',maxHealth:2000,maxResource:100}],skills:[cc('rank1',8000,'stun',{exclusiveKey:'chain'}),cc('rank2',6000,'stun',{exclusiveKey:'chain'})]}});
 add('control-cancel-and-release',[cc(),bolt,{...cleanse,cooldownMs:120000}],[cast('bolt','b','a'),cast('cc'),cast('bolt','b','a'),cast('cleanse','b','b'),cast('cleanse','b','b'),advance(2000)]);
 for(const duration of [2000,3000])add(`expiry-before-impact-${duration}`,[bolt,mod('burst','attack',1.5,4000),mod('guard','defense',.5,duration)],
  [cast('guard','b','b'),cast('bolt'),advance(500),cast('burst','a','a'),advance(1999),advance(2000),advance(4500)]);
 add('modifier-refresh-and-order',[mod('buff','attack',1.1,3000),mod('buff2','attack',1.5,1000),mod('guard','defense',.5,1000),hit('small',1.3333333333333333)],
  [cast('buff','a','a'),advance(100),cast('buff','a','a'),cast('buff2','a','a'),cast('guard','b','b'),cast('small'),advance(1100),cast('small'),advance(3100)]);
 for(const amount of [.499999999999,.5,.500000000001,1.5,450359962737049.5])add(`round-${amount}`,[hit('round',amount)],[cast('round')]);
 add('target-bound-launch-recheck',[bolt,hit('kill',9999)],
  [cast('bolt'),cast('kill','c','b'),advance(2000)],{config:{actors:[...actors,{id:'c',name:'C',maxHealth:2000,maxResource:100}],skills:[bolt,hit('kill',9999)]}});
 add('same-time-death-order',[hit('kill',9999,{castMs:1000}),mod('guard','defense',1,1000)],
  [cast('guard','b','b'),cast('kill'),cast('kill','b','a'),advance(1000),cast('kill','b','a')]);
 add('death-stops-remaining-effects',[skill('kill-and-control',[{type:'damage',amount:9999},{type:'control',group:'stun',durationMs:3000}]),bolt,mod('guard','defense',1,3000)],
  [cast('guard','b','b'),cast('bolt','b','a'),cast('kill-and-control'),advance(3000),cancel('b')]);
 add('moving-cancel-before-completion',[bolt],[cast('bolt'),query([{actorId:'a',reason:'moving'}]),advance(100),query([]),cast('bolt'),advance(2100)]);
 add('moving-at-completion',[bolt],[cast('bolt'),query([{actorId:'a',fromMs:2000,reason:'moving'}]),advance(2000)]);
 add('los-rejected-at-launch-gcd-persists',[{...bolt,castMs:1000}],[cast('bolt'),query([{fromMs:1000,reason:'line-of-sight'}]),advance(1000),query([]),cast('bolt'),advance(1500),cast('bolt')]);
 add('instant-recheck-can-fail',[hit()],[query([{call:2,reason:'range'}]),cast('hit')]);
 add('same-time-external-kick-after-advance',[{...bolt,castMs:1000},kick],[cast('bolt'),advance(1000),cast('kick','b','a')]);
 for(const split of [false,true])add(`split-clock-${split}`,[cc(),hit('slow',90,{castMs:9000})],[cast('cc'),cast('slow'),...(split?[1,777,8000,8001,9000,10000]:[10000]).map(advance)]);
 add('prototype-named-keys',[skill('toString',[],{cooldownMs:8000,categoryId:'valueOf',categoryCooldownMs:4000}),skill('other',[],{categoryId:'valueOf',categoryCooldownMs:4000})],
  [cast('toString'),cast('toString'),cast('other'),advance(4000),cast('other'),advance(8000),cast('toString')]);
 add('prototype-school-lock',[{...bolt,school:['toString','valueOf']},kick],[cast('bolt'),advance(100),cast('kick','b','a'),cast('bolt'),advance(5100),cast('bolt')]);
 add('invalid-command-time-cursor',[bolt],[{op:'command',command:null},{op:'command',command:{type:'dispel'}},cast('bolt','unknown'),cast('unknown'),cast('bolt','a','a'),cancel(),advance(-1),advance(.5),advance(100),advance(99),cursor(-1),cursor(.5),cursor(999),cursor(0)]);
 add('damage-policy-hit-miss-crit',[hit('x',1)],[cast('x'),cast('x'),cast('x')],{damageResults:[{amount:0,outcome:'miss'},{amount:1.5,outcome:'critical'},{amount:2.49999999999,outcome:'hit'}]});
 add('invalid-damage-policy-fault',[hit()],[cast('hit')],{damageResults:[{amount:-1,outcome:'hit'}]});
 const blank={str:1,agi:1,vit:1,int:1,dex:1,luk:1};
 for(const playerJob of ['swordsman','magician'])for(const enemyJob of ['swordsman','magician'])for(const [key,stats] of Object.entries(SIX_PRESETS)) {
  const profiles={player:{job:playerJob,stats},enemy:{job:enemyJob,stats:SIX_PRESETS.agi}};
  const id=(a,k)=>`rh:duel/v1/${a}/${k}`;
  const steps=[cast(id('enemy','basic'),'player','enemy'),cast(id('player','recover'),'player','player'),cast(id('player','burst'),'player','player'),cast(id('enemy','guard'),'enemy','enemy'),
    cast(id('player',playerJob==='swordsman'?'break':'frost'),'player','enemy'),advance(2100)];
  for(let n=0;n<22;n++)steps.push(advance(2200+n*1600),cast(id('player','basic'),'player','enemy'));
  steps.push(advance(40000),cast(id('player','control'),'player','enemy'),advance(42000),cast(id('enemy','release'),'enemy','enemy'),cast(id('player','recover'),'player','player'),advance(44000));
  scenarios.push({name:`duel-${playerJob}-${enemyJob}-${key}`,mode:'duel',profiles,steps});
 }
 scenarios.push({name:'duel-fake-cast-lock-school-resource',mode:'duel',profiles:{player:{job:'magician',stats:SIX_PRESETS.dex},enemy:{job:'swordsman',stats:blank}},steps:[
  cast('rh:duel/v1/player/frost','player','enemy'),advance(200),cancel('player'),cast('rh:duel/v1/enemy/interrupt','enemy','player'),
  cast('rh:duel/v1/player/frost','player','enemy'),advance(2500),advance(10200),cast('rh:duel/v1/player/frost','player','enemy'),advance(10400),cast('rh:duel/v1/enemy/interrupt','enemy','player'),
  cast('rh:duel/v1/player/frost','player','enemy'),cast('rh:duel/v1/player/fire','player','enemy'),advance(12000),cast('rh:duel/v1/player/recover','player','player'),advance(14000)]});

 function run(scenario) {
  let rules=[],queryCount=0,damageIndex=0;const queries=[];let policy,config,books;
  if(scenario.mode==='duel') {
   const issued=Object.entries(scenario.profiles).map(([id,p])=>({id,profile:freezeProfile(p)}));books=Object.fromEntries(issued.map(a=>[a.id,duelKit(a.id,a.profile)]));
   policy=new SixStatPolicy(issued);config={actors:issued.map(a=>({id:a.id,name:a.id==='player'?'玩家':'對手',maxHealth:a.profile.quantities.health,maxResource:resourceMax(a.profile)})),skills:Object.values(books).flat()};
  } else config=clean(scenario.config);
  const map=new Map();if(books)for(const [id,skills] of Object.entries(books))for(const s of skills)if(['basic','break','frost','fire'].includes(s.key))map.set(s.id,sixSkillId(id,s.key));
  const eligibility=(a,s,t,at)=>{
   queryCount++;let reason;
   if(books){const skill=books[a]?.find(x=>x.id===s);if(!skill)reason='skill-owner';else if(skill.target==='enemy'&&t!==(a==='player'?'enemy':'player'))reason='team';}
   if(!reason)reason=rules.find(r=>(!r.actorId||r.actorId===a)&&(!r.skillId||r.skillId===s)&&(!r.targetId||r.targetId===t)&&(r.fromMs===undefined||at>=r.fromMs)&&(r.toMs===undefined||at<=r.toMs)&&(!r.call||r.call===queryCount))?.reason;
   queries.push({actorId:a,skillId:s,targetId:t,at,reason:reason??null});return reason;
  };
  const damagePolicy=policy?((a,t,s,n)=>policy.resolve(a,t,map.get(s),n)):scenario.damageResults?(()=>scenario.damageResults[damageIndex++]):undefined;
  const core=new PvpCombat({...config,eligibility,damagePolicy});const output=[];let eventCursor=0;
  const initial=clean(core.snapshot());
  for(const step of scenario.steps){
   let result=null,error=null;
   try {
    if(step.op==='command')result=core.execute(step.command);
    else if(step.op==='advance')core.advanceTo(step.at);
    else if(step.op==='query')rules=step.rules;
    else if(step.op==='cursor')result=core.eventsSince(step.cursor);
    else throw Error('Unknown fixture step');
   } catch(e){error=e.message;}
   const delta=core.eventsSince(eventCursor);eventCursor=core.eventCount;
   output.push(clean({result,error,snapshot:core.snapshot(),withoutEvents:core.snapshot(false),delta,eventCount:core.eventCount,queries,rng:policy?.snapshot()??null}));
   // Mutation guard: changing the returned DTO must never write through into the core.
   const snap=core.snapshot();if(snap.actors.length){snap.actors[0].health=-999;snap.actors[0].cooldowns.injected=1;}snap.events.length=0;delta.length=0;
  }
  return {...scenario,initial,expected:output};
 }
 const fixtures=scenarios.map(run);
 const bad=[];const badConfig=(name,config)=>bad.push({name,config});
 badConfig('null',null);badConfig('missing',{});badConfig('actors-type',{actors:null,skills:[]});
 badConfig('duplicate-actor',{actors:[actors[0],actors[0]],skills:[]});badConfig('duplicate-skill',{actors,skills:[bolt,bolt]});
 for(const id of ['', '__proto__','constructor','prototype'])badConfig(`id-${id}`,{actors,skills:[skill(id)]});
 for(const field of ['castMs','gcdMs','cooldownMs','categoryCooldownMs'])for(const value of [-1,.5,Number.MAX_SAFE_INTEGER,null,'100'])
  if(field!=='categoryCooldownMs'||value!==null)badConfig(`time-${field}-${value}`,{actors,skills:[skill('bad',[],{categoryId:'x',[field]:value})]});
 for(const channel of ['channelMs','channel','channelled','channeled'])badConfig(channel,{actors,skills:[{...bolt,[channel]:1}]});
 badConfig('multi-control',{actors,skills:[skill('bad',[{type:'control',group:'stun',durationMs:1},{type:'control',group:'stun',durationMs:1}])]});
 badConfig('negative-damage',{actors,skills:[hit('bad',-1)]});badConfig('cast-while-casting',{actors,skills:[{...bolt,usableWhileCasting:true}]});
 badConfig('self-control',{actors,skills:[{...cc(),target:'self'}]});badConfig('enemy-resource',{actors,skills:[skill('bad',[{type:'resource',amount:1}])]});
 badConfig('missing-category',{actors,skills:[skill('bad',[],{categoryCooldownMs:1})]});
 badConfig('bad-exclusive',{actors,skills:[cc('bad',1,'stun',{exclusiveKey:'constructor'})]});
 const invalid=bad.map(c=>{let accepted=true;try{new PvpCombat(c.config);}catch{accepted=false;}if(accepted)throw Error(`Bad fixture unexpectedly accepted ${c.name}`);return {...c,accepted};});
 const prior=JSON.parse(await readFile(resolve(target,'sources.json'),'utf8'));
 const names=new Set([...prior.sources.map(x=>x.path),'src/systems/duel/world.ts','tests/unit/pvpCore.test.ts','tests/unit/pvpClock.test.ts']);
 const sources=[];for(const path of [...names].sort())sources.push({path,sha256:hash(await readFile(resolve(root,path)))});
 const counts={scenarios:fixtures.length,steps:fixtures.reduce((n,s)=>n+s.steps.length,0),invalidConfigs:invalid.length};
 const allEvents=fixtures.flatMap(s=>s.expected.at(-1).snapshot.events);
 for(const required of ['attack-missed','critical','control-immune','interrupt-missed','interrupted','cast-failed','death'])if(!allEvents.some(e=>e.type===required))throw Error(`Missing coverage ${required}`);
 const outputs=[['combat-fixtures.json',{version:'RH-UE-RULES-2B-v1',counts,scenarios:fixtures,invalid}],['combat-sources.json',{sources,exporterSha256:hash(await readFile(fileURLToPath(import.meta.url)))}]];
 if(!check)await mkdir(resolve(qa,'source'),{recursive:true});
 for(const [name,data] of outputs){const content=JSON.stringify(data,null,2)+'\n',path=resolve(target,name);if(check){if(await readFile(path,'utf8')!==content)throw Error(`Export drift ${name}`);}else await writeFile(path,content);}
 if(!check)for(const {path} of sources){const out=resolve(qa,'source',path);await mkdir(dirname(out),{recursive:true});await copyFile(resolve(root,path),out);}
 console.log(JSON.stringify({status:'PASS',check,...counts,sources:sources.length}));
} finally {await server.close();}
