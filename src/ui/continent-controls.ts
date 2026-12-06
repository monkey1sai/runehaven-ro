import { MILL_ATTACKS } from '../data/world/mill-attacks';
import type { RoStatKey } from '../data/stats/types';
import { HARBOR_CLASSES, HARBOR_JOBS, type HarborJob } from '../scenes/harbor/character-profile';
import type { ContinentHudState } from '../scenes/harbor/continent-adventure';
import { continentPortraits } from './continent-portraits';
import { createContinentTouch } from './continent-touch';

const jobKey = 'runehaven.continent.active-job';

function selectedJob(value: string | null): HarborJob | undefined {
  return HARBOR_JOBS.find(job => job === value);
}

export function chooseContinentJob(signal?: AbortSignal): Promise<HarborJob> {
  const dialog = document.querySelector<HTMLDialogElement>('#continent-job-picker')!;
  const list = document.querySelector<HTMLDivElement>('#continent-job-list')!;
  const switchJob = document.querySelector<HTMLButtonElement>('#continent-jobs')!;
  const confirm = document.querySelector<HTMLButtonElement>('#continent-job-enter')!;
  const cancel = document.querySelector<HTMLButtonElement>('#continent-job-cancel')!;
  const title = document.querySelector<HTMLHeadingElement>('#continent-job-title')!;
  const url = new URL(location.href);
  const requested = selectedJob(url.searchParams.get('job'));
  let active = requested;
  try {
    active ??= selectedJob(localStorage.getItem(jobKey));
    if (requested) {
      localStorage.setItem(jobKey, requested);
      url.searchParams.delete('job');
      history.replaceState(history.state, '', url);
    }
  } catch {
    // The URL also carries the choice when the browser blocks local storage.
  }

  let current = active;
  let chosen: HarborJob = current ?? HARBOR_JOBS[0];
  const choices = HARBOR_JOBS.map(job => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.job = job;
    const portrait = document.createElement('img');
    portrait.className = 'continent-job-portrait';
    portrait.alt = '';
    portrait.width = 288;
    portrait.height = 360;
    portrait.src = continentPortraits[job];
    const name = document.createElement('strong');
    name.textContent = HARBOR_CLASSES[job].name.zh;
    const skill = document.createElement('small');
    skill.textContent = (MILL_ATTACKS[job].ranged ? '遠程' : '近戰') + ' · ' + MILL_ATTACKS[job].name.zh;
    button.append(portrait, name, skill);
    button.addEventListener('click', () => select(job), { signal });
    return button;
  });
  list.replaceChildren(...choices);

  function select(job: HarborJob) {
    chosen = job;
    for (const button of choices) {
      button.setAttribute('aria-pressed', String(button.dataset.job === job));
    }
  }

  function show() {
    select(current ?? HARBOR_JOBS[0]);
    title.textContent = current ? '更換職業' : '選擇職業';
    cancel.hidden = !current;
    confirm.textContent = current ? '以此職業出發' : '進入符文港';
    dialog.showModal();
    choices[HARBOR_JOBS.indexOf(chosen)].focus();
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const events = { signal };
    const abort = () => { dialog.close(); reject(signal?.reason); };
    signal?.addEventListener('abort', abort, { once: true });
    dialog.addEventListener('cancel', event => { if (!current) event.preventDefault(); }, events);
    cancel.addEventListener('click', () => dialog.close(), events);
    switchJob.addEventListener('click', show, events);
    confirm.addEventListener('click', () => {
      if (current && chosen !== current) {
        const next = new URL(location.href);
        next.searchParams.set('job', chosen);
        location.replace(next);
        return;
      }
      try {
        localStorage.setItem(jobKey, chosen);
      } catch {
        const next = new URL(location.href);
        next.searchParams.set('job', chosen);
        history.replaceState(history.state, '', next);
      }
      current = chosen;
      dialog.close();
      switchJob.hidden = false;
      signal?.removeEventListener('abort', abort);
      resolve(chosen);
    }, events);
    if (current) {
      switchJob.hidden = false;
      signal?.removeEventListener('abort', abort);
      resolve(current);
    } else {
      show();
    }
  });
}

interface ContinentControlActions<GearId extends string> {
  orbit(deltaX: number): void;
  zoom(factor: number): void;
  tap(clientX: number, clientY: number): void;
  attack(): void;
  skill(): void;
  target(): void;
  equip?(): void | Promise<unknown>;
  claim?(): void | Promise<unknown>;
  allocateStat?(id: RoStatKey): void | Promise<unknown>;
  learnSkill?(id: string): void | Promise<unknown>;
  selectSkill?(id: string): void | Promise<unknown>;
  castLearnedSkill?(): void;
  cycleSkill?(): void;
  practice?(): void;
  equipFieldGear?(id: GearId): void | Promise<unknown>;
  craftFieldGear?(id: GearId): void | Promise<unknown>;
}

interface GrowthTrack { level: number; xp: number; nextXp?: number }

export interface ContinentGrowthHud {
  base: GrowthTrack;
  job: GrowthTrack;
  statPoints: number;
  skillPoints: number;
  canEdit: boolean;
  inCombat?: boolean;
  secondaryReady?: boolean;
  canFlank?: boolean;
  secondaryHint?: string;
  resourceLabel?: string;
  practiceTarget?: string;
  notice?: string;
  stats: ReadonlyArray<{ id: RoStatKey; value: number; cost?: number }>;
  skills: ReadonlyArray<{
    id: string; name: string; description: string; unlockLevel: number; learned: boolean;
    canLearn: boolean; cost?: number; available?: boolean; active?: boolean; selected?: boolean;
  }>;
}

interface FieldGearHud<GearId extends string> {
  equipped: string;
  canChange: boolean;
  items: readonly {
    id: GearId; name: string; owned: boolean; equipped: boolean; comparison: string;
    materialName: string; materialCount: number; craftCost: number;
  }[];
}

const stickDeadZone = 0.14;

export function continentStickDirection(x: number, y: number, radius: number) {
  const distance = Math.hypot(x, y);
  if (distance <= stickDeadZone * radius || radius <= 0) return { x: 0, z: 0 };
  const magnitude = Math.min(1, (distance / radius - stickDeadZone) / (1 - stickDeadZone));
  return { x: x * magnitude / distance, z: -y * magnitude / distance };
}

export function bindContinentControls<GearId extends string>(canvas: HTMLCanvasElement, actions: ContinentControlActions<GearId>, signal?: AbortSignal) {
  const hud = document.querySelector<HTMLElement>('#continent-hud')!;
  const joystick = document.querySelector<HTMLDivElement>('#continent-joystick')!;
  const playerJob = document.querySelector<HTMLElement>('#continent-player-job')!;
  const portrait = document.querySelector<HTMLImageElement>('#continent-player-portrait')!;
  const level = document.querySelector<HTMLElement>('#continent-level')!;
  const playerLife = document.querySelector<HTMLElement>('#continent-player-life')!;
  const playerHp = document.querySelector<HTMLProgressElement>('#continent-player-hp')!;
  const xp = document.querySelector<HTMLProgressElement>('#continent-player-xp')!;
  const equipment = document.querySelector<HTMLElement>('#continent-equipment')!;
  const enemy = document.querySelector<HTMLElement>('#continent-enemy')!;
  const enemyName = document.querySelector<HTMLElement>('#continent-enemy-name')!;
  const enemyLife = document.querySelector<HTMLElement>('#continent-enemy-life')!;
  const enemyHp = document.querySelector<HTMLProgressElement>('#continent-enemy-hp')!;
  const enemyEffect = document.querySelector<HTMLElement>('#continent-enemy-effect')!;
  const notice = document.querySelector<HTMLOutputElement>('#continent-notice')!;
  const attack = document.querySelector<HTMLButtonElement>('#continent-attack')!;
  const skill = document.querySelector<HTMLButtonElement>('#continent-skill')!;
  const skillLabel = document.querySelector<HTMLElement>('#continent-skill-label')!;
  const primaryHint = document.querySelector<HTMLElement>('#continent-primary-hint')!;
  const practice = document.querySelector<HTMLButtonElement>('#continent-practice')!;
  const target = document.querySelector<HTMLButtonElement>('#continent-target')!;
  const equip = document.querySelector<HTMLButtonElement>('#continent-equip')!;
  const rewards = equip.parentElement!;
  const weapons = document.querySelector<HTMLElement>('#continent-weapons')!;
  const currentWeapon = document.querySelector<HTMLElement>('#continent-weapon-current')!;
  const equipLabel = document.querySelector<HTMLElement>('#continent-equip-label')!;
  const equipInterval = document.querySelector<HTMLElement>('#continent-equip-interval')!;
  const equipAgi = document.querySelector<HTMLElement>('#continent-equip-agi')!;
  const claim = document.querySelector<HTMLButtonElement>('#continent-claim')!;
  const learnedControls = document.querySelector<HTMLElement>('#continent-learned-controls')!;
  const cycleSkill = document.querySelector<HTMLButtonElement>('#continent-cycle-skill')!;
  const learnedSkill = document.querySelector<HTMLButtonElement>('#continent-learned-skill')!;
  const learnedSkillLabel = document.querySelector<HTMLElement>('#continent-learned-skill-label')!;
  const learnedSkillHint = document.querySelector<HTMLElement>('#continent-learned-skill-hint')!;
  const resource = document.querySelector<HTMLElement>('#continent-resource')!;
  const growth = bindContinentGrowth(actions, signal);

  let mapOpen = false;
  let stick: { id: number; x: number; y: number; radius: number } | undefined;
  let direction = { x: 0, z: 0 };
  const touch = createContinentTouch(actions);
  const input = { signal };
  const isMenuOpen = () => Boolean(document.querySelector('dialog[open]'));
  const blocked = () => mapOpen || isMenuOpen();
  let promoteWeapon = false;
  function placeWeaponButton() {
    const destination = promoteWeapon && !growth.dialog.open ? rewards : weapons;
    if (equip.parentElement !== destination) destination.append(equip);
  }
  growth.dialog.addEventListener('toggle', placeWeaponButton, input);

  function forgetStick() {
    stick = undefined;
    direction = { x: 0, z: 0 };
    joystick.style.removeProperty('--stick-x');
    joystick.style.removeProperty('--stick-y');
  }

  function reset() {
    if (stick && joystick.hasPointerCapture(stick.id)) joystick.releasePointerCapture(stick.id);
    for (const id of touch.reset()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    forgetStick();
  }

  function moveStick(event: PointerEvent) {
    if (!stick || stick.id !== event.pointerId) return;
    direction = continentStickDirection(event.clientX - stick.x, event.clientY - stick.y, stick.radius);
    joystick.style.setProperty('--stick-x', direction.x * stick.radius + 'px');
    joystick.style.setProperty('--stick-y', -direction.z * stick.radius + 'px');
  }

  joystick.addEventListener('pointerdown', event => {
    if (stick || blocked() || event.button !== 0) return;
    const rect = joystick.getBoundingClientRect();
    stick = {
      id: event.pointerId,
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      radius: rect.width / 3.4,
    };
    joystick.setPointerCapture(event.pointerId);
    moveStick(event);
  }, input);
  joystick.addEventListener('pointermove', moveStick, input);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    joystick.addEventListener(name, event => {
      if (stick?.id === event.pointerId) forgetStick();
    }, input);
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && !blocked() && touch.start(event.pointerId, event.clientX, event.clientY)) {
      canvas.setPointerCapture(event.pointerId);
    }
  }, input);
  canvas.addEventListener('pointermove', event => {
    if (!blocked()) touch.move(event.pointerId, event.clientX, event.clientY);
  }, input);
  canvas.addEventListener('pointerup', event => {
    touch.finish(event.pointerId, event.clientX, event.clientY, !blocked());
  }, input);
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, event => {
      touch.finish(event.pointerId, event.clientX, event.clientY, false);
    }, input);
  }

  // Mobile browsers can follow a pointer gesture with a compatibility click.
  canvas.addEventListener('click', event => {
    const source = (event as PointerEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities;
    if ((event as PointerEvent).pointerType === 'touch' || source?.firesTouchEvents) {
      event.stopImmediatePropagation();
    }
  }, { ...input, capture: true });

  function bindButton(button: HTMLButtonElement, activate: (byPointer: boolean) => void) {
    let pressed: number | undefined;
    let handled: number | undefined;
    button.addEventListener('pointerdown', event => {
      handled = undefined;
      if (event.pointerType === 'touch' && !event.isPrimary) pressed = event.pointerId;
    }, input);
    // Chrome may omit click for a second finger while the first holds the stick.
    button.addEventListener('pointerup', event => {
      if (pressed !== event.pointerId) return;
      pressed = undefined;
      const rect = button.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) return;
      handled = event.pointerId;
      activate(true);
    }, input);
    for (const name of ['pointercancel', 'lostpointercapture'] as const) {
      button.addEventListener(name, event => {
        if (pressed === event.pointerId) pressed = undefined;
      }, input);
    }
    button.addEventListener('click', event => {
      if (handled !== undefined && handled === (event as PointerEvent).pointerId) return;
      activate(event.detail > 0);
    }, input);
  }

  const buttons: [HTMLButtonElement, (() => void) | undefined][] = [
    [attack, actions.attack], [skill, actions.skill], [target, actions.target],
    [learnedSkill, actions.castLearnedSkill], [cycleSkill, actions.cycleSkill], [practice, actions.practice],
    [document.querySelector<HTMLButtonElement>('#continent-camera-near')!, () => actions.zoom(0.88)],
    [document.querySelector<HTMLButtonElement>('#continent-camera-far')!, () => actions.zoom(1 / 0.88)],
  ];
  for (const [button, action] of buttons) {
    bindButton(button, byPointer => {
      if (blocked() || button.hidden || button.disabled) return;
      action?.();
      if (byPointer) canvas.focus({ preventScroll: true });
    });
  }
  for (const [button, action] of [[claim, actions.claim], [equip, actions.equip]] as const) {
    bindButton(button, async byPointer => {
      const inGrowth = button === equip && growth.dialog.open && weapons.contains(equip);
      if ((!inGrowth && blocked()) || !action || button.hidden || button.disabled) return;
      button.disabled = true;
      try {
        if (inGrowth) await growth.perform(action, true);
        else await action();
      } catch {
        showText(notice, '操作失敗，請重試。');
      } finally {
        button.disabled = false;
        if (byPointer && !inGrowth) canvas.focus({ preventScroll: true });
      }
    });
  }
  const shortcuts: Record<string, HTMLButtonElement> = {
    Digit1: attack, Digit2: skill, Digit3: learnedSkill, Digit4: cycleSkill, KeyR: target,
  };
  window.addEventListener('keydown', event => {
    const button = shortcuts[event.code];
    if (!button || button.hidden || button.disabled || blocked() || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof HTMLElement && event.target.matches('input, select, textarea, [contenteditable]'))) return;
    event.preventDefault();
    button.click();
  }, input);
  document.addEventListener('beforetoggle', event => {
    if (event.target instanceof HTMLDialogElement) reset();
  }, { ...input, capture: true });
  window.addEventListener('blur', reset, input);
  document.addEventListener('visibilitychange', reset, input);
  signal?.addEventListener('abort', reset, { once: true });

  function showText(element: HTMLElement, content: string | undefined) {
    if (element.textContent !== (content ?? '')) element.textContent = content ?? '';
    element.hidden = !content;
  }

  function meter(element: HTMLProgressElement, value: number, max: number) {
    element.max = max;
    element.value = value;
  }

  return {
    movement: () => blocked() ? { x: 0, z: 0 } : direction,
    draggingCamera: touch.dragging,
    stickPointer: () => stick?.id,
    isMenuOpen,
    setOverview(open: boolean) {
      mapOpen = open;
      hud.hidden = open;
      if (open) { growth.dialog.close(); reset(); }
    },
    render(state: ContinentHudState & { growth?: ContinentGrowthHud; fieldGear?: FieldGearHud<GearId> }) {
      hud.hidden = mapOpen;
      hud.toggleAttribute('data-combat', !!state.growth?.inCombat);
      hud.toggleAttribute('data-receipt', !!state.showingReceipt);
      if (hud.dataset.job !== state.job) {
        hud.dataset.job = state.job;
        portrait.src = continentPortraits[state.job];
      }
      playerJob.textContent = HARBOR_CLASSES[state.job].name.zh;
      level.hidden = Boolean(state.growth);
      level.textContent = 'Lv. ' + state.level;
      playerLife.textContent = state.hp + ' / ' + state.maxHp;
      meter(playerHp, state.hp, state.maxHp);
      xp.hidden = Boolean(state.growth) || state.xp === undefined || !(state.nextLevelXp && state.nextLevelXp > 0);
      if (!xp.hidden) meter(xp, state.xp!, state.nextLevelXp!);
      showText(equipment, state.equipped);
      weapons.hidden = !state.equipped;
      showText(currentWeapon, state.equipped ? '目前武器 · ' + state.equipped : undefined);
      enemy.hidden = !state.target;
      if (state.target) {
        enemyName.textContent = state.target.name;
        enemyLife.textContent = state.target.hp + ' / ' + state.target.maxHp;
        meter(enemyHp, state.target.hp, state.target.maxHp);
        enemyEffect.toggleAttribute('data-windup', !!state.target.windup);
        showText(enemyEffect, [state.target.windup, state.target.effect].filter(Boolean).join(' · '));
      }
      skillLabel.textContent = state.skillLabel;
      skill.disabled = state.skillReady === false;
      showText(primaryHint, state.skillHint);
      growth.render(state.growth, state.fieldGear, state.notice);
      const selected = state.growth?.skills.find(entry => entry.learned && entry.active && entry.selected);
      learnedControls.hidden = learnedSkill.hidden = !selected || !actions.castLearnedSkill;
      const activeLearned = state.growth?.skills.filter(entry => entry.learned && entry.active).length ?? 0;
      cycleSkill.hidden = !state.growth?.inCombat || activeLearned < 2 || !actions.cycleSkill || learnedControls.hidden;
      learnedSkill.disabled = !(state.growth?.secondaryReady || state.growth?.canFlank);
      showText(practice, state.growth?.practiceTarget && actions.practice ? '前往試招 · ' + state.growth.practiceTarget : undefined);
      const learnedLabel = state.growth?.canFlank ? '繞背就位' : selected?.name ?? '';
      if (learnedSkillLabel.textContent !== learnedLabel) learnedSkillLabel.textContent = learnedLabel;
      showText(learnedSkillHint, state.growth?.secondaryHint);
      showText(resource, state.growth?.resourceLabel);
      equip.hidden = !(state.canEquip && actions.equip && state.equipTarget && state.equipComparison);
      promoteWeapon = !!state.promoteNewWeapon && !equip.hidden;
      placeWeaponButton();
      if (!equip.hidden && state.equipComparison) {
        showText(equipLabel, `換上${state.equipTarget}`);
        const { current, replacement } = state.equipComparison;
        const currentSeconds = (current.basicIntervalMs / 1000).toFixed(2);
        const replacementSeconds = (replacement.basicIntervalMs / 1000).toFixed(2);
        showText(equipInterval, currentSeconds !== replacementSeconds
          ? `普攻間隔 ${currentSeconds} → ${replacementSeconds} 秒` : undefined);
        showText(equipAgi, current.effectiveAgi !== replacement.effectiveAgi
          ? `敏捷 AGI ${current.effectiveAgi} → ${replacement.effectiveAgi}` : undefined);
      }
      claim.hidden = !state.canClaim || !actions.claim;
      showText(notice, state.notice);
    },
  };
}

const statNames: Record<RoStatKey, string> = {
  str: '力量 STR', agi: '敏捷 AGI', vit: '體質 VIT', int: '智力 INT', dex: '靈巧 DEX', luk: '幸運 LUK',
};

function bindContinentGrowth<GearId extends string>(actions: ContinentControlActions<GearId>, signal?: AbortSignal) {
  const dialog = document.querySelector<HTMLDialogElement>('#continent-growth')!;
  const toggle = document.querySelector<HTMLButtonElement>('#continent-growth-open')!;
  const close = document.querySelector<HTMLButtonElement>('#continent-growth-close')!;
  const meters = document.querySelector<HTMLElement>('#continent-growth-meters')!;
  const statList = document.querySelector<HTMLElement>('#continent-stat-list')!;
  const skillList = document.querySelector<HTMLElement>('#continent-skill-list')!;
  const fieldGearSection = document.querySelector<HTMLElement>('#continent-field-gear')!;
  const fieldGearEquipped = document.querySelector<HTMLElement>('#continent-field-gear-equipped')!;
  const fieldGearList = document.querySelector<HTMLElement>('#continent-field-gear-list')!;
  const statPoints = document.querySelector<HTMLElement>('#continent-stat-points')!;
  const skillPoints = document.querySelector<HTMLElement>('#continent-skill-points')!;
  const notice = document.querySelector<HTMLOutputElement>('#continent-growth-notice')!;
  const tracks = ([
    { key: 'base', label: '角色 Base' }, { key: 'job', label: '職業 Job' },
  ] as const).map(track => ({
    ...track,
    labelNode: document.querySelector<HTMLElement>('#continent-' + track.key + '-label')!,
    panelLabel: dialog.querySelector<HTMLElement>('#continent-growth-' + track.key)!,
    meter: document.querySelector<HTMLProgressElement>('#continent-' + track.key + '-xp')!,
  }));
  const events = { signal };
  let state: ContinentGrowthHud | undefined;
  let fieldGear: FieldGearHud<GearId> | undefined;
  let latestNotice: string | undefined;
  let actionNotice: string | undefined;
  let pending = false;
  let lastContent = '';
  toggle.addEventListener('click', () => {
    if (toggle.disabled || toggle.hidden || document.querySelector('dialog[open]')) return;
    dialog.scrollTop = 0;
    actionNotice = undefined;
    draw();
    dialog.showModal();
  }, events);
  close.addEventListener('click', () => dialog.close(), events);
  signal?.addEventListener('abort', () => dialog.close(), { once: true });

  async function perform(action: () => void | Promise<unknown>, canEdit = state?.canEdit) {
    if (pending || !dialog.open || !canEdit || state?.inCombat) return;
    const priorNotice = latestNotice;
    actionNotice = undefined;
    pending = true;
    draw();
    let failed = false;
    try {
      await action();
    } catch {
      failed = true;
    } finally {
      pending = false;
      actionNotice = failed ? '操作失敗，請重試。' : latestNotice !== priorNotice ? latestNotice : undefined;
      draw();
    }
  }

  function draw() {
    const current = state;
    if (!current) return;
    const content = JSON.stringify([current, fieldGear, actionNotice, pending]);
    if (lastContent === content) return;
    lastContent = content;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.growthAction;
    statPoints.textContent = `素質點 ${current.statPoints}`;
    skillPoints.textContent = `技能點 ${current.skillPoints}`;
    const message = actionNotice ?? current.notice;
    notice.textContent = message ?? '';
    notice.hidden = !message;
    fieldGearSection.hidden = !fieldGear;
    if (fieldGear) {
      fieldGearEquipped.textContent = '目前防具 · ' + fieldGear.equipped;
      fieldGearList.replaceChildren(...fieldGear.items.map(item => {
        const row = document.createElement('li');
        const name = document.createElement('strong');
        name.textContent = item.name;
        const comparison = document.createElement('p');
        comparison.textContent = item.comparison;
        const action = document.createElement('button');
        action.type = 'button';
        action.dataset.growthAction = 'field-gear-' + item.id;
        action.textContent = item.equipped ? '已穿戴' : item.owned ? '穿戴' : '製作';
        action.setAttribute('aria-label', action.textContent + ' ' + item.name);
        const handler = item.owned ? actions.equipFieldGear : actions.craftFieldGear;
        action.disabled = pending || !fieldGear?.canChange || item.equipped || !handler ||
          (!item.owned && item.materialCount < item.craftCost);
        action.addEventListener('click', () => {
          if (handler) void perform(() => handler(item.id), fieldGear?.canChange);
        });
        row.append(name, action, comparison);
        if (!item.owned) {
          const cost = document.createElement('small');
          cost.textContent = `${item.materialName} ${item.materialCount}／${item.craftCost}`;
          row.append(cost);
        }
        return row;
      }));
    }
    const blocked = pending || !current.canEdit;
    statList.replaceChildren(...current.stats.map(stat => {
      const name = statNames[stat.id];
      const row = document.createElement('div');
      const value = document.createElement('span');
      value.textContent = `${name} ${stat.value}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.growthAction = 'stat-' + stat.id;
      button.textContent = stat.cost === undefined ? '已滿' : `+1 · ${stat.cost} 點`;
      button.setAttribute('aria-label', '提升' + name + '，' + button.textContent);
      button.disabled = blocked || stat.cost === undefined || stat.cost > current.statPoints || !actions.allocateStat;
      button.addEventListener('click', () => void perform(() => actions.allocateStat!(stat.id)));
      row.append(value, button);
      return row;
    }));
    skillList.replaceChildren(...current.skills.map(entry => {
      const row = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = entry.name;
      const description = document.createElement('p');
      description.textContent = entry.description;
      const action = document.createElement('button');
      action.type = 'button';
      action.dataset.growthAction = 'skill-' + entry.id;
      const canSlot = entry.active && actions.selectSkill;
      action.textContent = entry.learned
        ? entry.selected ? '已裝入 3' : canSlot ? '裝入 3' : '已學會'
        : entry.available === false ? '尚未開放' : entry.cost === undefined ? '學習' : `學習 · ${entry.cost} 點`;
      action.setAttribute('aria-label', action.textContent + ' ' + entry.name);
      action.disabled = blocked || (entry.learned
        ? !canSlot || !!entry.selected
        : entry.available === false || !entry.canLearn || !actions.learnSkill);
      action.addEventListener('click', () => void perform(() =>
        entry.learned ? actions.selectSkill!(entry.id) : actions.learnSkill!(entry.id)));
      row.append(name, action, description);
      if (!entry.learned && entry.available !== false && entry.unlockLevel > current.job.level) {
        const requirement = document.createElement('small');
        requirement.textContent = `職業 Job Lv. ${entry.unlockLevel} 可學`;
        row.append(requirement);
      }
      return row;
    }));
    if (focused && dialog.open) {
      const match = [...dialog.querySelectorAll<HTMLButtonElement>('button[data-growth-action]')]
        .find(button => button.dataset.growthAction === focused && !button.disabled);
      (match ?? close).focus({ preventScroll: true });
    }
  }

  return {
    dialog,
    perform,
    render(next: ContinentGrowthHud | undefined, gear?: FieldGearHud<GearId>, gameNotice?: string) {
      state = next;
      fieldGear = gear;
      latestNotice = gameNotice;
      meters.hidden = toggle.hidden = !next;
      toggle.disabled = !!next?.inCombat;
      if ((!next || next.inCombat) && dialog.open) dialog.close();
      if (!next) return;
      for (const { key, label, labelNode, panelLabel, meter } of tracks) {
        const { level, xp, nextXp } = next[key];
        const text = label + ' Lv. ' + level + (nextXp === undefined ? ' · 上限' : ` · ${xp}/${nextXp}`);
        if (labelNode.textContent !== text) labelNode.textContent = text;
        if (panelLabel.textContent !== text) panelLabel.textContent = text;
        meter.hidden = nextXp === undefined;
        if (nextXp !== undefined) {
          if (meter.max !== nextXp) meter.max = nextXp;
          if (meter.value !== xp) meter.value = xp;
          const label = xp + ' / ' + nextXp + ' 經驗';
          if (meter.getAttribute('aria-valuetext') !== label) meter.setAttribute('aria-valuetext', label);
        }
      }
      if (dialog.open) draw();
    },
  };
}
