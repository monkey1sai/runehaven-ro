import {prepareBatch} from '../../src/systems/saveStudy/repository';
// Trusted producer fixtures only: these tests do not claim real combat/economy settlement.
const state=(revision:number,hp:number,potions:number,dead=false)=>({revision,checkpoint:{revision:0,hp:1000,mana:500},assets:{xp:5,currency:'10',potions,items:['reward/0'],tombstones:['enemy/1']},carry:{revision,hp,mana:450,guardRemainingMs:28000,itemRemainingMs:revision===1?0:30000,dead}});
export const killBatch=(saveId='rh:save-study/v1/domain')=>prepareBatch({saveId,mutationId:'kill',rootId:'kill/1',expectedRevision:0,post:state(1,700,1)});
export const consumeBatch=(saveId='rh:save-study/v1/domain')=>prepareBatch({saveId,mutationId:'potion',rootId:'potion/1',expectedRevision:1,post:state(2,900,0)});
export const deathBatch=(saveId='rh:save-study/v1/domain')=>prepareBatch({saveId,mutationId:'death',rootId:'death/1',expectedRevision:2,post:state(3,0,0,true)});
