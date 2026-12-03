import type { HarborActors } from '../scenes/harbor/actors';
import {
  activeHarborCharacter, createHarborCharacterStore, HARBOR_CHARACTER_NAME_LIMIT, HARBOR_CLASSES, HARBOR_JOBS,
  type HarborCharacter, type HarborGear, type HarborJob,
} from '../scenes/harbor/character-profile';

const labels = {
  zh: {
    roster: '角色', choose: '選擇職業', equipment: '裝備', close: '返回遊戲',
    create: '建立並進入', enter: '進入遊戲', name: '角色名稱（選填）', active: '目前角色', saved: '已建立',
    new: '新角色', current: '已裝備', equip: '換上', offhand: '副手',
    action: '練習動作', swing: '練習揮擊', cast: '練習施法', hit: '練習受擊',
    previewControls: '或在畫面上右拖旋轉角色',
    loading: '正在載入角色…', saving: '正在儲存…',
    'model-error': '角色模型載入失敗，請重新選擇。',
    'unavailable': '目前無法存取本機角色檔。',
    'read-only': '此分頁僅供檢視。請回到原試玩分頁操作。',
    'invalid-save': '本機角色檔無法讀取。',
    'unsupported-version': '此角色檔需要較新的遊戲版本。',
    'invalid-input': '請輸入最多 20 個字的角色名。',
    conflict: '角色檔目前由其他分頁使用，或已更新。請回到原分頁，或重新整理後再試。',
  },
  en: {
    roster: 'Characters', choose: 'Choose a class', equipment: 'Equipment', close: 'Return to game',
    create: 'Create and enter', enter: 'Enter game', name: 'Character name (optional)', active: 'Active character', saved: 'Created',
    new: 'New character', current: 'Equipped', equip: 'Equip', offhand: 'Off hand',
    action: 'Practice move', swing: 'Practice swing', cast: 'Practice cast', hit: 'Practice hit reaction',
    previewControls: 'or right-drag the character to turn',
    loading: 'Loading character…', saving: 'Saving…',
    'model-error': 'The character model could not load. Choose it again to retry.',
    'unavailable': 'Local character storage is unavailable.',
    'read-only': 'This tab is read-only. Return to the original game tab to play.',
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
type Label = keyof typeof labels.zh;
type Panel = 'roster' | 'equipment' | null;
type ReadResult = Awaited<ReturnType<ReturnType<typeof createHarborCharacterStore>['read']>>;

const gearChoices: readonly HarborGear[] = ['primary', 'alternate'];

export function wireHarborCharacters(canvas: HTMLCanvasElement) {
  const find = <ElementType extends HTMLElement>(id: string) => document.getElementById(id) as ElementType;
  const layout = find<HTMLElement>('harbor-layout');
  const worldControls = find<HTMLElement>('controls');
  const previewControls = find<HTMLElement>('preview-controls');
  const previewLabel = previewControls.querySelector('span')!;
  const drawer = find<HTMLElement>('character-drawer');
  const heading = find<HTMLElement>('drawer-title');
  const notice = find<HTMLOutputElement>('character-notice');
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

  const active = () => result ? activeHarborCharacter(result.roster) : null;
  const selected = () => result?.roster.characters.find(character => character.job === selectedJob);
  const label = (key: Label) => labels[language][key];
  const storageBlocked = (status: ReadResult['status']) =>
    status === 'unavailable' || status === 'invalid-save' || status === 'unsupported-version' || status === 'read-only';
  const viewFor = (job: HarborJob, gear: HarborGear, preview: boolean) =>
    [job, gear, preview ? 'preview' : 'world'].join('/');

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
  const equipmentChoices = gearChoices.map(gear => ({
    gear, ...makeChoice(() => void equip(gear), gearList),
  }));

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
  }

  function render() {
    const hero = active();
    const saved = selected();
    const storageWarning = result && storageBlocked(result.status) ? result.status : undefined;
    const drawerOpen = panel !== null;
    const locked = changing || !result || Boolean(storageWarning) || !actors;
    const expectedView = viewFor(selectedJob, saved?.gear ?? 'primary', true);
    const canRehearse = Boolean(hero && panel !== 'roster' && !changing && !loadingModel &&
      rendered === viewFor(hero.job, hero.gear, panel === 'equipment'));
    layout.dataset.drawer = drawerOpen ? 'open' : 'closed';
    worldControls.hidden = drawerOpen;
    previewControls.hidden = !drawerOpen;
    previewLabel.textContent = label('previewControls');
    canvas.setAttribute('aria-describedby', drawerOpen ? 'preview-controls' : 'controls');
    panelRoster.hidden = panel !== 'roster';
    panelEquipment.hidden = panel !== 'equipment';
    drawer.hidden = !drawerOpen;
    heading.textContent = label(panel === 'equipment' ? 'equipment' : 'choose');
    rosterButton.textContent = label('roster');
    rosterButton.disabled = changing || !result || !actors || (panel === 'roster' && !hero);
    rosterButton.setAttribute('aria-expanded', String(panel === 'roster'));
    equipmentButton.textContent = label('equipment');
    equipmentButton.disabled = !hero || changing || !actors;
    equipmentButton.setAttribute('aria-expanded', String(panel === 'equipment'));
    closeButton.textContent = label('close');
    closeButton.hidden = !hero;
    closeButton.disabled = changing;
    identity.textContent = hero ? hero.name : '';
    identity.hidden = !hero;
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

    if (hero) {
      const equipment = HARBOR_CLASSES[hero.job].equipment;
      for (const {gear, button, name, detail} of equipmentChoices) {
        const equipped = gear === hero.gear;
        button.disabled = locked || loadingModel || equipped;
        button.setAttribute('aria-pressed', String(equipped));
        name.textContent = equipment[gear][language];
        detail.textContent = label(equipped ? 'current' : 'equip');
      }
      const secondary = HARBOR_CLASSES[hero.job].offhand;
      offhand.hidden = !secondary;
      offhand.textContent = secondary ? `${label('offhand')} · ${secondary[language]}` : '';
    }

    const action = hero?.job === 'barbarian' ? 'swing' : hero?.job === 'necromancer' ? 'cast' : 'action';
    actionLabel.textContent = label(action);
    hitLabel.textContent = label('hit');
    if (drawerOpen) {
      actionButton.removeAttribute('aria-keyshortcuts');
      hitButton.removeAttribute('aria-keyshortcuts');
    } else {
      actionButton.setAttribute('aria-keyshortcuts', '1');
      hitButton.setAttribute('aria-keyshortcuts', '2');
    }
    training.hidden = !canRehearse;
    const problem = warning ?? storageWarning;
    const message = problem ?? (changing ? 'saving' : loadingModel || !result ? 'loading' : undefined);
    notice.textContent = message ? label(message) : '';
    notice.dataset.kind = problem ? 'error' : 'status';
    notice.hidden = !message;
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
    panel = next;
    actors?.setPanelOpen(next !== null);
    render();
  }

  function changePanel(next: Panel) {
    if (changing || (next === null && !active())) return;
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
    changing = true;
    warning = undefined;
    render();
    try {
      const changed = await (saved ? store.select(saved.id) : store.create(selectedJob, name));
      acceptChange(changed);
      if (changed.status !== 'ok') {
        await showCurrent();
        return;
      }
      setPanel(null);
      canvas.focus({ preventScroll: true });
      if (!await showCurrent()) setPanel('roster');
    } finally {
      changing = false;
      render();
    }
  }

  async function equip(gear: HarborGear) {
    const hero = active();
    if (!hero || !result || storageBlocked(result.status) || changing || loadingModel || hero.gear === gear) return;
    changing = true;
    warning = undefined;
    try {
      if (!await show(hero.job, gear, true)) {
        await showCurrent();
        return;
      }
      acceptChange(await store.equip(gear, hero.id));
      await showCurrent();
    } finally {
      changing = false;
      render();
    }
  }

  rosterButton.addEventListener('click', () => changePanel(panel === 'roster' ? null : 'roster'));
  equipmentButton.addEventListener('click', () => changePanel(panel === 'equipment' ? null : 'equipment'));
  closeButton.addEventListener('click', () => changePanel(null));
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
  actionButton.addEventListener('click', () => { actors?.playAction(); canvas.focus({ preventScroll: true }); });
  hitButton.addEventListener('click', () => { actors?.playHit(); canvas.focus({ preventScroll: true }); });

  void store.read().then(initial => {
    result = initial;
    selectedJob = active()?.job ?? selectedJob;
    warning = initial.status === 'ok' ? undefined : initial.status;
    const needsCharacter = !active();
    setPanel(needsCharacter ? 'roster' : null);
    if (needsCharacter && actors) heading.focus();
    void showCurrent();
  });

  return {
    connect(controls: HarborActors) {
      actors = controls;
      actors.setPanelOpen(panel !== null);
      if (panel) heading.focus();
      render();
      if (result) void showCurrent();
    },
    setLanguage(next: Language) {
      language = next;
      render();
    },
  };
}
