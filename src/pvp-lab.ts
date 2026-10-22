import './ui/pvp-lab.css';
import { createPvpLabCombat, PVP_LAB_ACTORS, PVP_LAB_SKILLS } from './data/pvp/lab';
import type { ActorSnapshot, CombatEvent } from './systems/pvp';
import { PvpFrameClock } from './ui/pvp-clock';

const root = document.querySelector<HTMLElement>('#pvp-lab')!;
const esc = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const seconds = (ms: number) => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
const skillLabels: Record<string, string> = { bolt: '秘法彈', stun: '震擊控制', polymorph: '迷惑術', kick: '打斷', trinket: '解控徽記', burst: '爆發', guard: '防禦', strike: '打擊', 'heavy-strike': '重擊' };
const skillName = (id: string) => skillLabels[id] ?? PVP_LAB_SKILLS.find(skill => skill.id === id)?.name ?? id;
const actorName = (id: string) => PVP_LAB_ACTORS.find(actor => actor.id === id)?.name ?? id;
const keyRows = [['q', 'w', 'e', 'r', 't', 'a', 's', 'd', 'f'], ['1', '2', '3', '4', '5', '6', '7', '8', '9']];
const cancelKeys = ['x', '0'];
const reasons: Record<string, string> = {
  dead: '角色已倒下，請重置對局。', controlled: '受到控制；可嘗試解控技能。',
  'school-locked': '該技能學派正被鎖定，請改用其他學派。', cooldown: '技能冷卻尚未結束。',
  'category-cooldown': '同類技能共用冷卻尚未結束。', resource: '資源不足。',
  casting: '正在讀條；先取消讀條，或使用允許讀條中施放的技能。', gcd: '公共冷卻尚未結束。',
  'no-cast': '目前沒有可取消的讀條。', target: '目標無效或已倒下。',
};
let combat = createPvpLabCombat();
let paused = true;
const frameClock = new PvpFrameClock();
let eventCount = -1;
let soundEnabled = false;
let ended = false;
let audio: AudioContext | undefined;

root.innerHTML = `
  <header class="masthead"><div><div class="eyebrow">RUNEHAVEN / COMBAT RESEARCH</div>
  <h1>WotLK PvP 規則驗證場</h1><p class="subtitle">合成技能，非完整職業復刻。雙方操作同一戰鬥核心，觀察每一次攻防交換。</p></div><div class="version">3.3.5a · LOCAL DUEL LAB</div></header>
  <section class="transport" aria-label="模擬時間控制"><div class="clock"><time id="clock" data-testid="combat-time">0.0s</time><span id="play-status" class="status">已暫停</span></div>
  <button id="toggle" class="primary" data-action="toggle" data-testid="toggle-time">開始 / 繼續</button>
  <button id="step-small" data-action="step-100">+100 ms</button><button id="step-large" data-action="step-1000">+1 秒</button>
  <button id="reset" data-action="reset" data-testid="reset-combat">重置對局</button><button id="sound" aria-pressed="false">音效：關</button></section>
  <section class="arena" aria-label="雙方戰鬥操作">${PVP_LAB_ACTORS.map((actor, side) => `
    <article class="fighter side-${side}" id="fighter-${esc(actor.id)}"><header class="fighter-head"><div class="fighter-name"><div class="crest">${side === 0 ? 'I' : 'II'}</div><div><h2>${esc(actor.name)}</h2><small>PLAYER ${side + 1} / ${side === 0 ? 'Q W E R T · A S D F' : '1 — 9'}</small></div></div><span class="alive" id="alive-${esc(actor.id)}">準備就緒</span></header>
    <div class="fighter-body"><div id="state-${esc(actor.id)}"></div><div class="skills">${PVP_LAB_SKILLS.map((skill, index) => `
      <button class="skill" data-actor="${esc(actor.id)}" data-skill="${esc(skill.id)}" data-testid="${esc(actor.id)}-${esc(skill.id)}" title="${esc(skill.name)}；${esc(skill.school.join(' / '))}；${skill.target === 'self' ? '自身' : '敵方'}">
      <kbd>${esc(keyRows[side][index] ?? '·').toUpperCase()}</kbd><span class="skill-info"><strong>${esc(skillName(skill.id))} <small>${esc(skill.id)}</small></strong><span class="skill-detail">${esc(skill.school.join(' / '))} · ${skill.castMs ? `讀條 ${seconds(skill.castMs)}` : '瞬發'} · ${skill.cost} 資源</span><span class="skill-time" data-cd="${esc(actor.id)}:${esc(skill.id)}">可用</span></span></button>`).join('')}
      <button class="cancel" data-cancel="${esc(actor.id)}" data-testid="${esc(actor.id)}-cancel"><kbd>${cancelKeys[side].toUpperCase()}</kbd> 取消讀條 / 假唱</button>
    </div><p class="feedback" id="feedback-${esc(actor.id)}" role="status">選擇技能。敵方技能自動指向對手，自身技能指向自己。</p></div></article>`).join('')}</section>
  <section class="lower"><div class="panel"><header class="panel-heading"><h2>戰鬥紀錄</h2><span>NEWEST FIRST · 模擬時間</span></header><ol id="timeline" class="timeline" aria-label="戰鬥事件時間線"></ol></div>
  <aside class="panel"><header class="panel-heading"><h2>試驗指引</h2><span>READ · REACT · EXCHANGE</span></header><div class="guide"><p><b>01 控制與遞減</b><br>重複施放同組控制，觀察持續時間與免疫事件。DR 狀態直接來自核心；重置門檻於下一次施控時判定。</p><p><b>02 假唱與打斷</b><br>開始讀條，讓對手選擇打斷；嘗試先取消讀條誘騙對手，觀察空踢與學派鎖定。</p><p><b>03 攻防交換</b><br>爆發與防禦效果會顯示於狀態區。比較普通攻擊、爆發與防禦交疊時的事件傷害。</p><p>暫停時仍可下達操作，再以步進觀察結果。切換分頁或視窗失焦會自動暫停；返回後請手動繼續。</p></div></aside></section>
  <footer class="footer"><span>研究場只驗證已實作規則；尚未涵蓋引導、視線、移動及完整職業資料，不代表完整 WoW、網路同步或原作實機驗證。</span><span>按鈕與鍵盤等價 · 無隨機傷害 · 無自動對手</span></footer>`;

function tone(kind: 'action' | 'damage' | 'reject') {
  if (!soundEnabled) return;
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = kind === 'damage' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(kind === 'reject' ? 120 : kind === 'damage' ? 220 : 520, audio.currentTime);
    gain.gain.setValueAtTime(.035, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .09);
    oscillator.connect(gain).connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + .1);
  } catch { soundEnabled = false; updateSound(); }
}
function updateSound() {
  const button = document.querySelector<HTMLButtonElement>('#sound')!;
  button.textContent = `音效：${soundEnabled ? '開' : '關'}`;
  button.setAttribute('aria-pressed', String(soundEnabled));
}
function setPaused(value: boolean, cause = '') {
  paused = value; frameClock.pause();
  document.querySelector('#toggle')!.textContent = paused ? '開始 / 繼續' : '暫停';
  const status = document.querySelector('#play-status')!;
  status.textContent = paused ? cause || '已暫停' : '時間推進中';
  status.classList.toggle('running', !paused);
}
function act(actorId: string, skillId?: string) {
  // Both pointer and keyboard input enter here; never trust the last painted frame.
  if (syncDuelEnd()) { render(); return; }
  const skill = PVP_LAB_SKILLS.find(item => item.id === skillId);
  const target = skill?.target === 'self' ? actorId : PVP_LAB_ACTORS.find(actor => actor.id !== actorId)!.id;
  const result = skillId ? combat.execute({ type: 'cast', actorId, skillId, targetId: target }) : combat.execute({ type: 'cancel', actorId });
  const feedback = document.getElementById(`feedback-${actorId}`)!;
  feedback.textContent = result.ok ? `${skill ? skillName(skill.id) : '取消讀條'}：操作已接受${paused ? '（時間暫停中）' : ''}。` : `操作未生效：${reasons[result.reason ?? ''] ?? result.reason ?? '未知原因'}`;
  feedback.classList.toggle('rejected', !result.ok);
  tone(result.ok ? 'action' : 'reject'); render();
}
function token(text: string, kind = '') { return `<span class="token ${kind}">${esc(text)}</span>`; }
function renderActor(actor: ActorSnapshot, now: number) {
  const definition = PVP_LAB_ACTORS.find(item => item.id === actor.id)!;
  const cast = actor.cast;
  const controls = actor.auras.filter(aura => aura.kind === 'control');
  const modifiers = actor.auras.filter(aura => aura.kind !== 'control');
  const locks = Object.entries(actor.schoolLocks).filter(([, until]) => until > now);
  document.getElementById(`alive-${actor.id}`)!.textContent = actor.health > 0 ? '戰鬥可用' : '已倒下';
  document.getElementById(`state-${actor.id}`)!.innerHTML = `
    <div class="meter"><div class="meter-label"><span>生命 HEALTH</span><span>${actor.health} / ${definition.maxHealth}</span></div><div class="meter-track" role="meter" aria-label="${esc(actor.name)}生命" aria-valuenow="${actor.health}" aria-valuemin="0" aria-valuemax="${definition.maxHealth}"><div class="meter-fill" style="width:${actor.health / definition.maxHealth * 100}%"></div></div></div>
    <div class="meter resource"><div class="meter-label"><span>資源 RESOURCE</span><span>${actor.resource} / ${definition.maxResource}</span></div><div class="meter-track"><div class="meter-fill" style="width:${definition.maxResource ? actor.resource / definition.maxResource * 100 : 0}%"></div></div></div>
    <div class="cast"><div class="cast-label"><span>${cast ? esc(skillName(cast.skillId)) : '沒有讀條'}</span><span>${cast ? seconds(cast.endsAt - now) : 'READY'}</span></div><div class="meter-track"><div class="meter-fill" style="width:${cast ? Math.min(100, (now - cast.startedAt) / (cast.endsAt - cast.startedAt) * 100) : 0}%"></div></div></div>
    <div class="state-grid"><div class="state-box"><h3>控制 / CONTROL</h3><div class="tokens">${controls.map(aura => token(`${skillName(aura.skillId)} · ${aura.group} · ${seconds(aura.expiresAt - now)}`, 'control')).join('') || '<span class="empty">未受控制</span>'}</div></div>
    <div class="state-box"><h3>攻防效果 / MODIFIERS</h3><div class="tokens">${modifiers.map(aura => token(`${skillName(aura.skillId)} · ${aura.kind === 'attack' ? '攻擊' : '承傷'} ×${aura.multiplier} · ${seconds(aura.expiresAt - now)}`, 'buff')).join('') || '<span class="empty">沒有攻防效果</span>'}</div></div>
    <div class="state-box"><h3>控制遞減 / DR GROUP</h3><div class="tokens">${actor.dr.map(dr => token(`${dr.group} · 層級 ${dr.level} · 生效 ${dr.activeCount}${dr.resetAt === null ? '' : ` · 移除後 ${seconds(now - dr.resetAt)}`}`)).join('') || '<span class="empty">尚無控制紀錄</span>'}</div></div>
    <div class="state-box"><h3>公共冷卻 / 學派鎖定</h3><div class="tokens">${token(`GCD ${seconds(actor.gcdUntil - now)}`)}${locks.map(([school, until]) => token(`${school} · ${seconds(until - now)}`, 'control')).join('')}</div></div></div>`;
  for (const skill of PVP_LAB_SKILLS) {
    const remaining = Math.max(0, (actor.cooldowns[skill.id] ?? 0) - now);
    const category = skill.categoryId ? Math.max(0, (actor.categoryCooldowns[skill.categoryId] ?? 0) - now) : 0;
    const label = root.querySelector<HTMLElement>(`[data-cd="${actor.id}:${skill.id}"]`)!;
    label.textContent = remaining || category ? `${remaining ? `CD ${seconds(remaining)}` : ''}${category ? ` · 共用 ${seconds(category)}` : ''}` : '可嘗試施放';
    label.closest('button')!.classList.toggle('cooling', remaining > 0 || category > 0);
  }
}
const eventLabels: Record<string, string> = {
  'cast-started': '開始施放', 'cast-launched': '技能生效', 'cast-cancelled': '讀條取消', 'cast-failed': '施放失敗',
  damage: '造成傷害', death: '倒下', interrupted: '打斷成功 / 學派鎖定', 'interrupt-missed': '打斷落空',
  'aura-removed': '效果移除', 'control-applied': '控制生效', 'control-immune': '控制免疫', 'modifier-applied': '攻防效果生效',
};
function eventText(event: CombatEvent) {
  return `${actorName(event.actorId)}${event.targetId && event.targetId !== event.actorId ? ` → ${actorName(event.targetId)}` : ''} · ${eventLabels[event.type] ?? event.type}${event.skillId ? ` · ${skillName(event.skillId)}` : ''}${event.detail ? ` · ${event.detail}` : ''}`;
}
function syncDuelEnd(state = combat.snapshot()): boolean {
  if (!ended && state.actors.some(actor => actor.health <= 0)) {
    ended = true;
    const winner = state.actors.find(actor => actor.health > 0);
    setPaused(true, winner ? `${winner.name} 獲勝 · 對局結束` : '對局結束');
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-skill], [data-cancel], #toggle, #step-small, #step-large')) button.disabled = true;
  }
  return ended;
}
function render() {
  const state = combat.snapshot();
  syncDuelEnd(state);
  document.querySelector('#clock')!.textContent = seconds(state.now);
  state.actors.forEach(actor => renderActor(actor, state.now));
  if (state.events.length !== eventCount) {
    if (eventCount >= 0) {
      const fresh = state.events.slice(eventCount);
      for (const event of fresh.filter(item => item.type === 'damage')) {
        const panel = document.getElementById(`fighter-${event.targetId}`);
        if (panel) { panel.classList.remove('hit'); void panel.offsetWidth; panel.classList.add('hit'); }
      }
      if (fresh.some(item => item.type === 'damage')) tone('damage');
    }
    document.querySelector('#timeline')!.innerHTML = state.events.length ? state.events.slice(-150).reverse().map(event => `<li class="${esc(event.type)}"><time>${seconds(event.at)}</time><span>${esc(eventText(event))}</span></li>`).join('') : '<li><time>0.0s</time><span>對局已準備。選擇技能或開始時間。</span></li>';
    eventCount = state.events.length;
  }
}
root.addEventListener('click', event => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button');
  if (!button) return;
  if (button.dataset.actor && button.dataset.skill) act(button.dataset.actor, button.dataset.skill);
  else if (button.dataset.cancel) act(button.dataset.cancel);
});
document.querySelector('#toggle')!.addEventListener('click', () => setPaused(!paused));
for (const [id, amount] of [['step-small', 100], ['step-large', 1000]] as const) {
  document.getElementById(id)!.addEventListener('click', () => { setPaused(true); combat.advanceTo(combat.snapshot().now + amount); render(); });
}
document.querySelector('#reset')!.addEventListener('click', () => {
  setPaused(true); frameClock.reset(); combat = createPvpLabCombat(); eventCount = -1; ended = false;
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-skill], [data-cancel], #toggle, #step-small, #step-large')) button.disabled = false;
  for (const panel of root.querySelectorAll('.fighter')) panel.classList.remove('hit');
  for (const actor of PVP_LAB_ACTORS) { const element = document.getElementById(`feedback-${actor.id}`)!; element.textContent = '對局已重置，生命與資源恢復。'; element.classList.remove('rejected'); }
  render();
});
document.querySelector('#sound')!.addEventListener('click', () => { soundEnabled = !soundEnabled; updateSound(); tone('action'); });
window.addEventListener('keydown', event => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof HTMLElement && (event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)))) return;
  const key = event.key.toLowerCase();
  for (let side = 0; side < PVP_LAB_ACTORS.length; side++) {
    const index = keyRows[side].indexOf(key);
    if (index >= 0 && PVP_LAB_SKILLS[index]) { event.preventDefault(); act(PVP_LAB_ACTORS[side].id, PVP_LAB_SKILLS[index].id); return; }
    if (cancelKeys[side] === key) { event.preventDefault(); act(PVP_LAB_ACTORS[side].id); return; }
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !ended) setPaused(true, '分頁隱藏，已自動暫停'); });
window.addEventListener('blur', () => { if (!ended) setPaused(true, '視窗失焦，已自動暫停'); });
let lastRender = 0;
function frame(timestamp: number) {
  if (!paused) {
    const deltaMs = frameClock.tick(timestamp);
    if (deltaMs > 0) combat.advanceTo(combat.snapshot().now + deltaMs);
    // Terminal state is authoritative every frame, independent of the paint throttle.
    if (syncDuelEnd() || timestamp - lastRender >= 40) { render(); lastRender = timestamp; }
  }
  requestAnimationFrame(frame);
}
render(); requestAnimationFrame(frame);
