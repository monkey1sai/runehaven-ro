/** Independent reference for the original RH-UE-ATTACK-v2 policy, not original-game proof. */
export interface AttackRules {
 version:string;hitBaseBp:number;hitPerPointBp:number;hitMinBp:number;hitMaxBp:number;
 critMaxBp:number;critMultiplier:number;targetLukSuppression:number;
 parryBaseBp:number;parryScaleBp:number;parryDivisor:number;parryMaxBp:number;avoidMaxBp:number;
}
export interface AttackInput {
 amount:number;hit:number;flee:number;dex:number;cri:number;luk:number;reductionBp:number;
 physical:boolean;basic:boolean;controlled:boolean;casting:boolean;sword:boolean;front:boolean;
}
export function attackV2(i:AttackInput,k:AttackRules,first:number,second:number) {
 for(const v of [i.amount,i.hit,i.flee,i.dex,i.cri,i.luk,i.reductionBp])
  if(!Number.isFinite(v)||v<0||v>1e6)throw new Error('Invalid attack input');
 if(i.reductionBp>10000||![first,second].every(v=>Number.isInteger(v)&&v>=0&&v<10000))throw new Error('Invalid attack roll');
 const hit=Math.min(k.hitMaxBp,Math.max(k.hitMinBp,k.hitBaseBp+k.hitPerPointBp*(i.hit-i.flee)));
 const dodge=i.physical&&!i.controlled?10000-hit:0;
 const parry=i.physical&&i.sword&&!i.controlled&&!i.casting&&i.front
  ?Math.min(k.parryBaseBp+Math.floor(k.parryScaleBp*i.dex/(i.dex+k.parryDivisor)),k.parryMaxBp,k.avoidMaxBp-dodge):0;
 const crit=i.physical&&i.basic?Math.min(k.critMaxBp,Math.max(0,Math.round(100*(i.cri-k.targetLukSuppression*i.luk)))):0;
 const outcome=first<dodge?'dodge':first<dodge+parry?'parry':second<crit?'critical':'hit';
 const amount=outcome==='dodge'||outcome==='parry'?0:i.amount*(1-i.reductionBp/10000)*(outcome==='critical'?k.critMultiplier:1);
 return {dodge,parry,crit,outcome,amount};
}
