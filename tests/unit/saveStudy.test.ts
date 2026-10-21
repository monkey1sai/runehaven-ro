import {describe,it,expect} from 'vitest';
import {SaveRepository,prepareBatch} from '../../src/systems/saveStudy/repository';
import {MemoryStudyStore} from '../fixtures/memoryStudyStore';
import {SaveCoordinator} from '../../src/systems/saveStudy/coordinator';
import {killBatch,consumeBatch,deathBatch} from '../fixtures/saveStudy';
async function setup(){const store:any=new MemoryStudyStore();const lease=store.acquireWriter();const repo:any=new SaveRepository(store);await repo.create(lease);const c:any=new SaveCoordinator(repo,lease);await c.recover();return {store,lease,repo,c};}
describe('S0-D real SaveRepository with only atomic store fault adapter',()=>{
 it('S0-01/03 commits kill and consume once, reloads newest carry not old checkpoint',async()=>{
  const {repo,c,lease}=await setup();await c.commit(killBatch());await c.commit(consumeBatch());
  const save=await repo.readLatest();expect(save.state.revision).toBe(2);
  expect(save.state.assets).toEqual({xp:5,currency:'10',potions:0,items:['reward/0'],tombstones:['enemy/1']});
  expect(save.state.carry).toEqual({revision:2,hp:900,mana:450,guardRemainingMs:28000,itemRemainingMs:30000,dead:false});
  expect(save.state.checkpoint).toEqual({revision:0,hp:1000,mana:500});expect(save.receipts).toHaveLength(2);
  const restored:any=new SaveCoordinator(repo,lease);await restored.recover();expect(restored.snapshot().state).toEqual(save.state);
 });
 it('S0-02 commit2 response loss keeps pending; same batch replay installs900 exactly once',async()=>{
  const {store,repo,c}=await setup();await c.commit(killBatch());store.failNext('after');
  expect((await c.commit(consumeBatch())).kind).toBe('outcome-unknown');
  expect(c.snapshot()).toMatchObject({pending:true,publications:1,state:{revision:1,carry:{hp:700}}});
  expect((await repo.readLatest()).state.carry.hp).toBe(900);
  expect((await c.retry()).kind).toBe('replayed');expect(c.snapshot()).toMatchObject({pending:false,publications:2,state:{revision:2,carry:{hp:900}}});
  await c.commit(consumeBatch());expect(c.snapshot().publications).toBe(2);expect((await repo.readLatest()).state.assets.potions).toBe(0);
 });
 it('receipt precedes revision check but never rolls store3 back to2; payload conflicts and invalid lease reject',async()=>{
  const {repo,c,lease,store}=await setup();await c.commit(killBatch());await c.commit(consumeBatch());await c.commit(deathBatch());
  expect((await repo.commitDurableBatch(consumeBatch(),lease)).kind).toBe('replayed');expect((await repo.readLatest()).state.revision).toBe(3);
  const bad=structuredClone(consumeBatch());bad.post.carry.hp=901;
  expect((await repo.commitDurableBatch(prepareBatch(bad),lease)).code).toBe('MUTATION_CONFLICT');
  expect((await repo.commitDurableBatch(consumeBatch(),{})).code).toBe('LEASE');
  lease.release();expect((await repo.commitDurableBatch(consumeBatch(),lease)).code).toBe('LEASE');
  expect(store.acquireWriter()).not.toBeNull();
 });
 it('S0-04 death abort publishes no Death, retry commits HP0 and reload remains dead',async()=>{
  const {store,repo,c}=await setup();await c.commit(killBatch());await c.commit(consumeBatch());store.failNext('before');
  expect((await c.commit(deathBatch())).kind).toBe('rejected');expect(c.snapshot().events).not.toContain('Death');
  expect((await repo.readLatest()).state.revision).toBe(2);expect(c.snapshot().pending).toBe(true);
  await c.retry();expect(c.snapshot().events.filter((s:string)=>s==='Death')).toHaveLength(1);
  expect((await repo.recover()).carry).toMatchObject({revision:3,hp:0,dead:true});
 });
 it('missing carry / unknown schema is refused, never falls back to checkpoint or overwrites old bytes',async()=>{
  const {store,repo,c}=await setup();await c.commit(killBatch());
  store.corruptForTest((s:any)=>{delete s.state.carry;});const raw=store.rawForTest();
  await expect(repo.recover()).rejects.toThrow(/save/);expect(store.rawForTest()).toEqual(raw);
 });
 it('pending coordinator blocks another root; stale session response cannot publish into recovered state',async()=>{
  const {store,repo,c}=await setup();await c.commit(killBatch());const resume=store.holdNextReply();
  const pending=c.commit(consumeBatch());await store.replyHeld();expect(c.snapshot().pending).toBe(true);
  await expect(c.commit(deathBatch())).rejects.toThrow(/pending/);
  await c.recover();expect(c.snapshot().state.revision).toBe(2);resume();await pending;
  expect(c.snapshot().publications).toBe(1);expect(c.snapshot().state.carry.hp).toBe(900);
  expect((await repo.readLatest()).receipts).toHaveLength(2);
 });
 it('old reply must remain paused when another legal root has advanced the store',async()=>{
  const {store,repo,c,lease}=await setup();await c.commit(killBatch());const resume=store.holdNextReply();const pending=c.commit(consumeBatch());await store.replyHeld();
  await repo.commitDurableBatch(deathBatch(),lease);resume();await pending;
  expect(c.snapshot()).toMatchObject({pending:true,state:{revision:1}});
  await c.recover();expect(c.snapshot()).toMatchObject({pending:false,state:{revision:3,carry:{hp:0,dead:true}}});
 });
 it('root/UID conflicts and unissued batches cannot silently create a second award',async()=>{
  const {repo,c,lease}=await setup();await c.commit(killBatch());
  expect((await repo.commitDurableBatch(structuredClone(consumeBatch()),lease)).code).toBe('BATCH');
  const wrong=structuredClone(consumeBatch());wrong.rootId='kill/1';
  expect((await repo.commitDurableBatch(prepareBatch(wrong),lease)).code).toBe('ROOT_CONFLICT');
  const dup=structuredClone(consumeBatch());dup.post.assets.items.push('reward/0');expect(()=>prepareBatch(dup)).toThrow(/save/);
 });
 it.each(['committed','outcome-unknown'])('blocks a new commit during recovery, preserving subsequent %s publication/retry',async outcome=>{
  const {store,repo,c}=await setup();await c.commit(killBatch());
  if(outcome==='outcome-unknown')store.failNext('after');
  const recovery=c.recover();
  await expect(c.commit(consumeBatch())).rejects.toThrow(/Recovery/);
  await recovery;expect((await repo.readLatest()).state.revision).toBe(1);
  expect((await c.commit(consumeBatch())).kind).toBe(outcome);
  if(outcome==='outcome-unknown'){
   expect(c.snapshot()).toMatchObject({pending:true,state:{revision:1,carry:{hp:700}}});
   expect((await c.retry()).kind).toBe('replayed');
  }
  expect(c.snapshot()).toMatchObject({pending:false,publications:2,state:{revision:2,carry:{hp:900}}});
  await c.commit(deathBatch());expect(c.snapshot()).toMatchObject({state:{revision:3,carry:{dead:true}},events:['Committed','Committed','Death']});
 });
 it('failed recovery retains an unknown batch and blocks writes until a successful recovery',async()=>{
  const {store,repo,c}=await setup();await c.commit(killBatch());store.failNext('after');await c.commit(consumeBatch());
  const recover=repo.recover.bind(repo);repo.recover=async()=>{throw new Error('read failed');};
  await expect(c.recover()).rejects.toThrow('read failed');
  expect(c.snapshot()).toMatchObject({pending:true,recoveryRequired:true,state:{revision:1}});
  await expect(c.retry()).rejects.toThrow(/Recovery/);
  repo.recover=recover;await c.recover();
  expect(c.snapshot()).toMatchObject({pending:false,recoveryRequired:false,state:{revision:2,carry:{hp:900}}});
  expect((await repo.readLatest()).receipts).toHaveLength(2);
 });
});
