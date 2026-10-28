import {describe,it,expect} from 'vitest';
import rules from '../../unreal/Runehaven/SourceData/attack-v2.json';
import {ClassSession} from '../../src/systems/classes/session';
import {freezeClassProfile} from '../../src/systems/classes/profile';
import {freezeGrowthProfile,growthResourceMax} from '../../src/systems/growthStudy/profile';
const stats={str:1,agi:1,vit:1,int:1,dex:1,luk:1};

const geometry={eligibility:()=>undefined,front:()=>true};
describe('class session with original growth enemy',()=>{
 it('reissues full profiles and preserves old mage cap and identity',()=>{const p=freezeClassProfile({job:'druid',stats,baseLevel:10,jobLevel:10}),e=freezeGrowthProfile({job:'magician',stats,baseLevel:15,jobLevel:10});const s=new ClassSession(p,e,rules,geometry);expect(s.profiles.enemy).toEqual(e);expect(s.core.snapshot().actors[1].resource).toBe(growthResourceMax(e));expect(s.profiles.enemy.rulesVersion).toBe('RH-UE-GROWTH-v1');expect(()=>new ClassSession({...p,quantities:{...p.quantities,health:99999}},e,rules,geometry)).toThrow();});
 it('periodic damage does not consume attack RNG',()=>{const p=freezeClassProfile({job:'necromancer',stats,baseLevel:20,jobLevel:10}),e=freezeGrowthProfile({job:'swordsman',stats,baseLevel:20,jobLevel:10});const s=new ClassSession(p,e,rules,geometry);expect(s.core.execute({type:'cast',actorId:'player',skillId:'rh:duel/v1/player/corruption',targetId:'enemy'}).ok).toBe(true);s.core.advanceTo(12000);expect(s.snapshot().rng.combatCounter).toBe(0);expect(s.core.snapshot().actors[1].health).toBeLessThan(e.quantities.health);});
 it('arena eligibility remains authoritative on launch',()=>{let blocked=false;const p=freezeClassProfile({job:'druid',stats,baseLevel:20,jobLevel:10}),e=freezeGrowthProfile({job:'swordsman',stats,baseLevel:20,jobLevel:10});const s=new ClassSession(p,e,rules,{...geometry,eligibility:()=>blocked?'line-of-sight':undefined});s.core.execute({type:'cast',actorId:'player',skillId:'rh:duel/v1/player/wrath',targetId:'enemy'});blocked=true;s.core.advanceTo(2000);expect(s.core.snapshot().actors[0].resource).toBe(1000);expect(s.core.snapshot().actors[1].health).toBe(e.quantities.health);});
});
