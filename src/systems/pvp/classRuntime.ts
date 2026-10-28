import type { ActorSnapshot, SkillDefinition } from './index';
export const CLASS_VERSION = 'RH-CLASSES-v1';
export type ClassPolicy = { job: string; kind: 'rage'|'mana'|'energy'|'legacy'; initial: number; max: number; regenPerSecond: number; secondaryMax: number };
export type ClassMeta = { requiredForm?: 'human'|'bear'; rearOnly?: boolean; outOfCombat?: boolean; requiresPet?: boolean; secondaryCost?: number; gainResource?: number; gainSecondary?: number };
export type ClassState = { job:string;resourceKind:string;secondary:number;secondaryMax:number;secondaryTarget:string;form:'human'|'bear';lastHostileAt:number;regenAt:number };
export type PetState = { ownerId:string;targetId:string;targetGeneration:number;amount:number;intervalMs:number;range:number;nextAttack:number;buffMultiplier:number;buffUntil:number };
export type ClassAura = {id:number;skillId:string;sourceId:string;expiresAt:number;kind:string;amount:number;nextTick:number;intervalMs:number;damageKind:'physical'|'magical';dispel:string;multiplier:number};
export type ClassEffect =
 | {type:'modifier';kind:'attack'|'defense';multiplier:number;durationMs:number;dispel?:string}
 | {type:'damage';amount:number;damageKind:'physical'|'magical'}
 | {type:'heal';amount:number}
 | {type:'lifesteal';amount:number;damageKind:'physical'|'magical';healRatio:number}
 | {type:'periodic';amount:number;damageKind:'physical'|'magical';kind:'damage'|'heal';intervalMs:number;durationMs:number;dispel:'curse'|'poison'|'magic'}
 | {type:'status';kind:'root'|'slow'|'stealth'|'smoke'|'freedom';durationMs:number;multiplier:number;dispel:string}
 | {type:'dispel';categories:string[]}
 | {type:'form';form:'toggle-bear'}
 | {type:'pet';amount:number;health:number;intervalMs:number;range:number}
 | {type:'petOrder'} | {type:'petBuff';multiplier:number;durationMs:number};
const n=(x:unknown,max=1000000):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
const time=(x:unknown)=>n(x,120000)&&Number.isInteger(x)&&x>0;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const shape=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).every(k=>keys.includes(k))&&keys.every(k=>Object.hasOwn(x,k));
export function validClassPolicy(p:unknown):p is ClassPolicy {return obj(p)&&shape(p,['job','kind','initial','max','regenPerSecond','secondaryMax'])&&['barbarian','paladin','assassin','necromancer','druid','legacy'].includes(String(p.job))&&['rage','mana','energy','legacy'].includes(String(p.kind))&&n(p.max)&&n(p.initial,p.max as number)&&n(p.regenPerSecond,1000)&&n(p.secondaryMax,5)&&[p.max,p.initial,p.regenPerSecond,p.secondaryMax].every(Number.isInteger);}
export function validClassMeta(m:unknown):m is ClassMeta {return obj(m)&&Object.keys(m).every(k=>['requiredForm','rearOnly','outOfCombat','requiresPet','secondaryCost','gainResource','gainSecondary'].includes(k))&&(!('requiredForm'in m)||['human','bear'].includes(String(m.requiredForm)))&&['rearOnly','outOfCombat','requiresPet'].every(k=>!(k in m)||typeof m[k]==='boolean')&&['secondaryCost','gainResource','gainSecondary'].every(k=>!(k in m)||(n(m[k],1000)&&Number.isInteger(m[k])));}
export function validClassEffect(e:unknown):e is ClassEffect {
 if(!obj(e))return false;const kind=()=>['physical','magical'].includes(String(e.damageKind));
 switch(e.type){
 case 'modifier':return Object.keys(e).every(k=>['type','kind','multiplier','durationMs','dispel'].includes(k))&&['attack','defense'].includes(String(e.kind))&&n(e.multiplier,100)&&time(e.durationMs)&&(!('dispel'in e)||['curse','poison','magic','none'].includes(String(e.dispel)));
 case 'damage':return shape(e,['type','amount','damageKind'])&&n(e.amount)&&kind();
 case 'heal':return shape(e,['type','amount'])&&n(e.amount);
 case 'lifesteal':return shape(e,['type','amount','damageKind','healRatio'])&&n(e.amount)&&kind()&&n(e.healRatio,1);
 case 'periodic':return shape(e,['type','amount','damageKind','kind','intervalMs','durationMs','dispel'])&&n(e.amount)&&kind()&&['damage','heal'].includes(String(e.kind))&&time(e.intervalMs)&&time(e.durationMs)&&(e.durationMs as number)%(e.intervalMs as number)===0&&['curse','poison','magic'].includes(String(e.dispel));
 case 'status':return shape(e,['type','kind','durationMs','multiplier','dispel'])&&['root','slow','stealth','smoke','freedom'].includes(String(e.kind))&&time(e.durationMs)&&n(e.multiplier,1)&&['magic','poison','curse','none'].includes(String(e.dispel));
 case 'dispel':return shape(e,['type','categories'])&&Array.isArray(e.categories)&&e.categories.length>0&&e.categories.every(x=>['poison','curse','magic'].includes(x));
 case 'form':return shape(e,['type','form'])&&e.form==='toggle-bear';
 case 'pet':return shape(e,['type','amount','health','intervalMs','range'])&&n(e.amount)&&n(e.health)&&e.health>0&&time(e.intervalMs)&&n(e.range,30000);
 case 'petOrder':return shape(e,['type']);
 case 'petBuff':return shape(e,['type','multiplier','durationMs'])&&n(e.multiplier,3)&&time(e.durationMs);
 default:return false;
 }
}
type Hooks={emit:(type:string,a:ActorSnapshot,s?:string,t?:string,d?:string)=>void;damage:(a:ActorSnapshot,t:ActorSnapshot,s:SkillDefinition,amount:number,kind:'physical'|'magical')=>number;eligible:(a:string,s:string,t:string,at:number)=>string|undefined};
export class ClassRuntime {
 now=0;private serial=0;private generations=new Map<string,number>();private policies=new Map<string,ClassPolicy>();
 constructor(private actors:ActorSnapshot[],private caps:Map<string,number>,policies:{id:string;policy:ClassPolicy}[],private hooks:Hooks){for(const {id,policy} of policies){this.policies.set(id,{...policy});const a=this.actor(id)!;a.resource=policy.initial;a.generation=0;a.classAuras=[];a.classState={job:policy.job,resourceKind:policy.kind,secondary:0,secondaryMax:policy.secondaryMax,secondaryTarget:'',form:'human',lastHostileAt:-5000,regenAt:1000};}}
 private actor(id:string){return this.actors.find(a=>a.id===id);}
 private emit(type:string,a:ActorSnapshot,s?:string,t?:string,d?:string){this.hooks.emit(type,a,s,t,d);}
 petFor(a:ActorSnapshot){return this.actors.find(p=>p.pet?.ownerId===a.id&&p.health>0);}
 visible(a:ActorSnapshot){return !a.classAuras?.some(x=>['stealth','smoke'].includes(x.kind));}
 movement(a:ActorSnapshot){if(a.classAuras?.some(x=>x.kind==='root'))return 0;return Math.min(1,...(a.classAuras??[]).filter(x=>['slow','stealth'].includes(x.kind)).map(x=>x.multiplier));}
 blocked(a:ActorSnapshot,s:SkillDefinition,t?:ActorSnapshot):string|undefined {
 const m=s.class,c=a.classState;if(!c)return 'class-state';
 if(m?.requiredForm&&m.requiredForm!==c.form)return 'form';
 if(m?.secondaryCost&&(c.secondary<m.secondaryCost||(c.job==='assassin'&&(t!==undefined&&c.secondaryTarget!==t.id))))return 'secondary';
 if(m?.outOfCombat&&this.now-c.lastHostileAt<5000)return 'in-combat';
 if(m?.requiresPet&&!this.petFor(a))return 'pet-missing';
 if(t&&t!==a&&!this.visible(t))return 'target-hidden';
 if(t&&(t.pet?.ownerId===a.id||a.pet?.ownerId===t.id||(a.pet&&t.pet&&a.pet.ownerId===t.pet.ownerId)))return 'friendly-target';
 }
 pay(a:ActorSnapshot,s:SkillDefinition){if(s.class?.secondaryCost){a.classState!.secondary-=s.class.secondaryCost;this.emit('secondary-spent',a,s.id,a.id,String(s.class.secondaryCost));}}
 gain(a:ActorSnapshot,t:ActorSnapshot,s:SkillDefinition,loss:number){if(loss<=0||!a.classState)return;const m=s.class;if(m?.gainResource){const cap=this.policies.get(a.id)!.max,before=a.resource;a.resource=Math.min(cap,a.resource+m.gainResource);this.emit('resource-restored',a,s.id,a.id,String(a.resource-before));}if(m?.gainSecondary){const c=a.classState;if(c.job==='assassin'&&c.secondaryTarget!==t.id)c.secondary=0;c.secondaryTarget=t.id;const before=c.secondary;c.secondary=Math.min(c.secondaryMax,c.secondary+m.gainSecondary);this.emit('secondary-gained',a,s.id,t.id,String(c.secondary-before));}}
 setTarget(id:string,target:string){const a=this.actor(id),c=a?.classState;if(c?.job==='assassin'&&c.secondaryTarget!==target){c.secondary=0;c.secondaryTarget=target;this.emit('secondary-reset',a!,undefined,target);}}
 heal(a:ActorSnapshot,amount:number,s?:string,source?:ActorSnapshot){if(a.health<=0)return;const gain=Math.min(Math.max(0,this.caps.get(a.id)!-a.health),Math.round(amount));a.health+=gain;this.emit('healed',source??a,s,a.id,String(gain));}
 damaged(a:ActorSnapshot,t:ActorSnapshot,loss:number){if(loss<=0)return;for(const x of [a,t]){if(x.classState)x.classState.lastHostileAt=this.now;for(const aura of [...(x.classAuras??[])])if(['stealth','smoke'].includes(aura.kind))this.remove(x,aura,'revealed');}if(t.health<=0){for(const aura of [...(t.classAuras??[])])this.remove(t,aura,'death');for(const pet of this.actors.filter(p=>p.pet?.ownerId===t.id&&p.health>0)){pet.health=0;pet.cast=null;this.emit('pet-removed',pet,undefined,t.id,'owner-death');}}}
 private remove(a:ActorSnapshot,x:ClassAura,reason:string){a.classAuras=a.classAuras!.filter(y=>y.id!==x.id);if(x.kind==='root'){const dr=a.dr.find(d=>d.group==='root')!;dr.activeCount--;if(!dr.activeCount)dr.resetAt=this.now;}this.emit('class-aura-removed',a,x.skillId,a.id,reason+':'+x.kind);}
 private aura(a:ActorSnapshot,t:ActorSnapshot,s:SkillDefinition,e:Partial<ClassAura>&{kind:string;durationMs:number}){
 for(const x of [...(t.classAuras??[])])if(x.sourceId===a.id&&x.skillId===s.id&&x.kind===e.kind)this.remove(t,x,'refresh');
const x:ClassAura={id:++this.serial,skillId:s.id,sourceId:a.id,expiresAt:this.now+e.durationMs,kind:e.kind,amount:e.amount??0,nextTick:e.intervalMs?this.now+e.intervalMs:0,intervalMs:e.intervalMs??0,damageKind:e.damageKind??'magical',dispel:e.dispel??'none',multiplier:e.multiplier??1};t.classAuras!.push(x);this.emit('class-aura-applied',a,s.id,t.id,e.kind+':'+e.durationMs);
 }
 effect(a:ActorSnapshot,t:ActorSnapshot,s:SkillDefinition,e:ClassEffect):boolean {
 switch(e.type){
 case 'modifier':this.aura(a,t,s,{...e,dispel:e.dispel??'none'});return true;
 case 'heal':this.heal(a,e.amount,s.id);return true;
 case 'lifesteal':{const loss=this.hooks.damage(a,t,s,e.amount,e.damageKind);this.heal(a,loss*e.healRatio,s.id);return true;}
 case 'periodic':this.aura(a,t,s,{...e,kind:e.kind==='damage'?'dot':'hot'});return true;
 case 'status':{
 if(['root','slow'].includes(e.kind)&&t.classAuras?.some(x=>x.kind==='freedom')){this.emit('control-immune',a,s.id,t.id,e.kind);return true;}
 if(e.kind==='freedom')for(const x of [...(a.classAuras??[])])if(['root','slow'].includes(x.kind))this.remove(a,x,'freedom');
 let duration=e.durationMs;
 if(e.kind==='root'){let dr=t.dr.find(d=>d.group==='root');if(!dr){dr={group:'root',level:0,activeCount:0,resetAt:null};t.dr.push(dr);}if(!dr.activeCount&&dr.resetAt!==null&&this.now-dr.resetAt>15000)dr.level=0;duration=Math.trunc(duration*[1,.5,.25,0][Math.min(dr.level,3)]);if(!duration){this.emit('control-immune',a,s.id,t.id,'root');return true;}dr.level++;dr.activeCount++;dr.resetAt=null;}
 this.aura(a,t,s,{...e,durationMs:duration});return true;}
 case 'dispel':{const x=(a.classAuras??[]).filter(x=>e.categories.includes(x.dispel)&&(['dot','root','slow'].includes(x.kind)||(x.kind==='attack'&&x.multiplier<1))).sort((x,y)=>x.id-y.id)[0];if(x)this.remove(a,x,'dispel');else this.emit('dispel-empty',a,s.id,a.id);return true;}
 case 'form':a.classState!.form=a.classState!.form==='human'?'bear':'human';this.emit('form-changed',a,s.id,a.id,a.classState!.form);return true;
 case 'pet':{
 const id=a.id+'_pet',generation=(this.generations.get(id)??0)+1;this.generations.set(id,generation);let p=this.actor(id);
 if(p){p.health=0;p.cast=null;this.emit('pet-removed',p,undefined,a.id,'replaced');}
 const fresh:ActorSnapshot={id,name:'Skeleton',health:e.health,resource:0,cast:null,auras:[],cooldowns:{},categoryCooldowns:{},schoolLocks:{},gcdUntil:0,dr:[],generation,classAuras:[],pet:{ownerId:a.id,targetId:'',targetGeneration:0,amount:e.amount,intervalMs:e.intervalMs,range:e.range,nextAttack:this.now+e.intervalMs,buffMultiplier:1,buffUntil:0}};
 if(p)Object.assign(p,fresh);else {p=fresh;this.actors.push(p);}this.caps.set(id,e.health);this.emit('pet-summoned',a,s.id,id,String(generation));return true;}
 case 'petOrder':{const p=this.petFor(a)!;p.pet!.targetId=p.pet!.targetId===t.id?'':t.id;p.pet!.targetGeneration=t.generation??0;this.emit('pet-order',a,s.id,p.id,p.pet!.targetId||'follow');return true;}
 case 'petBuff':{const p=this.petFor(a)!;p.pet!.buffMultiplier=e.multiplier;p.pet!.buffUntil=this.now+e.durationMs;this.emit('pet-buffed',a,s.id,p.id,String(e.durationMs));return true;}
 default:return false;
 }
 }
 nextDeadline(){return Math.min(...this.actors.flatMap(a=>a.health<=0?[]:[...(a.classAuras??[]).map(x=>x.nextTick||x.expiresAt),...(a.classState?[a.classState.regenAt]:[]),...(a.pet?[a.pet.nextAttack]:[])]));}
 tick(at:number){this.now=at;
 for(const t of this.actors)for(const x of [...(t.classAuras??[])].sort((a,b)=>a.id-b.id))if(t.health>0&&x.nextTick&&x.nextTick<=at){const a=this.actor(x.sourceId)!;if(x.kind==='hot'){if(a.health>0)this.heal(t,x.amount,x.skillId,a);}else {const s={id:x.skillId,school:[x.damageKind]} as SkillDefinition;this.hooks.damage(a,t,s,x.amount,x.damageKind);}x.nextTick+=x.intervalMs;if(x.nextTick>x.expiresAt)x.nextTick=0;}
 for(const a of this.actors){const c=a.classState;if(a.health>0&&c&&c.regenAt<=at){const p=this.policies.get(a.id)!;const before=a.resource;a.resource=Math.min(p.max,a.resource+p.regenPerSecond);c.regenAt+=1000;if(a.resource>before)this.emit('resource-regenerated',a,undefined,a.id,String(a.resource-before));}}
 for(const a of this.actors){const p=a.pet;if(!p||a.health<=0||p.nextAttack>at)continue;p.nextAttack+=p.intervalMs;if(a.auras.some(x=>x.kind==='control'&&x.expiresAt>at))continue;const owner=this.actor(p.ownerId),t=this.actor(p.targetId);if(!owner||owner.health<=0){a.health=0;continue;}if(!t||t.health<=0||(t.generation??0)!==p.targetGeneration||!this.visible(t))continue;const s={id:'rh:duel/v1/'+a.id+'/basic',school:['physical']} as SkillDefinition;if(this.hooks.eligible(a.id,s.id,t.id,at))continue;this.hooks.damage(a,t,s,p.amount*(p.buffUntil>at?p.buffMultiplier:1),'physical');}
 for(const a of this.actors)for(const x of [...(a.classAuras??[])])if(x.expiresAt<=at)this.remove(a,x,'expired');
 }
}
