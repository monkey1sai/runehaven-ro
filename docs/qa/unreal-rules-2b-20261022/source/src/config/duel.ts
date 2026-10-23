/** Original Runehaven training policy. All times ms, positions mm. */
export const DUEL = Object.freeze({ mode:'rh:mode/duel/v1',prefix:'rh:duel/v1/',limit:120000,comparisonMs:30000,
 stepMs:20,aiMs:100,vision:30000,memoryMs:1000,shift:4000,shiftRange:12000,resourceGain:400,
 reaction:{aggressive:300,defensive:500,deceptive:400},spawn:{player:[24000,14000],enemy:[26000,14000]} });
export const AI_STYLES=['aggressive','defensive','deceptive'] as const;
export type AIStyle=typeof AI_STYLES[number];
export const AI_LABELS:Record<AIStyle,string>={aggressive:'進攻型',defensive:'保守型',deceptive:'誘騙型'};
export type DuelKey='break'|'frost'|'fire'|'interrupt'|'guard'|'control'|'recover'|'shift'|'release'|'burst'|'basic';
type KitRow={key:DuelKey;label:string;hotkey:string;cost:number;cast:number;cd:number;school:string;range:number;gcd?:number};
export const DUEL_KITS:Record<'swordsman'|'magician',readonly KitRow[]>={
 swordsman:[
  {key:'break',label:'破擊',hotkey:'1',cost:200,cast:0,cd:6000,school:'physical',range:3000,gcd:1500},
  {key:'interrupt',label:'打斷',hotkey:'2',cost:100,cast:0,cd:10000,school:'physical',range:3000},
  {key:'guard',label:'格擋',hotkey:'3',cost:0,cast:0,cd:24000,school:'physical',range:0},
  {key:'control',label:'震懾',hotkey:'4',cost:150,cast:0,cd:14000,school:'physical',range:3000,gcd:1500},
  {key:'recover',label:'集氣',hotkey:'5',cost:0,cast:1200,cd:6000,school:'physical',range:0},
  {key:'shift',label:'突進',hotkey:'6',cost:100,cast:0,cd:12000,school:'physical',range:12000},
  {key:'release',label:'解控',hotkey:'q',cost:0,cast:0,cd:30000,school:'physical',range:0},
  {key:'burst',label:'奮戰',hotkey:'e',cost:100,cast:0,cd:25000,school:'physical',range:0},
 ],
 magician:[
  {key:'frost',label:'寒冰',hotkey:'1',cost:150,cast:2000,cd:0,school:'frost',range:30000,gcd:1500},
  {key:'fire',label:'火焰',hotkey:'2',cost:200,cast:1500,cd:0,school:'fire',range:30000,gcd:1500},
  {key:'guard',label:'護盾',hotkey:'3',cost:150,cast:0,cd:24000,school:'arcane',range:0},
  {key:'control',label:'霜鎖硬控',hotkey:'4',cost:150,cast:1000,cd:14000,school:'frost',range:30000,gcd:1500},
  {key:'interrupt',label:'反制',hotkey:'5',cost:100,cast:0,cd:12000,school:'arcane',range:30000},
  {key:'recover',label:'冥想',hotkey:'6',cost:0,cast:1800,cd:8000,school:'arcane',range:0},
  {key:'release',label:'解控',hotkey:'q',cost:0,cast:0,cd:30000,school:'physical',range:0},
  {key:'shift',label:'閃移',hotkey:'e',cost:150,cast:0,cd:12000,school:'arcane',range:0},
  {key:'burst',label:'魔力湧動',hotkey:'r',cost:100,cast:0,cd:25000,school:'arcane',range:0},
 ],
};
