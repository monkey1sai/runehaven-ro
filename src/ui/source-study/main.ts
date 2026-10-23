import './style.css';
import { SourceSession, roStudy, roSkillProbe, frozenProbe, levelingProbe, type StudyRole, type StudyJob } from '../../systems/sourceStudy';
import type { RoBaseStats } from '../../data/stats/types';
import { PvpFrameClock } from '../pvp-clock';
import { RoSoundEngine } from '../../audio/roSoundEngine';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const num=(id:string)=>Number(el<HTMLInputElement>(id).value);
const clock=new PvpFrameClock(), sound=new RoSoundEngine();
let session=new SourceSession(), phase:'ready'|'running'|'paused'|'ended'='ready', muted=false, lastRender=0, lastEvent=0;
const names:Record<string,string>={strike:'試驗攻擊',pummel:'拳擊打斷',guard:'練習防禦',frostbolt:'寒冰箭','ice-lance':'冰槍術','fire-probe':'火系探針',counterspell:'法術反制'};
const reasons:Record<string,string>={cooldown:'技能冷卻中',gcd:'公共冷卻中',resource:'資源不足',casting:'正在施法', 'school-locked':'學派被鎖定','no-cast':'沒有讀條','controlled':'目前受控'};
function feedback(s:string){el('feedback').textContent=s;}
function pause(){if(phase==='running'){phase='paused';clock.pause();render();}}
function reset(){session=new SourceSession(el<HTMLSelectElement>('role').value as StudyRole);phase='ready';clock.reset();lastEvent=0;buildButtons();render();feedback('準備開始。對手的寒冰讀條將在開始後推進。');}
function start(){if(phase==='ended')return;if(phase==='running'){pause();return;}phase='running';clock.pause();if(!muted)sound.playUiClick();render();}
function act(id:string){if(phase!=='running'){feedback('請先開始或繼續沙盒。');return;}const r=id==='cancel'?session.cancel():session.cast(id);feedback(r.ok?`已送出：${names[id]??'取消施法'}`:reasons[r.reason??'']??`指令拒絕：${r.reason}`);render();}
function buildButtons(){el('skills').replaceChildren();session.skills.forEach((s,i)=>{const b=document.createElement('button');b.id=`action-${s.id}`;b.textContent=`${i+1} · ${names[s.id]}`;b.title=s.caveat;const small=document.createElement('small');small.textContent=`${s.castMs/1000}s讀條 · ${s.cooldownMs/1000}s冷卻 · ${s.cost}資源`;b.append(small);b.addEventListener('click',()=>act(s.id));el('skills').append(b);});}
function render(){const s=session.snapshot();if(s.status!=='running')phase='ended';
 el('phase').textContent={ready:'準備開始',running:'練習進行中',paused:'已暫停',ended:s.status==='timeout'?'時間到':'本局結束'}[phase];
 el('start').textContent=phase==='running'?'暫停':phase==='paused'?'繼續沙盒':'開始沙盒';el<HTMLButtonElement>('start').disabled=phase==='ended';el('timer').textContent=`${(s.now/1000).toFixed(1)} / 120 秒`;
 for(const a of s.actors){el(`${a.id}-info`).textContent=`HP ${a.health}/1000 · 資源 ${a.resource}/1000${a.id==='player'&&s.role==='warrior'?'（10單位＝1怒氣）':''}`;el<HTMLProgressElement>(`${a.id}-hp`).value=a.health;
 const lock=Object.entries(a.schoolLocks).filter(([,t])=>t>s.now).map(([k,t])=>`${k} 鎖定 ${((t-s.now)/1000).toFixed(1)}s`).join(' / ');
 el(`${a.id}-cast`).textContent=a.cast?`寒／火讀條 ${Math.max(0,(a.cast.endsAt-s.now)/1000).toFixed(1)}s`:(lock||`沒有讀條 · GCD ${Math.max(0,(a.gcdUntil-s.now)/1000).toFixed(1)}s`);}
 session.skills.forEach(skill=>{const b=el<HTMLButtonElement>(`action-${skill.id}`),p=s.actors[0];b.disabled=phase!=='running'||(p.cooldowns[`player/${skill.id}`]??0)>s.now;});el<HTMLButtonElement>('cancel').disabled=phase!=='running'||!s.actors[0].cast;
 for(const event of s.events.slice(lastEvent)){if(event.type==='damage'){const card=el(`${event.targetId}-card`);card.classList.remove('hit');void card.offsetWidth;card.classList.add('hit');if(!muted)sound.playUiClick();}}lastEvent=s.events.length;
 el('events').textContent=s.events.slice(-10).map(e=>JSON.stringify(e)).join('\n');
}
el('start').addEventListener('click',start);el('reset').addEventListener('click',reset);el('role').addEventListener('change',reset);el('cancel').addEventListener('click',()=>act('cancel'));
el('sound').addEventListener('click',()=>{muted=!muted;el('sound').textContent=`音效：${muted?'關':'開'}`;});
addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
document.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;if(e.code==='KeyX'){e.preventDefault();act('cancel');}const i=['Digit1','Digit2','Digit3','Digit4','Digit5'].indexOf(e.code);if(i>=0&&session.skills[i]){e.preventDefault();act(session.skills[i].id);}});
function frame(t:number){if(phase==='running'){session.step(clock.tick(t));if(t-lastRender>=50){render();lastRender=t;}}requestAnimationFrame(frame);}requestAnimationFrame(frame);
const keys=['str','agi','vit','int','dex','luk'] as const;
for(const key of keys){const label=document.createElement('label');label.textContent=key.toUpperCase();const input=document.createElement('input');input.id=`stat-${key}`;input.type='number';input.min='1';input.max='200';input.value='20';input.required=true;label.append(input);el('stat-inputs').append(label);}
function metrics(id:string,rows:[string,string|number][]){el(id).replaceChildren(...rows.map(([label,value])=>{const d=document.createElement('div');d.className='metric';const s=document.createElement('span');s.textContent=label;const b=document.createElement('b');b.textContent=String(value);d.append(s,b);return d;}));}
function stats(){try{const values=Object.fromEntries(keys.map(k=>[k,num(`stat-${k}`)])) as unknown as RoBaseStats;const s=roStudy(values,num('base-lv'),num('job-lv'),el<HTMLSelectElement>('job').value as StudyJob);const d=s.derived;const probe=roSkillProbe(d.totalStats,num('base-lv'),num('skill-lv'));
 metrics('stat-results',[['生命 / 魔力',`${d.maxHp} / ${d.maxSp}`],['近戰 status ATK',d.statusAtk],['MATK 範圍',`${d.matkMin}–${d.matkMax}`],['攻擊間隔',`${d.attackIntervalMs} ms`],['HIT / FLEE',`${d.hit} / ${d.flee}`],['暴擊 / 完全迴避',`${d.cri}% / ${d.perfectDodge}%`],['soft DEF / MDEF',`${d.softDef} / ${d.softMdef}`],['1500ms 詠唱探針',`${Math.trunc(1500*s.castTimeRatio)} ms`]]);
 metrics('skill-results',[['地雷基底',probe.landmineBaseDamage??'階級上限5'],['Blitz 基底（Steel Crow 0）',probe.blitzBeatBaseTerm],['Heal 基底',probe.healBaseAmount],['總 INT / DEX',`${d.totalStats.int} / ${d.totalStats.dex}`]]);el('stats-error').textContent='';}catch{el('stats-error').textContent='請檢查素質與等級範圍；舊結果已清除。';el('stat-results').replaceChildren();el('skill-results').replaceChildren();}}
el('stats-form').addEventListener('submit',e=>{e.preventDefault();stats();});
function frozen(){const p=frozenProbe(100,el<HTMLInputElement>('frozen').checked,el<HTMLInputElement>('glyph').checked,el<HTMLInputElement>('higher').checked,num('shatter'),10);el('frozen-result').textContent=`冰槍條件傷害 ${p.damage}（×${p.multiplier}） · Shatter +${p.critBonusPercentagePoints} 百分點 · 暴擊機率 ${p.critChance}%`;}
for(const id of ['frozen','glyph','higher','shatter'])el(id).addEventListener('change',frozen);
function xp(){try{const r=levelingProbe(num('xp-level'),num('xp-current'),num('xp-gain'));el('xp-result').textContent=`Lv ${r.level} · 升 ${r.levelsGained} 級 · 餘額 ${r.xp} XP · ${r.capped?'達上限':`下級門檻 ${r.nextThreshold}`}`;}catch{el('xp-result').textContent='請輸入有效的整數等級與 XP。';}}
el('xp-form').addEventListener('submit',e=>{e.preventDefault();xp();});reset();stats();frozen();xp();
