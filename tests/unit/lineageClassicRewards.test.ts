import { describe, expect, it, vi } from 'vitest';
import { classicLevelForXp, classicXpGain, prepareClassicReward, resolveClassicSoloReward } from '../../src/systems/progression/lineageClassicRewards';

function tape(values: number[]) {
  let index = 0;
  const bounds: number[] = [];
  return {
    draw(bound: number) { bounds.push(bound); if (index >= values.length) throw new Error('Entropy tape exhausted'); return values[index++]; },
    bounds,
    used: () => index,
  };
}
const player = { level: 2 };

describe('classic source XP and level kernel', () => {
  it.each([[0,1],[124,1],[125,2],[299,2],[300,3],[1823000470,99],[1859065562,99],[2147483647,99]])('XP %i maps to source level %i', (xp, level) => {
    expect(classicLevelForXp(xp)).toBe(level);
  });
  it('uses source level penalties without replacing the imported experience curve', () => {
    expect(classicXpGain({allocatedXp:5,level:2,mapId:0})).toBe(5);
    expect(classicXpGain({allocatedXp:5,level:65,mapId:0})).toBe(2);
    expect(classicXpGain({allocatedXp:1000,level:79,mapId:0})).toBe(62);
    expect(classicXpGain({allocatedXp:1000000000,level:99,mapId:0})).toBe(59);
  });
  it('switches RateXp52 to RateXp exactly at source level 52', () => {
    const rates={xpRate:3,xpRateBelow52:2}; // Explicit technical config, not a new product rate.
    expect(classicXpGain({allocatedXp:100,level:51,mapId:0},rates)).toBe(200);
    expect(classicXpGain({allocatedXp:100,level:52,mapId:0},rates)).toBe(300);
  });
  it.each([[1,101],[2,102],[3,103]])('retains individual source cooking tier %i', (tier, want) => {
    expect(classicXpGain({allocatedXp:100,level:2,mapId:0,cooking:{tier1:tier===1,tier2:tier===2,tier3:tier===3}})).toBe(want);
  });
  it('overwrites cooking tiers and truncates only after all source multipliers', () => {
    expect(classicXpGain({allocatedXp:100,level:2,mapId:0,cooking:{tier1:true,tier2:true,tier3:true}})).toBe(103);
    expect(classicXpGain({allocatedXp:199,level:65,mapId:303,cooking:{tier3:true}})).toBe(51);
  });
  it('dead players receive zero and Java int conversion saturates extreme positive gain', () => {
    expect(classicXpGain({allocatedXp:100,level:2,mapId:0,dead:true})).toBe(0);
    expect(classicXpGain({allocatedXp:2147483647,level:2,mapId:0},{xpRateBelow52:32767})).toBe(2147483647);
  });
  it('rejects malformed cooking containers rather than silently treating them as no bonus', () => {
    for(const cooking of [null,42,[],{tier1:1}]){
      expect(()=>Reflect.apply(classicXpGain,undefined,[{allocatedXp:5,level:2,mapId:0,cooking}])).toThrow(RangeError);
    }
  });
  it('rejects malformed mathematical-domain input instead of coercing it', () => {
    for(const n of [-1,NaN,Infinity,0.5]){
      expect(()=>classicLevelForXp(n)).toThrow(RangeError);
      expect(()=>classicXpGain({allocatedXp:n,level:2,mapId:0})).toThrow(RangeError);
    }
    for(const level of [0,100,2.5]) expect(()=>classicXpGain({allocatedXp:5,level,mapId:0})).toThrow(RangeError);
    expect(()=>classicXpGain({allocatedXp:5,level:2,mapId:0},{xpRateBelow52:NaN})).toThrow(RangeError);
  });
});

describe('classic first-AI drop preparation, not death-time reroll', () => {
  it('composes actual NPC 45008 M10 rows and source config with ordered bounded entropy', () => {
    const rng=tape([0,0,0,0,0,0,0,0]);
    const p=prepareClassicReward(45008,0,rng.draw);
    expect(p.lootCandidates).toEqual([
      {itemId:23,quantity:1},{itemId:40010,quantity:1},{itemId:40308,quantity:10},
      {itemId:40405,quantity:1},{itemId:40899,quantity:1},{itemId:90010,quantity:1}
    ]);
    expect(rng.bounds).toEqual([1000000,1000000,1000000,21,1000000,1000000,1000000,2]);
    const first=resolveClassicSoloReward(p,player),second=resolveClassicSoloReward(p,player);
    expect(first.xpGain).toBe(5);expect(second).toEqual(first);expect(rng.used()).toBe(8);
  });
  it('includes the exact chance boundary and rejects its next integer', () => {
    const at=tape([49999,999999,999999,999999,999999]);
    const after=tape([50000,999999,999999,999999,999999]);
    expect(prepareClassicReward(45008,0,at.draw,{adenaRate:0}).lootCandidates).toEqual([{itemId:23,quantity:1}]);
    expect(prepareClassicReward(45008,0,after.draw,{adenaRate:0}).lootCandidates).toEqual([]);
    expect(at.used()).toBe(5);expect(after.used()).toBe(5);
  });
  it('does not round a fractional scaled chance up to the next legal roll', () => {
    const rng=tape([1,999999,999999,999999,999999]);
    expect(prepareClassicReward(45008,0,rng.draw,{adenaRate:0,itemModifiers:{23:{chanceRate:0.00003,amountRate:1}}}).lootCandidates).toEqual([]);
  });
  it('returns before entropy when both rates are nonpositive', () => {
    const never=()=>{throw new Error('Disabled drops must not draw');};
    expect(prepareClassicReward(45008,0,never,{itemRate:0,adenaRate:0}).lootCandidates).toEqual([]);
    expect(prepareClassicReward(45008,0,never,{itemRate:-1,adenaRate:-2}).lootCandidates).toEqual([]);
  });
  it('preserves source itemRate zero blocking adena while still consuming chance draws', () => {
    const rng=tape([0,0,0,0,0,0]);
    expect(prepareClassicReward(45008,0,rng.draw,{itemRate:0,adenaRate:1}).lootCandidates).toEqual([]);
    expect(rng.bounds).toEqual([1000000,1000000,1000000,1000000,1000000,1000000]);
  });
  it('skips adena before chance RNG when its rate is zero', () => {
    const rng=tape([0,0,0,0,0,0]);
    expect(prepareClassicReward(45008,0,rng.draw,{adenaRate:0}).lootCandidates.map(x=>x.itemId)).toEqual([23,40010,40405,40899,90010]);
    expect(rng.bounds).toEqual([1000000,1000000,1000000,1000000,1000000,2]);
  });
  it('uses the actual MapsTable unknown-map zero fallback, not a universal rate one', () => {
    const rng=tape([0,0,0,0,0,0]);
    expect(prepareClassicReward(45008,2147483647,rng.draw).lootCandidates).toEqual([]);
    expect(rng.used()).toBe(6);
  });
  it('scales the count range before random sampling, allowing odd adena amounts at rate two', () => {
    const rng=tape([999999,999999,0,1,999999,999999,999999]);
    expect(prepareClassicReward(45008,0,rng.draw,{adenaRate:2}).lootCandidates).toEqual([{itemId:40308,quantity:21}]);
    expect(rng.bounds).toEqual([1000000,1000000,1000000,41,1000000,1000000,1000000]);
  });
  it('applies Java saturating cast then the source two-billion count cap', () => {
    const rng=tape([999999,999999,0,999999,999999,999999]);
    expect(prepareClassicReward(45008,0,rng.draw,{itemModifiers:{40308:{chanceRate:1,amountRate:1000000000}}}).lootCandidates).toEqual([{itemId:40308,quantity:2000000000}]);
    expect(rng.used()).toBe(6);
  });
  it('preserves a zero-count numerical candidate without pretending it is an awarded item', () => {
    const rng=tape([999999,999999,0,999999,999999,999999]);
    expect(prepareClassicReward(45008,0,rng.draw,{itemModifiers:{40308:{chanceRate:1,amountRate:0}}}).lootCandidates).toEqual([{itemId:40308,quantity:0}]);
  });
  it('rejects unknown catalog coverage and invalid overrides before any entropy is consumed', () => {
    let calls=0;const draw=()=>{calls++;return 0;};
    expect(()=>prepareClassicReward(99999,0,draw)).toThrow(RangeError);
    expect(()=>prepareClassicReward(45008,0,draw,{itemRate:Infinity})).toThrow(RangeError);
    expect(()=>prepareClassicReward(45008,0,draw,{itemModifiers:{23:{chanceRate:NaN,amountRate:1}}})).toThrow(RangeError);
    expect(calls).toBe(0);
  });
  it('rejects an out-of-range or fractional RNG result at the real bounded draw boundary', () => {
    for(const n of [-1,1000000,0.25,NaN,Infinity])expect(()=>prepareClassicReward(45008,0,()=>n)).toThrow(RangeError);
  });
  it('does not expose mutable candidates or accept a forged prepared snapshot', () => {
    const p=prepareClassicReward(45008,0,()=>0),first=resolveClassicSoloReward(p,player);
    Reflect.set(first.lootCandidates[2],'quantity',999);
    Reflect.set(p.lootCandidates[2],'quantity',999);
    expect(resolveClassicSoloReward(p,player).lootCandidates[2].quantity).toBe(10);
    expect(()=>resolveClassicSoloReward(structuredClone(p),player)).toThrow(RangeError);
  });
  it('keeps the source profile separate and does not use hidden Math.random during resolve', () => {
    const p=prepareClassicReward(45006,303,()=>0);
    const hidden=vi.spyOn(Math,'random').mockImplementation(()=>{throw new Error('Hidden entropy');});
    try{
      const result=resolveClassicSoloReward(p,{level:2});
      expect(result.xpGain).toBe(1); // NPC 45006 earns 2 XP before the map multiplier.
      expect(result.lootCandidates).toEqual([{itemId:40056,quantity:1},{itemId:40308,quantity:10}]);
    }finally{hidden.mockRestore();}
  });
  it('replays twenty dry NPC 45008 encounters through the real data and modules', () => {
    const run=()=>Array.from({length:20},()=>resolveClassicSoloReward(prepareClassicReward(45008,0,bound=>bound-1),player));
    const a=run(),b=run();
    expect(a).toEqual(b);
    expect(a.reduce((sum,r)=>sum+r.xpGain,0)).toBe(100);
    expect(a.flatMap(r=>r.lootCandidates)).toEqual(Array.from({length:20},()=>({itemId:40308,quantity:30})));
    // This is a fixed-level source study, not a save/settlement or full-game loop.
  });
});
