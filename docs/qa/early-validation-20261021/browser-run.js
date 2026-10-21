async (page) => {
 const name='rh:save-study/v1/browser-'+Date.now();
 const assert=(x,m)=>{if(!x)throw new Error(m);};
 await page.goto('http://127.0.0.1:5191/tests/browser/saveStudy.html');
 const first=await page.evaluate(n=>window.study.acquire(n),name);assert(first.writer&&first.locks&&first.indexedDB,'first writer / APIs');
 const second=await page.context().newPage();await second.goto('http://127.0.0.1:5191/tests/browser/saveStudy.html');
 const denied=await second.evaluate(n=>window.study.acquire(n),name);assert(!denied.writer,'second tab must be readonly');
 await page.evaluate(()=>window.study.initialize());
 const committed=await page.evaluate(()=>window.study.commit());assert(committed.state.revision===2&&committed.state.carry.hp===900&&committed.state.assets.items.length===1&&committed.receipts.length===2,'atomic kill/potion');
 const aborted=await page.evaluate(()=>window.study.abortDeath());assert(aborted.published.state.carry.hp===900&&!aborted.published.events.includes('Death'),'abort must not publish death');
 const reopened=await page.evaluate(()=>window.study.reopen());assert(reopened.state.revision===2&&reopened.state.carry.hp===900&&reopened.state.carry.guardRemainingMs===28000,'reopen same-revision carry');
 const replay=await page.evaluate(()=>window.study.replay());assert(replay.kind==='replayed'&&replay.receipt.post.revision===2,'receipt after actual close/reopen');
 const dead=await page.evaluate(()=>window.study.death());assert(dead.restored.revision===3&&dead.restored.carry.hp===0&&dead.restored.carry.dead,'death durable');
 await page.evaluate(()=>window.study.release());
 const handed=await second.evaluate(n=>window.study.acquire(n),name);assert(handed.writer,'lease handoff');
 const stale=await page.evaluate(()=>window.study.staleWrite());assert(stale.kind==='rejected'&&stale.code==='LEASE','old capability rejected even with receipt');
 const secondRead=await second.evaluate(()=>window.study.readonly());assert(secondRead.state.revision===3&&secondRead.state.carry.dead,'second context reads committed death');
 await second.evaluate(()=>window.study.release());
 const missing=await second.evaluate(()=>window.study.missingLocks());assert(!missing.writer,'missing strong locks stays readonly');
 const result={status:'PASS_S0_PLATFORM_EXPERIMENT_ONLY',browser:await page.context().browser().version(),origin:new URL(page.url()).origin,name,first,denied,committed,aborted,reopened,replay,dead,handed,stale,secondRead,missing};
 await page.evaluate(r=>window.study.show(r),result);await page.screenshot({path:'D:/agyGame/.worktrees/early-validation-20261021/.local/early/platform.png',fullPage:true});
 return result;
}
