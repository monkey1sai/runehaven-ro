import './ui/pvp-data.css';
import { getCatalog, SOURCE_IDENTITY, type Scalar } from './data/pvp/catalog';
import { pvpDuration } from './systems/pvp/dr';
import { SourceDuel, type StudyClass } from './systems/pvp/profiles';
import { PvpFrameClock } from './ui/pvp-clock';

const root = document.querySelector<HTMLElement>('#source-lab')!;
const catalog = getCatalog();
const esc = (x: unknown) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const scalar = (x: Scalar) => x.kind === 'value' ? `${x.value}${x.unit}` : x.kind === 'sentinel' ? '無限（-1）' : x.kind === 'missing' ? '缺值' : `未支援（${String(x.raw)}）`;
const classLabel: Record<string, string> = { rogue: '盜賊', warrior: '戰士', paladin: '聖騎士', mage: '法師' };
let kind: StudyClass = 'rogue';
let duel = new SourceDuel(kind);
let paused = true;
let ended = false;
let sound = false;
let audio: AudioContext | undefined;
const clock = new PvpFrameClock();
root.innerHTML = `<header class="top"><div><div class="eyebrow">RUNEHAVEN / SPELL RESEARCH</div><h1>WotLK 技能資料驗證場</h1><p>固定來源、逐項核對，讓每次技能交換都有可查的依據。</p><nav><a href="/pvp.html">合成規則驗證場</a><a href="/foundation.html">RO 原型</a></nav></div><span class="badge" id="coverage">${catalog.filter(s => s.status === 'executable').length} / ${catalog.length} 可施放</span></header>
<div class="grid"><section class="panel"><div class="section-label"><h2>技能與來源狀態</h2><small>AC SQL EXPORT · 3.3.5a 研究</small></div><p class="detail">技能停用時可查看數值與 DR 試算；必要效果與來源鏈通過後，才加入右側對抗情境。</p><div class="scroll"><table><thead><tr><th>技能 / ID</th><th>原始時長</th><th>DR 組</th><th>狀態</th></tr></thead><tbody>${catalog.map(s => `<tr><td><button data-inspect="${s.id}">${esc(s.name)} ${s.rank ? `R${s.rank}` : ''}</button><br><small>#${s.id}</small></td><td>${esc(scalar(s.duration))}</td><td>${esc(s.dr.supported ? s.dr.group : '未證')}</td><td class="${s.status === 'executable' ? 'ready' : 'blocked'}">${s.status === 'executable' ? '受限可施放' : '僅資料'}</td></tr>`).join('')}</tbody></table></div>
<div class="controls"><label>檢視技能<select id="inspect">${catalog.map(s => `<option value="${s.id}">${esc(s.name)} #${s.id}</option>`).join('')}</select></label><label>遞減階段<select id="dr-level"><option value="0">第 1 次</option><option value="1">第 2 次</option><option value="2">第 3 次</option><option value="3">第 4 次</option></select></label></div><div id="dr-result" class="result"></div><div id="source-detail" class="detail"></div></section>
<section class="panel"><div class="section-label"><h2>受限角色對抗</h2><select id="scenario" aria-label="對抗情境"><option value="rogue">盜賊 · Kick</option><option value="warrior">戰士 · Pummel</option><option value="paladin">聖騎士 · 跨施法者 DR</option></select></div><p class="assumptions">固定玩家目標、距離 3 碼、視線與面向成立，無天賦／雕文／加速／裝備修正或免疫。只研究命中後的技能交換，不模擬命中擲骰、移動與被動資源回復。聖騎士以 10,000 基礎法力研究百分比成本；戰士固定狂暴姿態，怒氣保留伺服器原始單位。技能簿固定為已存在、未移除、啟用、目前專精、非被動技能；不代表原生學習流程。來源情境關閉 scripts、所有個別 script override 與 modules，GlobalScript 回呼實例集合為空。</p>
<div class="controls"><time id="clock" class="clock">0.0s</time><button id="toggle" class="primary">開始 / 繼續</button><button data-step="100">+100 ms</button><button data-step="1000">+1 秒</button><button id="reset">重置</button><button id="sound">音效：關</button></div><div id="fighters"></div><div class="controls"><button id="probe-cast">法師：合成讀條探針</button><button id="probe-cancel">取消讀條 / 假唱</button></div><div class="controls"><label>驗證未知技能<input id="unknown-id" type="number" value="999999" min="1"></label><button id="unknown-cast">嘗試施放</button></div><p id="feedback" class="feedback" role="status">對局已準備。時間暫停時也可操作，再用步進觀察結果。</p><h2>戰鬥紀錄</h2><ol id="timeline" class="timeline"></ol></section>
<section class="panel wide"><h2>本次來源</h2><p class="detail">核心 ${SOURCE_IDENTITY.coreCommit} · 匯出 ZIP SHA256 ${SOURCE_IDENTITY.archiveSha256}<br>資料來源為 AC 相容 SQL 匯出；原始 client 12340 位元組、原生 REA 與官方遊戲實機尚未驗證。合成讀條探針有獨立標示，不代表某個真實傷害技能。</p></section></div><footer>DR 試算只計算所列資料的 PvP 上限與遞減，不會施放技能。切換情境會重置；分頁隱藏或視窗失焦時自動暫停。</footer>`;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function inspect() {
  const entry = catalog.find(s => s.id === Number(el<HTMLSelectElement>('inspect').value))!;
  const result = entry.duration.kind === 'value' ? pvpDuration(entry.dr, entry.duration.value, Number(el<HTMLSelectElement>('dr-level').value)) : null;
  el('dr-result').textContent = `DR 試算（不施放）：${entry.name} #${entry.id} → ${result === null ? '未支援' : `${result} ms`}${entry.dr.supported ? `；PvP cap ${entry.dr.capMs} ms` : ''}。`;
  el('source-detail').innerHTML = `<b>${esc(entry.status === 'executable' ? '受限可施放' : '僅資料，技能停用')}</b><br>施法 ${esc(scalar(entry.castTime))} · GCD ${esc(scalar(entry.gcd))} · 個人 CD ${esc(scalar(entry.cooldown))} · 類別 ${entry.categoryId} / ${esc(scalar(entry.categoryCooldown))}<br>原始成本 ${entry.rawCost}，PowerType ${entry.rawPowerType}，基礎法力百分比 ${entry.rawCostPercent}% · 距離 ${esc(scalar(entry.rangeMin))}–${esc(scalar(entry.rangeMax))}<br>${entry.blockers.map(esc).join(' · ')}<br>${entry.trace.map(esc).join('<br>')}`;
}
function tone(ok: boolean) {
  if (!sound) return;
  try { audio ??= new AudioContext(); void audio.resume().catch(() => {}); const osc = audio.createOscillator(), gain = audio.createGain(); osc.frequency.value = ok ? 520 : 140; gain.gain.setValueAtTime(.025, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .07); osc.connect(gain).connect(audio.destination); osc.start(); osc.stop(audio.currentTime + .08); } catch { sound = false; el('sound').textContent = '音效：關'; }
}
function feedback(result: { ok: boolean; reason?: string }, label: string) {
  const node = el('feedback'); node.textContent = result.ok ? `${label}：操作已接受。` : `${label}：未生效（${result.reason}）。`;
  node.classList.toggle('rejected', !result.ok); node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash'); tone(result.ok); render();
}
function pause(value = true) { paused = value; clock.pause(); el('toggle').textContent = paused ? '開始 / 繼續' : '暫停'; }
function terminal() { ended = duel.snapshot().actors.some(a => a.health <= 0); if (ended) pause(); return ended; }
function render() {
  const state = duel.snapshot(); terminal(); el('clock').textContent = seconds(state.now);
  el('fighters').innerHTML = duel.profiles().map(p => { const a = state.actors.find(a => a.id === p.id)!;
    return `<article class="fighter"><div><strong>${esc(classLabel[p.className])} ${p.id}</strong><p>HP ${a.health} / 2000 · 資源 ${a.resource} / ${p.maxResource}${p.stance ? ` · 姿態 ${p.stance}` : ''}<br>GCD ${seconds(Math.max(0,a.gcdUntil-state.now))}${a.cast ? ` · 讀條 ${seconds(a.cast.endsAt-state.now)}` : ''}<br>${a.auras.map(x => `<span class="aura">${esc(x.group)} ${seconds(x.expiresAt-state.now)}</span>`).join(' · ')}${Object.entries(a.schoolLocks).filter(([,v])=>v>state.now).map(([k,v])=>`鎖 ${esc(k)} ${seconds(v-state.now)}`).join(' · ')}<br>${a.dr.map(x=>`${esc(x.group)} DR ${x.level}`).join(' · ')}</p></div><div class="fighter-actions">${p.knownSpells.map(id => { const s = catalog.find(s=>s.id===id)!; return `<button data-actor="${p.id}" data-spell="${id}" ${ended || s.status !== 'executable' ? 'disabled' : ''}>${esc(s.name)} ${s.rank ? `R${s.rank}` : ''}<br><small>#${id} · ${s.status === 'executable' ? '施放' : '停用'}</small></button>`; }).join('')}</div></article>`;
  }).join('');
  el('timeline').innerHTML = state.events.slice(-70).reverse().map(e => `<li><time>${seconds(e.at)}</time><span>${esc(e.actorId)} · ${esc(e.type)} ${esc(e.skillId ?? '')} ${esc(e.detail ?? '')}</span></li>`).join('') || '<li><time>0.0s</time><span>尚無戰鬥事件。</span></li>';
  for (const node of root.querySelectorAll<HTMLButtonElement>('[data-step],#toggle,#probe-cast,#probe-cancel,#unknown-cast')) node.disabled = ended;
}
root.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button'); if (!button || button.disabled) return;
  if (button.dataset.inspect) { el<HTMLSelectElement>('inspect').value = button.dataset.inspect; inspect(); }
  else if (button.dataset.spell && button.dataset.actor && !terminal()) feedback(duel.cast(button.dataset.actor, Number(button.dataset.spell), button.dataset.actor === 'mage' ? 'p1' : 'mage'), `#${button.dataset.spell}`);
  else if (button.dataset.step && !terminal()) { pause(); duel.advanceTo(duel.snapshot().now + Number(button.dataset.step)); render(); }
});
el('inspect').addEventListener('change', inspect); el('dr-level').addEventListener('change', inspect);
function reset() { pause(); clock.reset(); duel = new SourceDuel(kind); ended = false; el('feedback').textContent = '對局已重置；生命、資源、DR、冷卻與鎖學派已清除。'; el('feedback').classList.remove('rejected'); render(); }
el('scenario').addEventListener('change', () => { kind = el<HTMLSelectElement>('scenario').value as StudyClass; reset(); });
el('reset').addEventListener('click', reset); el('toggle').addEventListener('click', () => { if (!terminal()) pause(!paused); });
el('sound').addEventListener('click', () => { sound = !sound; el('sound').textContent = `音效：${sound ? '開' : '關'}`; tone(true); });
el('probe-cast').addEventListener('click', () => { if (!terminal()) feedback(duel.probe('mage','cast','p1'), '合成讀條探針'); });
el('probe-cancel').addEventListener('click', () => { if (!terminal()) feedback(duel.probe('mage','cancel'), '取消讀條'); });
el('unknown-cast').addEventListener('click', () => { if (!terminal()) feedback(duel.cast('p1', Number(el<HTMLInputElement>('unknown-id').value), 'mage'), '未知技能驗證'); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); window.addEventListener('blur', () => pause());
let lastPaint = 0;
function frame(now: number) { if (!paused && !terminal()) { const delta = clock.tick(now); if (delta) duel.advanceTo(duel.snapshot().now + delta); if (terminal() || now-lastPaint>=50) { render(); lastPaint=now; } } requestAnimationFrame(frame); }
inspect(); render(); requestAnimationFrame(frame);
