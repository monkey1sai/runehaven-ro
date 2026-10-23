import './style.css';
import { GreyboxSession, type GreyboxJob } from './session';
import { ARCH } from '../../config/archStudy';
import { SpatialStudy, type Point } from '../../systems/archStudy/space';
import type { ActorSnapshot, CombatEvent } from '../../systems/pvp';
import { RoSoundEngine } from '../../audio/roSoundEngine';
import { SIX_PRESETS, SIX_STAT_KEYS } from '../../config/sixStatPvp';
import { freezeProfile } from '../../systems/archStudy/profile';
import { basicChances, sixTraits, sixCastMs, sixSkillId } from '../../systems/archStudy/sixStatPolicy';
import type { RoBaseStats } from '../../data/stats/types';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = el<HTMLCanvasElement>('arena');
const ctx = canvas.getContext('2d')!;
const session = new GreyboxSession('swordsman', true);
const sound = new RoSoundEngine();
const jobSelect = el<HTMLSelectElement>('job');
const skillButtons = [1, 2, 3].map(n => el<HTMLButtonElement>(`skill-${n}`));
const names: Record<string, string> = { player: '你', enemy: '對手', companion: '夥伴' };
const skillNames: Record<string, string> = { break: '破擊', interrupt: '打斷', guard: '防禦', frost: '寒冰', fire: '火焰', basic:'普攻' };
const reasons: Record<string, string> = {
  range: '超出技能距離，靠近一點。', 'line-of-sight': '柱子遮擋視線，換個角度。',
  resource: '資源不足，本局不自動補充，可重開再練。', cooldown: '技能仍在冷卻。', gcd: '公共冷卻尚未結束。',
  'school-locked': '這個學派被鎖定，試試另一個學派。', casting: '正在施法，按 X 可取消。',
  moving: '正在移動，停下再施法。', movement: '移動取消了施法。', 'no-cast': '目前沒有可取消的施法。',
  dead: '本局已結束，重開再練。', 'not-running': '請先開始或繼續練習。', 'target-dead': '對手已倒下。',
  ready: '請先開始練習。', paused: '目前暫停中，請先繼續練習。', ended: '本局已結束，重開再練。',
};
const skillName = (id?: string) => skillNames[id?.split('/').at(-1) ?? ''] ?? '技能';
let audioEnabled = true;
let eventCount = 0;
let lastHud = -Infinity;
let keys: string[] = [];
const directions: Record<string, Point> = { KeyW: [0,-1], ArrowUp: [0,-1], KeyA: [-1,0], ArrowLeft: [-1,0], KeyS: [0,1], ArrowDown: [0,1], KeyD: [1,0], ArrowRight: [1,0] };
const pointerDirections: Record<string, string> = { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight' };
const effects: { at: number; target: string; text: string; color: string }[] = [];
let logEntries: {at: number; text: string}[] = [];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let applied=session.snapshot().world.profiles[0].profile;
let draftValid=false;
const statInputs=SIX_STAT_KEYS.map(k=>el<HTMLInputElement>('stat-'+k));
function draftStats():RoBaseStats{return Object.fromEntries(SIX_STAT_KEYS.map((k,i)=>[k,statInputs[i].valueAsNumber])) as unknown as RoBaseStats;}
function setDraft(stats:RoBaseStats){SIX_STAT_KEYS.forEach((k,i)=>{statInputs[i].value=String(stats[k]);});}
function previewBuild(){
  try{
    const p=freezeProfile({job:jobSelect.value,stats:draftStats()}),t=sixTraits(p.derived);
    el('build-preview').textContent=`點數 ${p.ledger.spent} / ${p.ledger.budget} · 剩 ${p.ledger.remaining}。總素質 ${SIX_STAT_KEYS.map(k=>k.toUpperCase()+p.derived.totalStats[k]).join(' / ')}。HP ${p.quantities.health} · ${p.job==='magician'?'法力 '+p.quantities.mana:'戰意 1000'} · 物理 ${p.quantities.physical}／魔法 ${p.quantities.magical} · 普攻 ${t.attackMs}ms · 寒冰 ${sixCastMs(2000,t.castHasteBp)}ms`;
    draftValid=true;
  }catch{el('build-preview').textContent='配點無效：每項需為 1–99 整數，總成本不能超過本級點數。';draftValid=false;}
  const phase=session.snapshot().phase;
  el<HTMLButtonElement>('apply-build').disabled=!draftValid||(phase!=='ready'&&phase!=='ended');
}

function feedback(message: string, rejected = false) {
  el('feedback').textContent = message;
  el('feedback').dataset.rejected = String(rejected);
}
function uiSound() { if (audioEnabled) sound.playUiClick(); }
function act(result: {ok: boolean; reason?: string}, success: string) {
  feedback(result.ok ? success : reasons[result.reason ?? ''] ?? `指令未執行：${result.reason ?? '目前不可用'}`, !result.ok);
  if (result.ok) uiSound();
  update(performance.now(), true);
}
function moveFromKeys() {
  session.move(keys.length ? directions[keys.at(-1)!] : [0,0]);
}
function clearInput() { keys = []; session.move([0,0]); }
function hold(key: string) {
  if (session.snapshot().phase !== 'running' || keys.includes(key)) return;
  keys.push(key); moveFromKeys();
}
function release(key: string) { keys = keys.filter(k => k !== key); moveFromKeys(); }
function reset() {
  clearInput(); session.restart(applied.job,applied.stats);
  jobSelect.value=applied.job;setDraft(applied.stats);previewBuild();
  eventCount = 0; effects.length = 0; logEntries = [];
  resetPerformance();
  feedback('新局準備就緒。可預覽配點後套用，開始後配點鎖定；T 開啟近戰普攻。');
  update(performance.now(), true);
}
function pause() {
  clearInput(); session.pause();
  update(performance.now(), true);
}
el('start').addEventListener('click', () => {
  uiSound();
  if (session.snapshot().phase === 'running') { pause(); feedback('已暫停。按「繼續練習」回到戰鬥。'); }
  else { session.start(); feedback('練習開始。觀察紅色對手的讀條，選擇打斷、防禦或繞柱。'); canvas.focus({preventScroll:true}); }
  update(performance.now(), true);
});
el('restart').addEventListener('click', () => { uiSound(); reset(); });
jobSelect.addEventListener('change', previewBuild);
statInputs.forEach(input=>input.addEventListener('input',()=>{el<HTMLSelectElement>('preset').value='';previewBuild();}));
el('preset').addEventListener('change',()=>{
  const key=el<HTMLSelectElement>('preset').value as keyof typeof SIX_PRESETS;
  if(SIX_PRESETS[key])setDraft(SIX_PRESETS[key]);previewBuild();
});
el('apply-build').addEventListener('click',()=>{
  const result=session.applyBuild(jobSelect.value as GreyboxJob,draftStats());
  if(result.ok){applied=session.snapshot().world.profiles[0].profile;keys=[];eventCount=0;effects.length=0;logEntries=[];resetPerformance();}
  act(result,result.ok?'已套用配點並建立新局。':'配點無法套用。');
});
el('audio').addEventListener('click', () => {
  audioEnabled = !audioEnabled;
  el('audio').textContent = `音效：${audioEnabled ? '開' : '關'}`;
  el('audio').setAttribute('aria-pressed', String(audioEnabled)); uiSound();
});
function cast(index: number) { const skill = session.skills[index]; act(session.cast(skill.id), `已使用${skillName(skill.id)}。`); }
skillButtons.forEach((button, index) => button.addEventListener('click', () => cast(index)));
el('cancel').addEventListener('click', () => act(session.cancel(), '已取消施法；消耗在成功施放時才結算。'));
el('companion').addEventListener('click', () => act(session.orderCompanion(), '夥伴收到指令：優先打斷對手。'));
el('auto').addEventListener('click',()=>act(session.toggleAuto(),'已切換普攻。近戰 3m，施法時暫停攻擊。'));
document.addEventListener('keydown', event => {
  if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement || event.ctrlKey || event.altKey || event.metaKey) return;
  if (directions[event.code]) { event.preventDefault(); hold(event.code); return; }
  if (event.repeat) return;
  const index = ['Digit1','Digit2','Digit3'].indexOf(event.code);
  if (index >= 0) { event.preventDefault(); cast(index); }
  if (event.code === 'KeyX') { event.preventDefault(); act(session.cancel(), '已取消施法。'); }
  if (event.code === 'KeyC') { event.preventDefault(); act(session.orderCompanion(), '夥伴收到指令：優先打斷對手。'); }
  if (event.code === 'KeyT') { event.preventDefault(); act(session.toggleAuto(),'已切換普攻。'); }
});
document.addEventListener('keyup', event => { if (directions[event.code]) release(event.code); });
document.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(button => {
  const key = pointerDirections[button.dataset.dir!];
  button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); hold(key); });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, () => release(key));
});
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function describe(event: CombatEvent): string | null {
  const actor = names[event.actorId] ?? event.actorId, target = names[event.targetId ?? ''] ?? '', skill = skillName(event.skillId);
  switch (event.type) {
    case 'cast-started': return `${actor}開始${skill}`;
    case 'damage': return `${actor} → ${target}：${event.detail} 傷害`;
    case 'attack-missed':return `${actor}普攻未命中${target}`;
    case 'critical':return `${actor}普攻暴擊！`;
    case 'interrupted': return `${actor}打斷${target}，${event.detail === 'frost' ? '寒冰' : '火焰'}學派鎖定 4 秒`;
    case 'interrupt-missed': return `${actor}打斷落空：對手當下沒有可打斷讀條`;
    case 'cast-cancelled': return `${actor}施法取消：${event.detail === 'manual' ? '主動取消' : event.detail === 'interrupt' ? '被打斷' : event.detail === 'movement' ? '移動' : event.detail}`;
    case 'cast-failed': return `${actor}${skill}失敗：${reasons[event.detail ?? ''] ?? event.detail}`;
    case 'aura-applied': return `${actor}${skill}生效`;
    case 'death': return `${actor}倒下，本局結束`;
    default: return null;
  }
}
function consumeEvents(events: CombatEvent[]) {
  for (const event of events.slice(eventCount)) {
    const text = describe(event); if (text) logEntries.push({at:event.at,text});
    if (event.type === 'damage') {
      effects.push({at:event.at,target:event.targetId!,text:`−${event.detail}`,color:'#ffd5a4'});
      if (audioEnabled) sound.playHitNormal();
    } else if(event.type==='attack-missed'||event.type==='critical'){
      effects.push({at:event.at,target:event.targetId!,text:event.type==='critical'?'暴擊':'閃避',color:'#e6d195'});
    } else if (event.type === 'interrupted') {
      effects.push({at:event.at,target:event.targetId!,text:'打斷',color:'#a2edd0'});
      if (audioEnabled) sound.playSkillCast();
    } else if (event.type === 'cast-started' && /\/(fire|frost)$/.test(event.skillId ?? '')) {
      if (audioEnabled) sound.playCastStart();
    } else if (event.type === 'cast-launched' && event.skillId?.endsWith('/guard')) {
      if (audioEnabled) sound.playSkillCast(true);
    }
  }
  eventCount = events.length;
  logEntries = logEntries.slice(-8);
}
function fill(id: string, value: number) { el(id).style.width = `${Math.max(0,Math.min(1,value))*100}%`; }
function status(actor: ActorSnapshot, now: number) {
  const defense = actor.auras.find(a => a.kind === 'defense');
  const locks = Object.entries(actor.schoolLocks).filter(([,until]) => until > now);
  if (actor.health <= 0) return '已倒下';
  if (locks.length) return locks.map(([school, until]) => `${school === 'frost' ? '寒冰' : '火焰'}鎖定 ${((until-now)/1000).toFixed(1)}s`).join(' ');
  if (defense) return `減傷 50% · ${((defense.expiresAt-now)/1000).toFixed(1)}s`;
  return actor.gcdUntil > now ? `公共冷卻 ${((actor.gcdUntil-now)/1000).toFixed(1)}s` : '可行動';
}
function renderHud(s: ReturnType<GreyboxSession['snapshot']>, geometry: string) {
  const {world,phase,result}=s, now=world.core.now, player=world.core.actors.find(a=>a.id==='player')!;
  const profile = world.profiles.find(a=>a.id==='player')!.profile;
  const traits=sixTraits(profile.derived),chance=basicChances(profile.derived,world.profiles.find(a=>a.id==='enemy')!.profile.derived);
  el('live-build').textContent=`本局 base ${SIX_STAT_KEYS.map(k=>k.toUpperCase()+profile.stats[k]).join(' / ')} · 普攻 ${traits.attackMs}ms · 對敵普攻命中 ${(chance.hitBp/100).toFixed(1)}%／暴擊 ${(chance.critBp/100).toFixed(1)}% · 物防 ${(traits.physicalReductionBp/100).toFixed(2)}%／魔防 ${(traits.magicalReductionBp/100).toFixed(2)}% · RNG ${world.rng.combatCounter}`;
  const buildLocked=phase!=='ready'&&phase!=='ended';
  jobSelect.disabled=buildLocked;el<HTMLSelectElement>('preset').disabled=buildLocked;
  statInputs.forEach(input=>{input.disabled=buildLocked;});el<HTMLButtonElement>('apply-build').disabled=buildLocked||!draftValid;
  const auto=!!world.autoAttacks?.player;
  el('auto').innerHTML=`<kbd>T</kbd> 普攻：${auto?'開':'關'}`;el('auto').setAttribute('aria-pressed',String(auto));el<HTMLButtonElement>('auto').disabled=phase!=='running';
  el('player-name').textContent = `你 · ${profile.job === 'swordsman' ? '劍士' : '法師'}`;
  for (const id of ['player','enemy']) {
    const actor=world.core.actors.find(a=>a.id===id)!, p=world.profiles.find(a=>a.id===id)!.profile;
    const maxResource=p.job==='swordsman'?ARCH.rage:p.quantities.mana;
    el(`${id}-hp`).textContent=`HP ${actor.health} / ${p.quantities.health}`;
    fill(`${id}-hp-fill`,actor.health/p.quantities.health);
    el(`${id}-resource`).textContent=`${p.job==='swordsman'?'怒氣':'法力'} ${actor.resource} / ${maxResource}`;
    fill(`${id}-resource-fill`,actor.resource/maxResource);
    el(`${id}-status`).textContent=status(actor,now);
    el(`${id}-cast`).textContent=actor.cast ? `${skillName(actor.cast.skillId)} · 剩餘 ${((actor.cast.endsAt-now)/1000).toFixed(1)} 秒` : '沒有讀條';
    fill(`${id}-cast-fill`,actor.cast?(now-actor.cast.startedAt)/(actor.cast.endsAt-actor.cast.startedAt):0);
  }
  session.skills.forEach((skill,index)=>{
    const cooldown=Math.max(0,(player.cooldowns[skill.id]??0)-now), gcd=skill.gcdMs>0?Math.max(0,player.gcdUntil-now):0;
    skillButtons[index].querySelector('strong')!.textContent=skillName(skill.id);
    skillButtons[index].querySelector('small')!.textContent=`消耗 ${skill.cost} · ${cooldown>0?`冷卻 ${(cooldown/1000).toFixed(1)}s`:gcd>0?`公共 ${(gcd/1000).toFixed(1)}s`:skill.castMs?`${skill.castMs/1000}s 施法`:'立即'}`;
    skillButtons[index].dataset.cooling=String(cooldown>0||gcd>0);
    skillButtons[index].disabled=phase!=='running';
  });
  for(const id of ['cancel','companion']) el<HTMLButtonElement>(id).disabled=phase!=='running';
  el<HTMLButtonElement>('start').disabled=phase==='ended';
  el('start').textContent=phase==='running'?'暫停':phase==='paused'?'繼續練習':'開始練習';
  el('round-state').textContent={ready:'準備就緒',running:'練習進行中',paused:'已暫停',ended:'本局結束'}[phase];
  el('round-clock').textContent=`${(now/1000).toFixed(1)} / 120 秒`;
  el('geometry').textContent=geometry;
  el('position').textContent=`位置 ${(world.positions.player[0]/1000).toFixed(1)}, ${(world.positions.player[1]/1000).toFixed(1)} m`;
  const companion=world.core.actors.find(a=>a.id==='companion')!;
  const cd=Math.max(0,(companion.cooldowns[sixSkillId('companion','interrupt')]??0)-now);
  el('companion-status').textContent=`${world.companion?.order?'指令：優先打斷':'尚未下令'} · 怒氣 ${companion.resource} · ${cd>0?`打斷冷卻 ${(cd/1000).toFixed(1)}s`:'打斷就緒'} · 本機行為`;
  const overlay=el('overlay');overlay.hidden=phase==='running';
  el('overlay-title').textContent=phase==='paused'?'已暫停':phase==='ended'?{victory:'對手倒下 · 練習勝利',defeat:'你倒下了 · 再試一個決定',timeout:'120 秒練習結束'}[result!]:'你的下一個決定是什麼？';
  el('overlay-copy').textContent=phase==='paused'?'移動已釋放。按「繼續練習」返回。':phase==='ended'?'重開可重置資源與冷卻。本局不發獎、不保存。':'按「開始練習」，觀察讀條並選擇反制。';
  const list=el('events');list.replaceChildren();
  for(const entry of [...logEntries].reverse()){
    const li=document.createElement('li'),time=document.createElement('time');time.textContent=`${(entry.at/1000).toFixed(1)}s`;
    li.append(time,document.createTextNode(entry.text));list.append(li);
  }
  if(!logEntries.length){const li=document.createElement('li');li.textContent='等待開始練習。';list.append(li);}
}

function draw(s: ReturnType<GreyboxSession['snapshot']>, blocked: boolean) {
  const {world}=s, now=world.core.now, pos=world.positions.player;
  // World millimetres -> camera. Rendering uses the exact authoritative cover and radius.
  const viewWidth=36000, scale=canvas.width/viewWidth, viewHeight=canvas.height/scale;
  const left=Math.max(0,Math.min(ARCH.width-viewWidth,pos[0]-viewWidth*.42));
  const top=Math.max(0,Math.min(ARCH.height-viewHeight,pos[1]-viewHeight*.38));
  const xy=(p:number[])=>[(p[0]-left)*scale,(p[1]-top)*scale];
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#1b2933';ctx.fillRect(0,0,960,540);
  ctx.strokeStyle='#2c3d47';ctx.lineWidth=1;
  for(let x=Math.ceil(left/2000)*2000;x<left+viewWidth;x+=2000){ctx.beginPath();ctx.moveTo((x-left)*scale,0);ctx.lineTo((x-left)*scale,540);ctx.stroke();}
  for(let y=Math.ceil(top/2000)*2000;y<top+viewHeight;y+=2000){ctx.beginPath();ctx.moveTo(0,(y-top)*scale);ctx.lineTo(960,(y-top)*scale);ctx.stroke();}
  const [cx,cy]=xy([ARCH.cover[0],ARCH.cover[1]]),cw=(ARCH.cover[2]-ARCH.cover[0])*scale,ch=(ARCH.cover[3]-ARCH.cover[1])*scale;
  ctx.fillStyle='#0f1922';ctx.fillRect(cx+8,cy+10,cw,ch);ctx.fillStyle='#515e63';ctx.fillRect(cx,cy,cw,ch);ctx.strokeStyle='#93a1a4';ctx.lineWidth=2;ctx.strokeRect(cx,cy,cw,ch);
  ctx.fillStyle='#d5dedc';ctx.font='13px "Microsoft JhengHei",sans-serif';ctx.textAlign='center';ctx.fillText('石柱',cx+cw/2,cy+ch/2);ctx.fillStyle='#b1c0c3';ctx.font='10px sans-serif';ctx.fillText('阻擋視線',cx+cw/2,cy+ch/2+20);
  const [px,py]=xy(pos),[ex,ey]=xy(world.positions.enemy);
  ctx.strokeStyle=blocked?'#e0a77388':'#7bdfef55';ctx.setLineDash([5,7]);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(ex,ey);ctx.stroke();ctx.setLineDash([]);
  const profile=world.profiles.find(a=>a.id==='player')!.profile;
  if(profile.job==='swordsman'){ctx.strokeStyle='#7bdfef33';ctx.beginPath();ctx.arc(px,py,ARCH.melee*scale,0,Math.PI*2);ctx.stroke();}
  const colors:Record<string,string>={player:'#7bdfef',enemy:'#ee9c89',companion:'#9bd6a4'};
  for(const actor of world.core.actors){
    const [x,y]=xy(world.positions[actor.id]),r=ARCH.radius*scale;
    const hit=effects.some(e=>e.target===actor.id&&now-e.at<160);
    ctx.globalAlpha=actor.health>0?1:.35;
    if(actor.auras.some(a=>a.kind==='defense')){ctx.strokeStyle='#e7d79d';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r+8,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle=hit?'#fff2d5':colors[actor.id];ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#102029';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle=colors[actor.id];ctx.font='12px "Microsoft JhengHei",sans-serif';ctx.textAlign='center';ctx.fillText(names[actor.id],x,y-24);
    const max=world.profiles.find(a=>a.id===actor.id)!.profile.quantities.health;
    ctx.fillStyle='#0c151d';ctx.fillRect(x-22,y-17,44,4);ctx.fillStyle=colors[actor.id];ctx.fillRect(x-22,y-17,44*actor.health/max,4);
    if(actor.cast){ctx.strokeStyle='#edc477';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r+5,-Math.PI/2,-Math.PI/2+Math.PI*2*(now-actor.cast.startedAt)/(actor.cast.endsAt-actor.cast.startedAt));ctx.stroke();ctx.fillStyle='#ffe1a4';ctx.font='11px "Microsoft JhengHei",sans-serif';ctx.fillText(`${skillName(actor.cast.skillId)} ${((actor.cast.endsAt-now)/1000).toFixed(1)}s`,x,y+29);}
    ctx.globalAlpha=1;
  }
  for(let i=effects.length-1;i>=0;i--){const e=effects[i],age=now-e.at;if(age>900){effects.splice(i,1);continue;}const [x,y]=xy(world.positions[e.target]);ctx.fillStyle=e.color;ctx.font='bold 17px "Microsoft JhengHei",sans-serif';ctx.globalAlpha=1-age/1000;ctx.fillText(e.text,x,y-40-(reducedMotion?0:age/30));ctx.globalAlpha=1;}
  // Full arena overview keeps off-screen actors and boundaries legible.
  const mx=785,my=48,mw=155,mh=mw*ARCH.height/ARCH.width;
  ctx.fillStyle='#111d27ec';ctx.fillRect(mx-8,my-8,mw+16,mh+29);ctx.strokeStyle='#6a7e8a';ctx.lineWidth=1;ctx.strokeRect(mx,my,mw,mh);
  ctx.fillStyle='#78878d';ctx.fillRect(mx+ARCH.cover[0]/ARCH.width*mw,my+ARCH.cover[1]/ARCH.height*mh,(ARCH.cover[2]-ARCH.cover[0])/ARCH.width*mw,(ARCH.cover[3]-ARCH.cover[1])/ARCH.height*mh);
  ctx.strokeStyle='#b3c7cf66';ctx.strokeRect(mx+left/ARCH.width*mw,my+top/ARCH.height*mh,viewWidth/ARCH.width*mw,viewHeight/ARCH.height*mh);
  for(const actor of world.core.actors){const p=world.positions[actor.id];ctx.fillStyle=colors[actor.id];ctx.beginPath();ctx.arc(mx+p[0]/ARCH.width*mw,my+p[1]/ARCH.height*mh,3,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#a6bbc9';ctx.font='10px sans-serif';ctx.textAlign='left';ctx.fillText('全場 80 × 60 m',mx,my+mh+15);
}
function update(timestamp: number, force = false) {
  const s=session.snapshot();consumeEvents(s.world.core.events);
  const space=new SpatialStudy(Object.entries(s.world.positions).map(([id,p])=>({id,position:p as Point})));
  const profile=s.world.profiles.find(a=>a.id==='player')!.profile;
  const range=profile.job==='swordsman'?ARCH.melee:ARCH.ranged;
  const visible=!space.eligibility('player','enemy',Infinity);
  const distance=Math.hypot(s.world.positions.player[0]-s.world.positions.enemy[0],s.world.positions.player[1]-s.world.positions.enemy[1]);
  draw(s,!visible);
  if(force||timestamp-lastHud>=80){renderHud(s,`距離 ${(distance/1000).toFixed(1)} m · ${visible?'視線暢通':'視線被柱子遮擋'}${distance>range?' · 超出射程':''}`);lastHud=timestamp;}
}
let previousFrame=0;const frameIntervals:number[]=[],workTimes:number[]=[];
function resetPerformance(){previousFrame=0;frameIntervals.length=0;workTimes.length=0;el('performance').textContent='等待本局效能樣本';}
function frame(timestamp:number){
  const start=performance.now();session.frame(timestamp);update(timestamp);
  if(session.status==='running'){
    if(previousFrame)frameIntervals.push(timestamp-previousFrame);
    workTimes.push(performance.now()-start);
    if(frameIntervals.length>180)frameIntervals.shift();if(workTimes.length>180)workTimes.shift();
    if(frameIntervals.length>=30){const sorted=[...frameIntervals].sort((a,b)=>a-b);el('performance').textContent=`畫面回呼 ${(1000/(frameIntervals.reduce((a,b)=>a+b,0)/frameIntervals.length)).toFixed(1)} FPS · p95 ${sorted[Math.floor(sorted.length*.95)].toFixed(1)}ms · 本頁處理均值 ${(workTimes.reduce((a,b)=>a+b,0)/workTimes.length).toFixed(1)}ms · ${frameIntervals.length} 樣本 · ${document.visibilityState} / ${document.hasFocus()?'focused':'unfocused'}`;}
    previousFrame=timestamp;
  }else{previousFrame=0;}
  requestAnimationFrame(frame);
}
reset();requestAnimationFrame(frame);
