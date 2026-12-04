import type { HarborBattleView } from '../scenes/harbor/actors';
import { MILL_ATTACKS } from '../data/world/mill-attacks';
import { canUpgradeBriarBand, harborProgress, type HarborCharacter } from '../scenes/harbor/character-profile';

const copy = {
  zh: {
    title: '磨坊遭遇', walk: '前往水車磨坊', challenge: '挑戰荊背獸',
    retreat: '撤退', claim: '領取獎勵', retry: '重試領獎',
    gear: '打開裝備', back: '回練習庭準備再戰', recover: '回練習庭休整',
    enemy: '荊背獸', hp: '生命', level: '探索等級', xp: '經驗', wins: '勝場',
    damage: '技能命中', pet: '骷髏命中', received: '受到傷害', dodged: '已避開衝頂',
    warning: '荊背獸準備衝頂。用 WASD 或點地離開警示範圍。',
    outOfRange: '距離太遠，靠近荊背獸再出招。', missed: '未命中，出招時荊背獸已離開攻擊範圍。',
    cast: '出招', cooldown: '冷卻',
    victory: (xp: number) => `荊背獸已擊敗，可領取 ${xp} 經驗。`,
    firstVictory: (xp: number) => `荊背獸已擊敗，可領取 ${xp} 經驗與荊棘指環。`,
    claimed: (xp: number) => `已取得 ${xp} 經驗。`,
    firstClaim: (xp: number) => `已取得 ${xp} 經驗，荊棘指環可在裝備欄穿戴。`,
    failed: '獎勵尚未確認寫入。可重試同一場的結算。',
    defeat: '已落敗。回練習庭重新出發。',
    retreated: '已撤退。回練習庭重新出發。',
  },
  en: {
    title: 'Mill encounter', walk: 'Walk to the watermill', challenge: 'Challenge Briarback',
    retreat: 'Retreat', claim: 'Claim rewards', retry: 'Retry claim',
    gear: 'Open equipment', back: 'Return to yard for a rematch', recover: 'Recover in the yard',
    enemy: 'Briarback', hp: 'HP', level: 'Exploration level', xp: 'XP', wins: 'Wins',
    damage: 'Skill hit', pet: 'Skeleton hit', received: 'Damage taken', dodged: 'Dodged the charge',
    warning: 'Briarback is winding up. Use WASD or click outside the warning area.',
    outOfRange: 'Move closer to Briarback to attack.', missed: 'Briarback moved out of range before the hit.',
    cast: 'Casting', cooldown: 'Cooldown',
    victory: (xp: number) => `Briarback is down. Claim ${xp} XP.`,
    firstVictory: (xp: number) => `Briarback is down. Claim ${xp} XP and the Briar Band.`,
    claimed: (xp: number) => `Received ${xp} XP.`,
    firstClaim: (xp: number) => `Received ${xp} XP. The Briar Band is in Equipment.`,
    failed: 'The reward save has not been confirmed. Retry this encounter’s reward.',
    defeat: 'Defeated. Return to the yard to recover.',
    retreated: 'You retreated. Return to the yard to recover.',
  },
} as const;

export function wireHarborBattle(actions: {
  walk(): void;
  challenge(): void;
  skill(): void;
  retreat(): void;
  claim(): void;
  gear(): void;
  returnToYard(): void;
}) {
  const container = document.getElementById('mill-battle')!;
  const progress = document.getElementById('mill-progress')!;
  const player = document.getElementById('mill-player')!;
  const playerLabel = document.getElementById('mill-player-label')!;
  const playerMeter = document.getElementById('mill-player-hp') as HTMLMeterElement;
  const enemy = document.getElementById('mill-enemy')!;
  const enemyLabel = document.getElementById('mill-enemy-label')!;
  const enemyMeter = document.getElementById('mill-enemy-hp') as HTMLMeterElement;
  const hits = document.getElementById('mill-hits')!;
  const message = document.getElementById('mill-message')!;
  const timing = document.getElementById('mill-timing')!;

  function button(id: string, onClick: () => void) {
    const element = document.getElementById(id) as HTMLButtonElement;
    element.addEventListener('click', () => { if (!element.hidden && !element.disabled) onClick(); });
    return element;
  }
  const walk = button('mill-walk', actions.walk);
  const challenge = button('mill-challenge', actions.challenge);
  const skill = button('mill-skill', actions.skill);
  const retreat = button('mill-retreat', actions.retreat);
  const claim = button('mill-claim', actions.claim);
  const gear = button('mill-equip', actions.gear);
  const back = button('mill-return', actions.returnToYard);
  const skillName = skill.querySelector('span')!;

  function setText(element: HTMLElement, value: string) {
    if (element.textContent !== value) element.textContent = value;
  }

  return function renderBattle(
    view: HarborBattleView | undefined, hero: HarborCharacter | null,
    language: keyof typeof copy, busy: boolean, visible: boolean, claimFailed: boolean,
  ) {
    const matchesHero = Boolean(hero && view?.job && view.ownerId === hero.id);
    container.hidden = !visible || !matchesHero;
    if (container.hidden || !view || !hero) return;

    const t = copy[language];
    const ready = view.phase === 'ready';
    const fighting = view.phase === 'fighting';
    const victory = view.phase === 'victory';
    const claimed = victory && hero.wins > view.expectedWins;
    const first = view.expectedWins === 0;
    const state = harborProgress(hero.wins);
    container.setAttribute('aria-label', t.title);
    container.dataset.warning = String(fighting && view.warningMs > 0);
    setText(progress, `${t.level} ${state.level} · ${t.xp} ${state.xp} · ${t.wins} ${hero.wins}`);
    player.hidden = view.maxHp <= 0;
    playerMeter.max = view.maxHp || 1;
    playerMeter.value = view.playerHp;
    setText(playerLabel, `${t.hp} ${view.playerHp}/${view.maxHp}`);
    enemy.hidden = view.enemyMaxHp <= 0 || (ready && !view.near);
    enemyMeter.max = view.enemyMaxHp || 1;
    enemyMeter.value = view.enemyHp;
    setText(enemyLabel, `${t.enemy} ${view.enemyHp}/${view.enemyMaxHp}`);

    walk.hidden = !ready || view.near;
    challenge.hidden = !ready || !view.near;
    skill.hidden = retreat.hidden = !fighting;
    claim.hidden = !victory || claimed;
    gear.hidden = !claimed || (hero.ringEquipped && !canUpgradeBriarBand(hero));
    back.hidden = ready || fighting || (victory && !claimed);
    walk.disabled = challenge.disabled = retreat.disabled = claim.disabled = gear.disabled = back.disabled = busy;
    skill.disabled = busy || !view.inRange || view.cooldownMs > 0 || view.castMs > 0;
    setText(walk, t.walk);
    setText(challenge, t.challenge);
    setText(skillName, MILL_ATTACKS[hero.job].name[language]);
    setText(retreat, t.retreat);
    setText(claim, claimFailed ? t.retry : t.claim);
    setText(gear, t.gear);
    setText(back, victory ? t.back : t.recover);

    const hitDetails = [
      view.lastSkillDamage > 0 ? `${t.damage} ${view.lastSkillDamage}` : '',
      view.lastPetDamage > 0 ? `${t.pet} ${view.lastPetDamage}` : '',
      view.lastEnemyDamage > 0 ? `${t.received} ${view.lastEnemyDamage}` : '',
      view.dodged ? t.dodged : '',
    ].filter(Boolean).join(' · ');
    hits.hidden = !hitDetails;
    setText(hits, hitDetails);

    let feedback = '';
    if (victory) {
      const xp = harborProgress(view.expectedWins + 1).xp - harborProgress(view.expectedWins).xp;
      if (claimed) feedback = first && !hero.ringEquipped ? t.firstClaim(xp) : t.claimed(xp);
      else if (claimFailed) feedback = t.failed;
      else feedback = first ? t.firstVictory(xp) : t.victory(xp);
    } else if (view.phase === 'defeat') feedback = t.defeat;
    else if (view.phase === 'retreated') feedback = t.retreated;
    else if (fighting && view.warningMs > 0) feedback = t.warning;
    else if (fighting && view.missed) feedback = t.missed;
    else if (fighting && !view.inRange) feedback = t.outOfRange;
    message.hidden = !feedback;
    setText(message, feedback);

    const counter = view.castMs > 0 ? t.cast : t.cooldown;
    const remaining = view.castMs || view.cooldownMs;
    timing.hidden = !fighting || remaining <= 0;
    setText(timing, remaining > 0 ? `${counter} ${(remaining / 1000).toFixed(1)}s` : '');
  };
}
