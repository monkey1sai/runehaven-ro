import './style.css';
import { DuelSession, type DuelOptions } from './session';
import { DUEL, AI_LABELS, AI_STYLES, type DuelKey } from '../../config/duel';
import { SIX_PRESETS, SIX_STAT_KEYS } from '../../config/sixStatPvp';
import { ARCH } from '../../config/archStudy';
import { freezeProfile } from '../../systems/archStudy/profile';
import { sixTraits, basicChances } from '../../systems/archStudy/sixStatPolicy';
import { resourceMax } from '../../systems/duel/kit';
import { compareBout, type ComparisonRow } from '../../systems/duel/comparison';
import { SpatialStudy, type Point } from '../../systems/archStudy/space';
import { RoSoundEngine } from '../../audio/roSoundEngine';
import type { CombatEvent } from '../../systems/pvp';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const session=new DuelSession(),sound=new RoSoundEngine(),canvas=el<HTMLCanvasElement>('arena'),ctx=canvas.getContext('2d')!;
const jobName=(job:string)=>job==='swordsman'?'劍士':'法師';
const names:Record<string,string>={player:'你',enemy:'對手'};
const skillNames:Record<string,string>={break:'破擊',frost:'寒冰',fire:'火焰',interrupt:'打斷',guard:'防禦',control:'硬控',recover:'恢復',shift:'位移',release:'解控',burst:'爆發',basic:'普攻'};
const skillName=(id?:string)=>skillNames[id?.split('/').at(-1)??'']??'技能';
const reasons:Record<string,string>={range:'超出距離，靠近一些。','line-of-sight':'石柱阻擋視線，換個角度。',resource:'資源不足，找窗口集氣或冥想。',cooldown:'技能冷卻中。',gcd:'公共冷卻中。','school-locked':'學派被鎖，換另一學派。',casting:'正在施法，按 X 取消。',controlled:'受到硬控，可用 Q 解控。',moving:'停下移動再讀條。','resource-full':'資源已滿。','shift-blocked':'位移路徑受阻。','no-cast':'目前沒有讀條。','not-running':'請先開始或繼續對練。',ended:'本局已結束。'};
let muted=false,cursor=0,lastHud=0,comparing=false,held:string[]=[],entries:CombatEvent[]=[],rows:ComparisonRow[]=[];
let previousFrame=0;const frameIntervals:number[]=[],workTimes:number[]=[],effects:{at:number;target:string;text:string;color:string}[]=[];
const dirs:Record<string,Point>={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function feedback(text:string,rejected=false){el('feedback').textContent=text;el('feedback').dataset.rejected=String(rejected);}
function act(result:{ok:boolean;reason?:string},text:string){feedback(result.ok?text:reasons[result.reason??'']??`無法執行：${result.reason}`,!result.ok);if(result.ok&&!muted)sound.playUiClick();update(performance.now(),true);}
function draft():DuelOptions{return {job:el<HTMLSelectElement>('job').value as DuelOptions['job'],enemyJob:el<HTMLSelectElement>('enemy-job').value as DuelOptions['enemyJob'],preset:el<HTMLSelectElement>('preset').value as DuelOptions['preset'],style:el<HTMLSelectElement>('style').value as DuelOptions['style']};}
function preview(){const o=draft(),p=freezeProfile({job:o.job,stats:SIX_PRESETS[o.preset]});el('draft').textContent=`預覽：${jobName(o.job)} ${o.preset.toUpperCase()} · HP ${p.quantities.health} · ${o.job==='swordsman'?'戰意':'法力'} ${resourceMax(p)} · 對手 ${jobName(o.enemyJob)}／${AI_LABELS[o.style]}`;}
function rebuild(){
 const container=el('skills');container.replaceChildren();for(const s of session.skills.filter(s=>s.key!=='basic')){
  const button=document.createElement('button');button.id='skill-'+s.key;button.innerHTML=`<kbd>${s.hotkey.toUpperCase()}</kbd><strong>${s.name}</strong><small></small>`;
  button.title=`消耗 ${s.cost} · 讀條 ${s.castMs}ms · 冷卻 ${s.cooldownMs/1000}s`;button.addEventListener('click',()=>act(session.cast(s.key),`使用${s.name}。`));container.append(button);
 }
}
function newRound(){const result=session.restart(draft());if(!result.ok)return act(result,'');cursor=0;entries=[];effects.length=0;held=[];previousFrame=0;frameIntervals.length=0;workTimes.length=0;el('performance').textContent='等待本局效能樣本';rebuild();act(result,'新局已套用；按「開始對練」進場。');}
function pause(){held=[];session.pause();update(performance.now(),true);}
el('start').addEventListener('click',()=>{if(session.snapshot(false).phase==='running'){pause();feedback('已暫停；繼續時保留生命、資源與冷卻。');}else{session.start();canvas.focus({preventScroll:true});feedback('對練開始。觀察讀條、交換防禦，記得留資源。');}if(!muted)sound.playUiClick();update(performance.now(),true);});
el('abandon').addEventListener('click',()=>{held=[];session.abandon();feedback('已結束本局；可更換設定再套用新局。');update(performance.now(),true);});
el('apply').addEventListener('click',newRound);
for(const id of ['job','enemy-job','preset','style'])el(id).addEventListener('change',preview);
el('audio').addEventListener('click',()=>{muted=!muted;el('audio').textContent=`音效：${muted?'關':'開'}`;el('audio').setAttribute('aria-pressed',String(!muted));if(!muted)sound.playUiClick();});
el('cancel').addEventListener('click',()=>act(session.command({type:'cancel'}),'已取消讀條。'));
function toggleAuto(){act(session.command({type:'auto',enabled:!session.snapshot(false).world.auto.player.enabled}),'切換近戰普攻。');}
el('auto').addEventListener('click',toggleAuto);
function movement(){session.command({type:'move',direction:held.length?dirs[held.at(-1)!]:[0,0]});}
function hold(key:string){if(session.snapshot(false).phase!=='running'||held.includes(key))return;held.push(key);movement();}
function release(key:string){held=held.filter(k=>k!==key);movement();}
document.addEventListener('keydown',e=>{
 if(e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||e.ctrlKey||e.metaKey||e.altKey)return;
 if(dirs[e.code]){e.preventDefault();hold(e.code);return;}if(e.repeat)return;
 const s=session.skills.find(s=>s.key!=='basic'&&s.hotkey===e.key.toLowerCase());if(s){e.preventDefault();act(session.cast(s.key),`使用${s.name}。`);}
 if(e.code==='KeyX'){e.preventDefault();act(session.command({type:'cancel'}),'已取消讀條。');}if(e.code==='KeyT'){e.preventDefault();toggleAuto();}
});
document.addEventListener('keyup',e=>{if(dirs[e.code])release(e.code);});
const pointerKeys:Record<string,string>={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
document.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(b=>{const key=pointerKeys[b.dataset.dir!];b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);hold(key);});for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>release(key));});
window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
function describe(e:CombatEvent){const who=names[e.actorId]??e.actorId,skill=skillName(e.skillId);
 const labels:Record<string,string>={'cast-started':`開始${skill}`,'cast-launched':`${skill}生效`,damage:`命中${names[e.targetId??'']} ${e.detail} 傷害`,critical:'普攻暴擊','attack-missed':'普攻未命中',interrupted:`打斷對手，鎖定 ${e.detail} 4 秒`,'interrupt-missed':'打斷落空，仍消耗資源與冷卻','resource-restored':`恢復 ${e.detail} 資源`,'control-applied':`硬控 ${e.detail?.split(':')[1]}ms`,'control-immune':'硬控遞減至免疫','cast-cancelled':`取消${skill}（${({manual:'主動',movement:'移動',interrupt:'打斷',control:'受控',death:'倒下'} as Record<string,string>)[e.detail??'']??e.detail}）`,'cast-failed':`${skill}失敗：${reasons[e.detail??'']??e.detail}`,'modifier-applied':`${skill}：${e.detail}`,'aura-removed':`${skill}結束`,death:'倒下'};
 return `${who} ${labels[e.type]??e.type}`;
}
function consume(){const events=session.eventsSince(cursor);cursor=session.eventCount;for(const e of events){entries.push(e);
 if(e.type==='damage'){effects.push({at:e.at,target:e.targetId!,text:'−'+e.detail,color:'#ffdc9a'});if(!muted)sound.playHitNormal();}
 if(e.type==='critical'&&!muted)sound.playCriticalHit();
 if(['interrupted','control-applied','resource-restored'].includes(e.type)){effects.push({at:e.at,target:e.targetId!,text:e.type==='resource-restored'?'+'+e.detail:e.type==='interrupted'?'打斷':'硬控',color:'#b6eac7'});if(!muted)sound.playSkillCast();}
 if(e.type==='cast-started'&&/\/(fire|frost|recover)$/.test(e.skillId??'')&&!muted)sound.playCastStart();
 }entries=entries.slice(-8);}
function fill(id:string,ratio:number){el(id).style.width=`${Math.max(0,Math.min(1,ratio))*100}%`;}
function hud(s:ReturnType<DuelSession['snapshot']>,geometry:string){const {world:w,phase}=s,now=w.core.now,[player]=w.core.actors,p=w.profiles.player,t=sixTraits(p.derived),chance=basicChances(p.derived,w.profiles.enemy.derived),locked=phase==='running'||phase==='paused';
 for(const id of ['job','enemy-job','preset','style','apply','compare'])el<HTMLButtonElement>(id).disabled=locked||comparing;
 el<HTMLButtonElement>('start').disabled=phase==='ended'||comparing;el('start').textContent=phase==='running'?'暫停對練':phase==='paused'?'繼續對練':'開始對練';
 el<HTMLButtonElement>('abandon').disabled=phase==='ended'||phase==='ready'||comparing;
 el('round-state').textContent=phase==='running'?AI_LABELS[s.options.style]:phase==='paused'?'已暫停':phase==='ready'?'準備就緒':s.result==='victory'?'本局勝利':s.result==='defeat'?'本局落敗':s.result==='timeout'?'時間到':'本局已結束';
 el('clock').textContent=`${(now/1000).toFixed(1)} / 120 秒`;el('geometry').textContent=geometry;
 el('overlay').style.display=phase==='running'?'none':'flex';el('overlay-title').textContent=el('round-state').textContent;el('overlay-copy').textContent=phase==='paused'?'按繼續對練，保留本局狀態。':phase==='ended'?'查看紀錄，調整配點再挑戰。':'觀察讀條，選擇反制窗口。';
 for(const id of ['player','enemy'] as const){const a=w.core.actors.find(a=>a.id===id)!,p=w.profiles[id];el(id+'-name').textContent=`${names[id]} · ${jobName(p.job)}`;el(id+'-hp').textContent=`HP ${a.health} / ${p.quantities.health}`;fill(id+'-hp-fill',a.health/p.quantities.health);el(id+'-resource').textContent=`${p.job==='swordsman'?'戰意':'法力'} ${a.resource} / ${resourceMax(p)}`;fill(id+'-resource-fill',a.resource/resourceMax(p));
  const status=[...a.auras.map(x=>`${x.kind==='control'?'硬控':x.kind==='attack'?'爆發':'減傷'} ${((x.expiresAt-now)/1000).toFixed(1)}s`),...Object.entries(a.schoolLocks).filter(([,v])=>v>now).map(([k,v])=>`${k}鎖 ${((v-now)/1000).toFixed(1)}s`)];
  el(id+'-status').textContent=status.join(' · ')||(a.gcdUntil>now?`GCD ${((a.gcdUntil-now)/1000).toFixed(1)}s`:'可行動');el(id+'-cast').textContent=a.cast?`${skillName(a.cast.skillId)} · 剩 ${((a.cast.endsAt-now)/1000).toFixed(1)} 秒`:'沒有讀條';fill(id+'-cast-fill',a.cast?(now-a.cast.startedAt)/(a.cast.endsAt-a.cast.startedAt):0);
 }
 for(const skill of session.skills.filter(s=>s.key!=='basic')){const b=el<HTMLButtonElement>('skill-'+skill.key),cd=Math.max(0,(player.cooldowns[skill.id]??0)-now);b.disabled=phase!=='running';b.classList.toggle('cooling',cd>0);b.querySelector('small')!.textContent=cd>0?`冷卻 ${(cd/1000).toFixed(1)}s`:`${skill.cost} 資源 · ${skill.castMs?(skill.castMs/1000).toFixed(2)+'s':'瞬發'}`;}
 el('auto').innerHTML=`<kbd>T</kbd> 普攻：${w.auto.player.enabled?'開':'關'}`;el('auto').setAttribute('aria-pressed',String(w.auto.player.enabled));for(const id of ['auto','cancel'])el<HTMLButtonElement>(id).disabled=phase!=='running';
 el('live-build').textContent=`本局 ${jobName(p.job)}／${s.options.preset.toUpperCase()} · 135/139 點。物理 ${p.quantities.physical}／魔法 ${p.quantities.magical} · 普攻 ${t.attackMs}ms · 命中 ${(chance.hitBp/100).toFixed(1)}%／暴擊 ${(chance.critBp/100).toFixed(1)}% · 物防 ${(t.physicalReductionBp/100).toFixed(2)}%／魔防 ${(t.magicalReductionBp/100).toFixed(2)}%。`;
 const trace=w.traces.enemy,pending=w.ai.enemy?.pending;el('ai-status').textContent=`${AI_LABELS[s.options.style]}：${pending?pending.reason+'（反應中）':trace?trace.reason+(trace.result.ok?'':'；受規則拒絕'):'觀察對手'}。反應延遲 ${DUEL.reaction[s.options.style]}ms；失去視線後僅短暫追蹤。`;
 el('dr-status').textContent=w.core.actors.map(a=>`${names[a.id]} 硬控DR ${a.dr.find(d=>d.group==='stun')?.level??0}/3`).join(' · ');
 const list=el('events');list.replaceChildren();for(const e of entries){const li=document.createElement('li'),time=document.createElement('time');time.textContent=(e.at/1000).toFixed(1)+'s';li.append(time,document.createTextNode(describe(e)));list.append(li);}
}
function draw(s:ReturnType<DuelSession['snapshot']>,visible:boolean){const w=s.world,now=w.core.now,pos=w.positions.player;const view=36000,scale=960/view,vh=480/scale,left=Math.max(0,Math.min(80000-view,pos[0]-view*.42)),top=Math.max(0,Math.min(60000-vh,pos[1]-vh*.4)),xy=(p:number[])=>[(p[0]-left)*scale,(p[1]-top)*scale];
 ctx.fillStyle='#1b3039';ctx.fillRect(0,0,960,480);ctx.strokeStyle='#2b4651';ctx.lineWidth=1;for(let x=Math.ceil(left/2000)*2000;x<left+view;x+=2000){ctx.beginPath();ctx.moveTo((x-left)*scale,0);ctx.lineTo((x-left)*scale,480);ctx.stroke();}for(let y=Math.ceil(top/2000)*2000;y<top+vh;y+=2000){ctx.beginPath();ctx.moveTo(0,(y-top)*scale);ctx.lineTo(960,(y-top)*scale);ctx.stroke();}
 const [cx,cy]=xy([ARCH.cover[0],ARCH.cover[1]]),cw=4000*scale,ch=8000*scale;ctx.fillStyle='#0d1d26';ctx.fillRect(cx+8,cy+10,cw,ch);ctx.fillStyle='#566a70';ctx.fillRect(cx,cy,cw,ch);ctx.strokeStyle='#9aafb0';ctx.strokeRect(cx,cy,cw,ch);ctx.textAlign='center';ctx.font='12px sans-serif';ctx.fillStyle='#d5e2df';ctx.fillText('石柱 · 阻擋視線',cx+cw/2,cy+ch/2);
 const [px,py]=xy(pos),[ex,ey]=xy(w.positions.enemy);ctx.setLineDash([5,7]);ctx.strokeStyle=visible?'#91d6df77':'#dfb87b88';ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(ex,ey);ctx.stroke();ctx.setLineDash([]);ctx.strokeStyle='#81c4ce44';ctx.beginPath();ctx.arc(px,py,3000*scale,0,2*Math.PI);ctx.stroke();
 const colors:Record<string,string>={player:'#85dfd1',enemy:'#efa892'};
 for(const a of w.core.actors){const [x,y]=xy(w.positions[a.id]),r=ARCH.radius*scale;ctx.globalAlpha=a.health>0?1:.3;
  for(const aura of a.auras){ctx.strokeStyle=aura.kind==='defense'?'#e8d29c':aura.kind==='attack'?'#ff824f':'#ba9bff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r+7+(aura.kind==='attack'?5:0),0,Math.PI*2);ctx.stroke();}
  ctx.fillStyle=effects.some(e=>e.target===a.id&&now-e.at<150)?'#fff6ce':colors[a.id];ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.fillStyle=colors[a.id];ctx.font='13px sans-serif';ctx.fillText(names[a.id],x,y-24);
  ctx.fillStyle='#0e1d27';ctx.fillRect(x-24,y-17,48,4);ctx.fillStyle=colors[a.id];ctx.fillRect(x-24,y-17,48*a.health/w.profiles[a.id as 'player'|'enemy'].quantities.health,4);
  if(a.cast){ctx.strokeStyle='#f5d48f';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r+4,-Math.PI/2,-Math.PI/2+2*Math.PI*(now-a.cast.startedAt)/(a.cast.endsAt-a.cast.startedAt));ctx.stroke();ctx.fillStyle='#f5d48f';ctx.font='11px sans-serif';ctx.fillText(skillName(a.cast.skillId),x,y+29);}ctx.globalAlpha=1;
 }
 for(let i=effects.length-1;i>=0;i--){const e=effects[i],age=now-e.at;if(age>900){effects.splice(i,1);continue;}const [x,y]=xy(w.positions[e.target]);ctx.fillStyle=e.color;ctx.font='bold 18px sans-serif';ctx.globalAlpha=1-age/1000;ctx.fillText(e.text,x,y-40-(reducedMotion?0:age/30));ctx.globalAlpha=1;}
 // Overview keeps the entire arena and both actors discoverable at any distance.
 const mx=805,my=50,mw=135,mh=101;ctx.fillStyle='#0e202be8';ctx.fillRect(mx-8,my-8,mw+16,mh+25);ctx.strokeStyle='#728e9d';ctx.lineWidth=1;ctx.strokeRect(mx,my,mw,mh);ctx.fillStyle='#81939a';ctx.fillRect(mx+25000/80000*mw,my+15000/60000*mh,4000/80000*mw,8000/60000*mh);
 for(const id of ['player','enemy']){const p=w.positions[id];ctx.fillStyle=colors[id];ctx.beginPath();ctx.arc(mx+p[0]/80000*mw,my+p[1]/60000*mh,3,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#b2c7d0';ctx.font='10px sans-serif';ctx.fillText('80 × 60 m',mx+mw/2,my+mh+14);
}
function update(timestamp:number,force=false){consume();const s=session.snapshot(false),p=s.world.positions;const space=new SpatialStudy(Object.entries(p).map(([id,position])=>({id,position:position as Point}))),visible=!space.eligibility('player','enemy',Infinity);draw(s,visible);if(force||timestamp-lastHud>=100){hud(s,`距離 ${(Math.hypot(p.player[0]-p.enemy[0],p.player[1]-p.enemy[1])/1000).toFixed(1)} m · ${visible?'視線暢通':'石柱遮擋'}`);lastHud=timestamp;}}
function frame(timestamp:number){const start=performance.now();session.frame(timestamp);update(timestamp);if(session.snapshot(false).phase==='running'){
 if(previousFrame)frameIntervals.push(timestamp-previousFrame);workTimes.push(performance.now()-start);if(frameIntervals.length>180)frameIntervals.shift();if(workTimes.length>180)workTimes.shift();previousFrame=timestamp;
 if(frameIntervals.length>=30){const sort=[...frameIntervals].sort((a,b)=>a-b),avg=frameIntervals.reduce((a,b)=>a+b,0)/frameIntervals.length;el('performance').textContent=`${(1000/avg).toFixed(1)} FPS · p50 ${sort[Math.floor(sort.length*.5)].toFixed(1)}ms · p95 ${sort[Math.floor(sort.length*.95)].toFixed(1)}ms · 本頁 ${(workTimes.reduce((a,b)=>a+b,0)/workTimes.length).toFixed(1)}ms · ${sort.length} 樣本 · ${document.visibilityState}/${document.hasFocus()?'focused':'unfocused'}`;}
 }else previousFrame=0;requestAnimationFrame(frame);}
el('compare').addEventListener('click',async()=>{
 const s=session.snapshot(false);if(comparing||!['ready','ended'].includes(s.phase))return;comparing=true;rows=[];el('comparison').replaceChildren();update(performance.now(),true);
 try{for(const preset of SIX_STAT_KEYS)for(const style of AI_STYLES){el('comparison-note').textContent=`計算 ${rows.length+1}/18：${jobName(s.options.job)}／${preset.toUpperCase()} 對 ${jobName(s.options.enemyJob)}／${AI_LABELS[style]}。`;await new Promise(resolve=>setTimeout(resolve,0));const row=compareBout(s.options.job,s.options.enemyJob,preset,style);rows.push(row);
  const tr=document.createElement('tr');for(const v of [preset.toUpperCase(),AI_LABELS[style],`${row.spent}/${row.budget}`,row.damage,row.taken,row.health,row.resource,row.crits,row.emptyInterrupts,row.result==='victory'?'勝利':row.result==='defeat'?'落敗':'30秒未決']){const td=document.createElement('td');td.textContent=String(v);tr.append(td);}const td=document.createElement('td'),b=document.createElement('button');b.textContent='檢視';b.addEventListener('click',()=>{el('bout-events').textContent=`${jobName(row.job)} ${row.preset.toUpperCase()} vs ${jobName(row.enemyJob)} ${AI_LABELS[row.style]} · 種子 1 · ${(row.duration/1000).toFixed(1)}s\n`+row.snapshot.core.events.map(e=>`${(e.at/1000).toFixed(3)}s ${describe(e)}`).join('\n');el<HTMLDetailsElement>('bout-details').open=true;});td.append(b);tr.append(td);el('comparison').append(tr);
 }el('comparison-note').textContent=`已完成 18 局：${jobName(s.options.job)} 對 ${jobName(s.options.enemyJob)}。每局最多30秒、135/139點、種子1、玩家固定進攻策略；可檢視每局完整事件。這是規則基準，不是人類勝率。`;
 }catch(error){el('comparison-note').textContent=`比較未完成：${error instanceof Error?error.message:'未知錯誤'}`;}finally{comparing=false;update(performance.now(),true);}
});
preview();rebuild();update(performance.now(),true);requestAnimationFrame(frame);
