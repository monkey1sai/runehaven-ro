// Original-design v0.3.1 A0 subset. Not an enabled product profile or AC spellbook.
export const ARCH = Object.freeze({profile:'RH-ARCH-STUDY-candidate',mode:'rh:mode/arch-study/v1',
 baseLevel:20,jobLevel:10,initialPoints:48,seed:1,stepMs:20,btMs:100,
 width:80000,height:60000,radius:350,speed:5000,cover:[25000,15000,29000,23000] as const,
 rage:1000,melee:3000,ranged:30000,adviceDeadlineMs:5000});
export const STUDY_SKILLS = {
 break:{school:'physical',castMs:0,gcdMs:1500,cooldownMs:6000,cost:200,coefficient:1},
 interrupt:{school:'physical',castMs:0,gcdMs:0,cooldownMs:10000,cost:100,lockMs:4000},
 swordGuard:{school:'physical',castMs:0,gcdMs:0,cooldownMs:30000,cost:0,durationMs:3000,multiplier:0.5},
 frost:{school:'frost',castMs:2000,gcdMs:1500,cooldownMs:0,cost:200,coefficient:1},
 fire:{school:'fire',castMs:1500,gcdMs:1500,cooldownMs:0,cost:250,coefficient:0.8},
 mageGuard:{school:'arcane',castMs:0,gcdMs:0,cooldownMs:30000,cost:300,durationMs:3000,multiplier:0.5},
} as const;
