// Documentation-only reference calculations. Never import this file from src/.
// These checks do not implement CombatCore, an IndexedDB transaction, or a live recovery system.
import assert from 'node:assert/strict';
// Only the mode gate is modeled here; hostile spawn/ownership/digest checks remain product tests.
export function rewardEligibility(cfg,session){
 return session.profile==='RH-F1-candidate'&&session.modeFrozen===true&&cfg.sessionModes?.[session.mode]?.rewardsEligible===true;
}
export function deathCommit(previous,committed){
 return committed?{carry:{...previous,revision:previous.revision+1,hp:0,state:'dead'},publishedDeath:true}:{carry:previous,publishedDeath:false};
}
export function canRebind(profile,context){
 if(context.inCombat||context.casting||context.pendingEffect||context.pendingDurableBatch)return false;
 return context.sessionState==='created'||(context.sessionState==='active'&&profile==='RH-F1-candidate');
}
// The fixture has no live aura at now; lastEnd is the last control removal time.
export function stunDuration(policy,level,lastEnd,now){
 const reset=now-lastEnd>policy.resetAfterInactiveMs;
 return Math.trunc(3000*policy.factors[reset?0:Math.min(level,3)]);
}
export function rewardDecision(request,current){
 if(request.owner!==current.owner)return {kind:'reject',reason:'OWNER_MISMATCH'};
 if(!current.writer)return {kind:'reject',reason:'WRITER_LEASE'};
 if(current.receipt){
  if(request.digest!==current.receipt.digest)return {kind:'reject',reason:'REWARD_CONFLICT'};
  return {kind:'existing',id:current.receipt.id};
 }
 return request.expectedRevision===current.revision?{kind:'first-grant'}:{kind:'reject',reason:'REVISION_CONFLICT'};
}
export function recoverCosts(_checkpoint,carry,revision,max){
 if(!carry||carry.revision!==revision)throw Error('RECOVERY_CARRY_MISSING');
 return {hp:Math.min(carry.hp,max.hp),mana:Math.min(carry.mana,max.mana),cooldown:carry.cooldown};
}
export function manaLaunch(mana,regen,cost,ordering){
 const phase=k=>ordering.phases.find(p=>p.kinds.includes(k)).order;
 let launched=false;
 for(const kind of ['regen','launch'].sort((a,b)=>phase(a)-phase(b))){
  if(kind==='regen')mana+=regen;
  else if(mana>=cost){mana-=cost;launched=true;}
 }
 return {launched,mana};
}
export function boundedFromRaw(rawValues,n){
 const R=4294967295;
 if(!Number.isSafeInteger(n)||n<1||n>R)throw Error('BOUND_DOMAIN');
 const limit=Math.floor(R/n)*n;
 for(let i=0;i<rawValues.length;i++){
  const value=rawValues[i];
  if(!Number.isSafeInteger(value)||value<1||value>R)throw Error('RAW_DOMAIN');
  const raw=value-1;
  if(raw<limit)return {value:raw%n,consumed:i+1};
 }
 throw Error('NEED_MORE_RAW');
}
export function dropReport(cfg){
 assert(Array.isArray(cfg.lootPools),'lootPools required');
 return cfg.lootPools.flatMap(pool=>{
  const category=cfg.economy.independentRolls.find(r=>r.category===pool.category);
  assert(category&&pool.weightEach===1&&Number.isSafeInteger(pool.itemCount)&&pool.itemCount>0);
  const denominator=category.denominator*pool.itemCount;
  const p=category.numerator/denominator;
  const quantile=q=>Math.ceil(Math.log1p(-q)/Math.log1p(-p));
  return Array.from({length:pool.itemCount},(_,i)=>({
   category:pool.category,itemId:pool.itemPrefix+String(i+1).padStart(2,'0'),numerator:category.numerator,denominator,
   P50:quantile(.5),P90:quantile(.9),P99:quantile(.99),
   noDropByHours:Object.fromEntries(cfg.longTail.hours.map(h=>[String(h),Math.exp(h*90*Math.log1p(-p))])),
   noDropByEfficiency:cfg.longTail.efficiencies.map(e=>({killsPerHour:e.killsPerHour,byHours:Object.fromEntries(cfg.longTail.hours.map(h=>[String(h),Math.exp(h*e.killsPerHour*Math.log1p(-p))]))})),
  }));
 });
}
export function progressReport(cfg){
 const currencyPerKill=(cfg.economy.normalCurrency.min+cfg.economy.normalCurrency.max)/2;
 return cfg.longTail.efficiencies.flatMap(e=>cfg.longTail.hours.map(hours=>{
  const kills=e.killsPerHour*hours;
  const grossCurrency=kills*currencyPerKill;
  const potionCost=e.potionsPerHour*hours*cfg.f1ProductCandidate.consumables.priceEach;
  const netCurrency=grossCurrency-potionCost;
  const equipmentAffordable=Math.min(cfg.longTail.regularEquipmentCatalogCount,Math.max(0,Math.floor(netCurrency/cfg.economy.basicEquipmentPrice)));
  const regularMaterials=kills*cfg.economy.normalMaterialCount;
  const upgradesAffordable=Math.min(equipmentAffordable*cfg.longTail.regularUpgradeCountPerEquipment,Math.floor(regularMaterials/cfg.economy.materialUpgradeCost));
  return {hours,killsPerHour:e.killsPerHour,kills,grossCurrency,potionCost,netCurrency,deathDowntimeMinutes:e.deathsPerHour*e.secondsPerDeath*hours/60,equipmentAffordable,regularMaterials,upgradesAffordable,regularPowerCapReached:equipmentAffordable===cfg.longTail.regularEquipmentCatalogCount&&upgradesAffordable===cfg.longTail.regularEquipmentCatalogCount*cfg.longTail.regularUpgradeCountPerEquipment};
 }));
}
