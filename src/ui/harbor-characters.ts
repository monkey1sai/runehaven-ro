import type { HarborActors, HarborBattleView } from '../scenes/harbor/actors';
import { BRIAR_BAND, millPrimaryStat } from '../data/world/harbor-progression';
import { millCombatStats } from '../scenes/harbor/mill-combat';
import {
  activeHarborCharacter, canUpgradeBriarBand, createHarborCharacterStore, HARBOR_CHARACTER_NAME_LIMIT, HARBOR_CLASSES, HARBOR_JOBS,
  type HarborCharacter, type HarborGear, type HarborJob,
} from '../scenes/harbor/character-profile';
import { wireHarborBattle } from './harbor-battle';

const labels = {
  zh: {
    roster: '角色', choose: '選擇職業', equipment: '裝備', close: '返回遊戲',
    create: '建立並進入', enter: '進入遊戲', name: '角色名稱（選填）', active: '目前角色', saved: '已建立',
    new: '新角色', current: '已裝備', equip: '換上', offhand: '副手',
    swingRate: (agi: number, intervalMs: number) => `有效 AGI ${agi} · ${(intervalMs / 1000).toFixed(3)} 秒／擊`,
    ring: '荊棘指環', wearRing: '穿戴荊棘指環', removeRing: '取下荊棘指環',
    ringTier: (tier: number) => tier === 2 ? '二階' : '一階',
    ringEffect: (stat: string, bonus: number) => `穿戴時 ${stat} +${bonus}`,
    ringUpgrade: '將荊棘指環升至二階',
    ringUpgradeLocked: (wins: number) => `領取第 ${wins} 勝獎勵後可升階`,
    ringUpgradeDone: '已達最高階',
    action: '練習動作', swing: '練習揮擊', cast: '練習施法', hit: '練習受擊',
    previewControls: '或在畫面上右拖旋轉角色',
    loading: '正在載入角色…', saving: '正在儲存…',
    'model-error': '角色模型載入失敗，請重新選擇。',
    'unavailable': '目前無法存取本機角色檔。',
    'read-only': '請回到原試玩分頁。原分頁關閉後，可在此重新連線。',
    reconnect: '重新連線',
    'invalid-save': '本機角色檔無法讀取。',
    'unsupported-version': '此角色檔需要較新的遊戲版本。',
    'invalid-input': '請輸入最多 20 個字的角色名。',
    conflict: '角色檔目前由其他分頁使用，或已更新。請回到原分頁，或重新整理後再試。',
  },
  en: {
    roster: 'Characters', choose: 'Choose a class', equipment: 'Equipment', close: 'Return to game',
    create: 'Create and enter', enter: 'Enter game', name: 'Character name (optional)', active: 'Active character', saved: 'Created',
    new: 'New character', current: 'Equipped', equip: 'Equip', offhand: 'Off hand',
    swingRate: (agi: number, intervalMs: number) => `Effective AGI ${agi} · ${(intervalMs / 1000).toFixed(3)}s per hit`,
    ring: 'Briar Band', wearRing: 'Equip Briar Band', removeRing: 'Remove Briar Band',
    ringTier: (tier: number) => `Tier ${tier}`,
    ringEffect: (stat: string, bonus: number) => `${stat} +${bonus} while equipped`,
    ringUpgrade: 'Upgrade Briar Band to Tier 2',
    ringUpgradeLocked: (wins: number) => `Claim ${wins} victories to upgrade`,
    ringUpgradeDone: 'Maximum tier reached',
    action: 'Practice move', swing: 'Practice swing', cast: 'Practice cast', hit: 'Practice hit reaction',
    previewControls: 'or right-drag the character to turn',
    loading: 'Loading character…', saving: 'Saving…',
    'model-error': 'The character model could not load. Choose it again to retry.',
    'unavailable': 'Local character storage is unavailable.',
    'read-only': 'Return to the original game tab. After closing it, you can reconnect here.',
    reconnect: 'Reconnect',
    'invalid-save': 'The local character file could not be read.',
    'unsupported-version': 'This character file requires a newer version of the game.',
    'invalid-input': 'Use up to 20 characters for the name.',
    conflict: 'Another tab is using or has updated the character file. Return to that tab or reload to try again.',
  },
} as const;

const descriptions = {
  barbarian: { zh: '用戰斧近身猛攻。', en: 'Press the attack up close with a battle axe.' },
  paladin: { zh: '持劍盾迎擊，守護同伴。', en: 'Stand your ground with sword and shield.' },
  assassin: { zh: '以雙刃出手，快速切入。', en: 'Close the gap and strike with twin blades.' },
  necromancer: { zh: '藉法杖施術，召喚骸骨僕從。', en: 'Channel magic through a staff and summon a skeleton.' },
  druid: { zh: '持木杖引動自然之力。', en: 'Channel the wild through a wooden staff.' },
} satisfies Record<HarborJob, Record<'zh' | 'en', string>>;

type Language = keyof typeof labels;
type Label = Exclude<keyof typeof labels.zh, 'ringTier' | 'ringEffect' | 'ringUpgradeLocked' | 'swingRate'>;
type Panel = 'roster' | 'equipment' | null;
type ReadResult = Awaited<ReturnType<ReturnType<typeof createHarborCharacterStore>['read']>>;

const gearChoices: readonly HarborGear[] = ['primary', 'alternate'];
const worldKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Digit1']);

export function wireHarborCharacters(canvas: HTMLCanvasElement) {
  const find = <ElementType extends HTMLElement>(id: string) => document.getElementById(id) as ElementType;
  const layout = find<HTMLElement>('harbor-layout');
  const shell = layout.parentElement!;
  const worldControls = find<HTMLElement>('controls');
  const previewControls = find<HTMLElement>('preview-controls');
  const previewLabel = previewControls.querySelector('span')!;
  const drawer = find<HTMLElement>('character-drawer');
  const heading = find<HTMLElement>('drawer-title');
  const notice = find<HTMLOutputElement>('character-notice');
  const reconnect = find<HTMLButtonElement>('reconnect-character');
  const panelRoster = find<HTMLFormElement>('character-roster');
  const panelEquipment = find<HTMLElement>('character-equipment');
  const rosterButton = find<HTMLButtonElement>('show-roster');
  const equipmentButton = find<HTMLButtonElement>('show-equipment');
  const closeButton = find<HTMLButtonElement>('close-drawer');
  const nameField = find<HTMLInputElement>('character-name');
  const nameLabel = find<HTMLElement>('character-name-label');
  const confirmButton = find<HTMLButtonElement>('enter-character');
  const actionButton = find<HTMLButtonElement>('practice-action');
  const hitButton = find<HTMLButtonElement>('practice-hit');
  const actionLabel = actionButton.querySelector('span')!;
  const hitLabel = hitButton.querySelector('span')!;
  const identity = find<HTMLElement>('active-character');
  const description = find<HTMLElement>('class-description');
  const offhand = find<HTMLElement>('equipped-offhand');
  const ringEquipment = find<HTMLElement>('ring-equipment');
  const ring = find<HTMLButtonElement>('ring-toggle');
  const ringName = ring.querySelector('span')!;
  const ringState = ring.querySelector('small')!;
  const ringEffect = find<HTMLElement>('ring-effect');
  const ringUpgrade = find<HTMLButtonElement>('ring-upgrade');
  const training = find<HTMLElement>('character-practice');
  const chooseList = find<HTMLElement>('class-choices');
  const gearList = find<HTMLElement>('gear-choices');
  // HTML counts UTF-16 units; the roster enforces the same limit in Unicode characters.
  nameField.maxLength = HARBOR_CHARACTER_NAME_LIMIT * 2;
  const store = createHarborCharacterStore();
  let language: Language = 'zh';
  let panel: Panel = null;
  let selectedJob: HarborJob = HARBOR_JOBS[0];
  let actors: HarborActors | undefined;
  let result: ReadResult | undefined;
  let warning: Label | undefined;
  let changing = false;
  let loadingModel = false;
  let rendered: string | undefined;
  let previewRequest = 0;
  let checkingAccess = true;
  let accessGeneration = 0;
  let battle: HarborBattleView | undefined;
  let claimFailed = false;

  const active = () => result ? activeHarborCharacter(result.roster) : null;
  const inputBlocked = () => checkingAccess || result?.status === 'read-only';
  const selected = () => result?.roster.characters.find(character => character.job === selectedJob);
  const label = (key: Label) => labels[language][key];
  const storageBlocked = (status: ReadResult['status']) =>
    status === 'unavailable' || status === 'invalid-save' || status === 'unsupported-version' || status === 'read-only';
  const viewFor = (job: HarborJob, gear: HarborGear, preview: boolean) =>
    [job, gear, preview ? 'preview' : 'world'].join('/');
  const battleLocked = () => {
    const hero = active();
    if (!hero || battle?.ownerId !== hero.id) return false;
    return battle.phase === 'victory' ? hero.wins <= battle.expectedWins : battle.phase !== 'ready';
  };

  const showBattle = wireHarborBattle({
    walk() { actors?.walkToMill(); canvas.focus({ preventScroll: true }); },
    challenge() { actors?.challenge(); canvas.focus({ preventScroll: true }); },
    skill() { actors?.playAction(); canvas.focus({ preventScroll: true }); },
    retreat() { actors?.retreatBattle(); },
    claim() { void claimVictory(); },
    gear() { changePanel('equipment'); },
    returnToYard() { actors?.restartAtYard(); canvas.focus({ preventScroll: true }); },
  });

  function renderBattle() {
    const hero = active();
    const visible = Boolean(hero && !inputBlocked() && !panel && rendered === viewFor(hero.job, hero.gear, false));
    showBattle(battle, hero, language, changing || loadingModel, visible, claimFailed);
  }

  function syncFighter() {
    actors?.setFighter(inputBlocked() ? null : active());
  }

  function makeChoice(onClick: () => void, list: HTMLElement) {
    const button = document.createElement('button');
    const name = document.createElement('span');
    const detail = document.createElement('small');
    button.type = 'button';
    button.className = 'character-choice';
    button.append(name, detail);
    button.addEventListener('click', onClick);
    list.append(button);
    return { button, name, detail };
  }

  const jobChoices = HARBOR_JOBS.map(job => ({
    job,
    ...makeChoice(() => {
      if (selectedJob !== job) nameField.value = '';
      selectedJob = job;
      warning = undefined;
      render();
      void showCurrent();
    }, chooseList),
  }));
  const equipmentChoices = gearChoices.map(gear => {
    const choice = makeChoice(() => void equip(gear), gearList);
    const rate = document.createElement('small');
    choice.button.append(rate);
    return { gear, ...choice, rate };
  });

  function slotsText(character: HarborCharacter | undefined) {
    if (!character) return label('new');
    if (character.id === active()?.id) return label('active');
    return character.name || label('saved');
  }

  function acceptChange(next: ReadResult) {
    warning = next.status === 'ok' ? undefined : next.status;
    // A failed read cannot replace the last confirmed appearance with an empty roster.
    result = result && storageBlocked(next.status) && !next.roster.characters.length
      ? { ...next, roster: result.roster }
      : next;
    syncFighter();
    if (next.status === 'read-only') setPanel(null);
  }

  function render() {
    const hero = active();
    const saved = selected();
    const storageWarning = result && storageBlocked(result.status) ? result.status : undefined;
    const drawerOpen = panel !== null;
    const blocked = inputBlocked();
    const readOnly = storageWarning === 'read-only';
    const engaged = battleLocked();
    const locked = blocked || changing || !result || Boolean(storageWarning) || !actors || engaged;
    const expectedView = viewFor(selectedJob, saved?.gear ?? 'primary', true);
    const showRehearsal = Boolean(hero && !blocked && panel === 'equipment');
    const canRehearse = Boolean(showRehearsal && hero && !changing && !loadingModel && rendered === viewFor(hero.job, hero.gear, true));
    layout.dataset.drawer = drawerOpen ? 'open' : 'closed';
    shell.toggleAttribute('data-read-only', readOnly);
    shell.toggleAttribute('data-mill-locked', engaged);
    shell.toggleAttribute('data-in-encounter', Boolean(hero && battle?.ownerId === hero.id && battle.phase !== 'ready'));
    canvas.inert = blocked;
    worldControls.hidden = blocked || drawerOpen;
    previewControls.hidden = blocked || !drawerOpen;
    previewLabel.textContent = label('previewControls');
    canvas.setAttribute('aria-describedby', blocked ? 'character-notice' : drawerOpen ? 'preview-controls' : 'controls');
    panelRoster.hidden = panel !== 'roster';
    panelEquipment.hidden = panel !== 'equipment';
    drawer.hidden = !drawerOpen;
    heading.textContent = label(panel === 'equipment' ? 'equipment' : 'choose');
    rosterButton.textContent = label('roster');
    rosterButton.hidden = readOnly;
    rosterButton.disabled = blocked || engaged || changing || !result || !actors || (panel === 'roster' && !hero);
    rosterButton.setAttribute('aria-expanded', String(panel === 'roster'));
    equipmentButton.textContent = label('equipment');
    equipmentButton.hidden = readOnly;
    equipmentButton.disabled = blocked || engaged || !hero || changing || !actors;
    equipmentButton.setAttribute('aria-expanded', String(panel === 'equipment'));
    closeButton.textContent = label('close');
    closeButton.hidden = !hero;
    closeButton.disabled = changing;
    identity.textContent = hero ? hero.name : '';
    identity.hidden = !hero || readOnly;
    if (hero) identity.title = HARBOR_CLASSES[hero.job].name[language];

    for (const {job, button, name, detail} of jobChoices) {
      button.disabled = changing || !actors;
      button.setAttribute('aria-pressed', String(job === selectedJob));
      name.textContent = HARBOR_CLASSES[job].name[language];
      detail.textContent = slotsText(result?.roster.characters.find(character => character.job === job));
    }
    description.textContent = descriptions[selectedJob][language];
    nameLabel.textContent = label('name');
    nameField.parentElement!.hidden = Boolean(saved);
    nameField.disabled = locked;
    nameField.placeholder = HARBOR_CLASSES[selectedJob].name[language];
    confirmButton.textContent = label(saved ? 'enter' : 'create');
    confirmButton.disabled = locked || loadingModel || rendered !== expectedView;

    if (hero && panel === 'equipment') {
      const equipment = HARBOR_CLASSES[hero.job].equipment;
      for (const {gear, button, name, detail, rate} of equipmentChoices) {
        const equipped = gear === hero.gear;
        button.setAttribute('aria-disabled', String(locked || loadingModel || equipped));
        button.setAttribute('aria-pressed', String(equipped));
        name.textContent = equipment[gear][language];
        detail.textContent = label(equipped ? 'current' : 'equip');
        const { effectiveAgi, basicIntervalMs } = millCombatStats({ ...hero, gear });
        rate.textContent = labels[language].swingRate(effectiveAgi, basicIntervalMs);
      }
      const secondary = HARBOR_CLASSES[hero.job].offhand;
      offhand.hidden = !secondary;
      offhand.textContent = secondary ? `${label('offhand')} · ${secondary[language]}` : '';
    }
    ringEquipment.hidden = !hero?.ringTier;
    if (hero?.ringTier) {
      const canUpgrade = canUpgradeBriarBand(hero);
      ring.setAttribute('aria-disabled', String(locked || loadingModel));
      ring.setAttribute('aria-pressed', String(hero.ringEquipped));
      ring.setAttribute('aria-label', label(hero.ringEquipped ? 'removeRing' : 'wearRing'));
      ringName.textContent = `${label('ring')} · ${labels[language].ringTier(hero.ringTier)}`;
      ringState.textContent = label(hero.ringEquipped ? 'current' : 'equip');
      ringEffect.textContent = labels[language].ringEffect(
        millPrimaryStat(hero.job).toUpperCase(), hero.ringTier * BRIAR_BAND.primaryStatPerTier,
      );
      ringUpgrade.setAttribute('aria-disabled', String(locked || loadingModel || !canUpgrade));
      ringUpgrade.textContent = canUpgrade ? label('ringUpgrade') : hero.ringTier === 2
        ? label('ringUpgradeDone') : labels[language].ringUpgradeLocked(BRIAR_BAND.upgradeWins);
    }

    const action = hero?.job === 'barbarian' ? 'swing' : hero?.job === 'necromancer' ? 'cast' : 'action';
    actionLabel.textContent = label(action);
    hitLabel.textContent = label('hit');
    training.hidden = !showRehearsal;
    actionButton.setAttribute('aria-disabled', String(!canRehearse));
    hitButton.setAttribute('aria-disabled', String(!canRehearse));
    const problem = readOnly ? 'read-only' : warning ?? storageWarning;
    const message = problem ?? (changing ? 'saving' : loadingModel || !result ? 'loading' : undefined);
    notice.textContent = message ? label(message) : '';
    notice.dataset.kind = problem ? 'error' : 'status';
    notice.hidden = !message;
    renderBattle();
    reconnect.textContent = label('reconnect');
    reconnect.hidden = !readOnly;
    reconnect.disabled = checkingAccess;
  }

  async function show(job: HarborJob, gear: HarborGear, preview: boolean) {
    if (!actors) return false;
    const view = viewFor(job, gear, preview);
    if (view === rendered && !loadingModel) return true;
    const request = ++previewRequest;
    loadingModel = true;
    render();
    try {
      await actors.showHero(job, gear, preview);
      if (request !== previewRequest) return false;
      rendered = view;
      return true;
    } catch (error) {
      if (request === previewRequest) {
        rendered = undefined;
        warning = 'model-error';
        console.error('Harbor character could not be displayed', error);
      }
      return false;
    } finally {
      if (request === previewRequest) {
        loadingModel = false;
        render();
      }
    }
  }

  async function showCurrent() {
    if (panel === 'roster') return show(selectedJob, selected()?.gear ?? 'primary', true);
    const hero = active();
    return hero ? show(hero.job, hero.gear, panel === 'equipment') : false;
  }

  function setPanel(next: Panel) {
    panel = inputBlocked() ? null : next;
    actors?.setPanelOpen(inputBlocked() || panel !== null);
    render();
  }

  function changePanel(next: Panel) {
    if (inputBlocked() || battleLocked() || changing || (next === null && !active())) return;
    warning = undefined;
    if (next === 'roster') {
      selectedJob = active()?.job ?? selectedJob;
      nameField.value = '';
    }
    setPanel(next);
    if (next) heading.focus();
    else canvas.focus({ preventScroll: true });
    void showCurrent();
  }

  async function enter() {
    if (confirmButton.disabled) return;
    const saved = selected();
    const name = nameField.value.trim() || HARBOR_CLASSES[selectedJob].name[language];
    const access = accessGeneration;
    changing = true;
    warning = undefined;
    render();
    try {
      const changed = await (saved ? store.select(saved.id) : store.create(selectedJob, name));
      if (access !== accessGeneration) return;
      acceptChange(changed);
      if (changed.status !== 'ok') {
        await showCurrent();
        return;
      }
      setPanel(null);
      canvas.focus({ preventScroll: true });
      if (!await showCurrent() && access === accessGeneration) setPanel('roster');
    } finally {
      if (access === accessGeneration) {
        changing = false;
        render();
      }
    }
  }

  async function equip(gear: HarborGear) {
    const hero = active();
    if (panel !== 'equipment' || inputBlocked() || battleLocked() || !hero || !result || storageBlocked(result.status) || changing || loadingModel || hero.gear === gear) return;
    const access = accessGeneration;
    changing = true;
    warning = undefined;
    try {
      const shown = await show(hero.job, gear, true);
      if (access !== accessGeneration) return;
      if (!shown) {
        await showCurrent();
        return;
      }
      const changed = await store.equip(gear, hero.id);
      if (access !== accessGeneration) return;
      acceptChange(changed);
      await showCurrent();
    } finally {
      if (access === accessGeneration) {
        changing = false;
        render();
      }
    }
  }

  async function changeRing(upgrade: boolean) {
    const hero = active();
    const action = upgrade ? ringUpgrade : ring;
    if (!hero || panel !== 'equipment' || action.getAttribute('aria-disabled') === 'true' || ringEquipment.hidden) return;
    const access = accessGeneration;
    changing = true;
    warning = undefined;
    render();
    try {
      const next = await (upgrade ? store.upgradeRing(hero.id) : store.equipRing(hero.id, !hero.ringEquipped));
      if (access !== accessGeneration) return;
      if (next.status === 'unavailable') warning = next.status;
      else acceptChange(next);
    } finally {
      if (access === accessGeneration) {
        changing = false;
        render();
      }
    }
  }

  async function claimVictory() {
    const hero = active();
    const won = battle;
    if (inputBlocked() || changing || panel || won?.phase !== 'victory' ||
        !hero || hero.id !== won.ownerId || hero.wins > won.expectedWins) return;
    const access = accessGeneration;
    claimFailed = false;
    changing = true;
    render();
    try {
      const next = await store.claimVictory(won.ownerId, won.expectedWins);
      if (access !== accessGeneration) return;
      claimFailed = next.status !== 'ok';
      acceptChange(next);
    } finally {
      if (access === accessGeneration) {
        changing = false;
        render();
      }
    }
  }

  rosterButton.addEventListener('click', () => changePanel(panel === 'roster' ? null : 'roster'));
  equipmentButton.addEventListener('click', () => changePanel(panel === 'equipment' ? null : 'equipment'));
  closeButton.addEventListener('click', () => changePanel(null));
  ring.addEventListener('click', () => void changeRing(false));
  ringUpgrade.addEventListener('click', () => void changeRing(true));
  window.addEventListener('keydown', event => {
    if (!inputBlocked() || event.altKey || event.ctrlKey || event.metaKey || !worldKeys.has(event.code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel && !changing && active()) changePanel(null);
  });
  panelRoster.addEventListener('submit', event => {
    event.preventDefault();
    void enter();
  });
  nameField.addEventListener('input', () => {
    if (warning !== 'invalid-input') return;
    warning = undefined;
    render();
  });
  actionButton.addEventListener('click', () => { if (actionButton.getAttribute('aria-disabled') === 'false') actors?.playAction(); });
  hitButton.addEventListener('click', () => { if (hitButton.getAttribute('aria-disabled') === 'false') actors?.playHit(); });

  async function refreshAccess() {
    const access = ++accessGeneration;
    checkingAccess = true;
    syncFighter();
    setPanel(null);
    const initial = await store.read();
    if (access !== accessGeneration) return;
    checkingAccess = false;
    acceptChange(initial);
    selectedJob = active()?.job ?? selectedJob;
    setPanel(active() ? null : 'roster');
    if (panel && actors) heading.focus();
    void showCurrent();
  }

  reconnect.addEventListener('click', () => void refreshAccess());
  window.addEventListener('pagehide', () => {
    accessGeneration++;
    previewRequest++;
    checkingAccess = true;
    changing = false;
    claimFailed = false;
    loadingModel = false;
    rendered = undefined;
    syncFighter();
    setPanel(null);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) void refreshAccess();
  });
  void refreshAccess();

  return {
    connect(controls: HarborActors) {
      actors = controls;
      actors.watchBattle(next => {
        const changed = next.phase !== battle?.phase || next.job !== battle?.job || next.ownerId !== battle?.ownerId;
        battle = next;
        if (changed) {
          if (next.phase === 'ready') claimFailed = false;
          render();
        } else renderBattle();
      });
      syncFighter();
      actors.setPanelOpen(inputBlocked() || panel !== null);
      if (panel) heading.focus();
      render();
      if (result && !checkingAccess) void showCurrent();
    },
    setLanguage(next: Language) {
      language = next;
      render();
      if (active() && !panel && !inputBlocked()) canvas.focus({ preventScroll: true });
    },
  };
}
