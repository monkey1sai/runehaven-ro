import { MILL_ATTACKS } from '../data/world/mill-attacks';
import { HARBOR_CLASSES, HARBOR_JOBS, type HarborJob } from '../scenes/harbor/character-profile';
import type { ContinentHudState } from '../scenes/harbor/continent-adventure';
import { continentPortraits } from './continent-portraits';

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

interface ContinentControlActions {
  orbit(deltaX: number): void;
  tap(clientX: number, clientY: number): void;
  attack(): void;
  skill(): void;
  target(): void;
  equip?(): void | Promise<unknown>;
  claim?(): void | Promise<unknown>;
}

const touchDragThreshold = 8;
const stickDeadZone = 0.14;

export function continentStickDirection(x: number, y: number, radius: number) {
  const distance = Math.hypot(x, y);
  if (distance <= stickDeadZone * radius || radius <= 0) return { x: 0, z: 0 };
  const magnitude = Math.min(1, (distance / radius - stickDeadZone) / (1 - stickDeadZone));
  return { x: x * magnitude / distance, z: -y * magnitude / distance };
}

export function bindContinentControls(canvas: HTMLCanvasElement, actions: ContinentControlActions, signal?: AbortSignal) {
  const hud = document.querySelector<HTMLElement>('#continent-hud')!;
  const joystick = document.querySelector<HTMLDivElement>('#continent-joystick')!;
  const playerJob = document.querySelector<HTMLElement>('#continent-player-job')!;
  const level = document.querySelector<HTMLElement>('#continent-level')!;
  const playerLife = document.querySelector<HTMLElement>('#continent-player-life')!;
  const playerHp = document.querySelector<HTMLProgressElement>('#continent-player-hp')!;
  const xp = document.querySelector<HTMLProgressElement>('#continent-player-xp')!;
  const equipment = document.querySelector<HTMLElement>('#continent-equipment')!;
  const enemy = document.querySelector<HTMLElement>('#continent-enemy')!;
  const enemyName = document.querySelector<HTMLElement>('#continent-enemy-name')!;
  const enemyLife = document.querySelector<HTMLElement>('#continent-enemy-life')!;
  const enemyHp = document.querySelector<HTMLProgressElement>('#continent-enemy-hp')!;
  const notice = document.querySelector<HTMLOutputElement>('#continent-notice')!;
  const attack = document.querySelector<HTMLButtonElement>('#continent-attack')!;
  const skill = document.querySelector<HTMLButtonElement>('#continent-skill')!;
  const skillLabel = document.querySelector<HTMLElement>('#continent-skill-label')!;
  const target = document.querySelector<HTMLButtonElement>('#continent-target')!;
  const equip = document.querySelector<HTMLButtonElement>('#continent-equip')!;
  const equipLabel = document.querySelector<HTMLElement>('#continent-equip-label')!;
  const equipInterval = document.querySelector<HTMLElement>('#continent-equip-interval')!;
  const equipAgi = document.querySelector<HTMLElement>('#continent-equip-agi')!;
  const claim = document.querySelector<HTMLButtonElement>('#continent-claim')!;

  let mapOpen = false;
  let stick: { id: number; x: number; y: number; radius: number } | undefined;
  let direction = { x: 0, z: 0 };
  let touch: { id: number; x: number; y: number; lastX: number; dragged: boolean } | undefined;
  const input = { signal };
  const isMenuOpen = () => Boolean(document.querySelector('dialog[open]'));
  const blocked = () => mapOpen || isMenuOpen();

  function forgetStick() {
    stick = undefined;
    direction = { x: 0, z: 0 };
    joystick.style.removeProperty('--stick-x');
    joystick.style.removeProperty('--stick-y');
  }

  function reset() {
    if (stick && joystick.hasPointerCapture(stick.id)) joystick.releasePointerCapture(stick.id);
    if (touch && canvas.hasPointerCapture(touch.id)) canvas.releasePointerCapture(touch.id);
    forgetStick();
    touch = undefined;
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
    if (event.pointerType !== 'touch' || touch || blocked()) return;
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, dragged: false };
    canvas.setPointerCapture(event.pointerId);
  }, input);
  canvas.addEventListener('pointermove', event => {
    if (!touch || touch.id !== event.pointerId || blocked()) return;
    if (!touch.dragged && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < touchDragThreshold) return;
    touch.dragged = true;
    actions.orbit(event.clientX - touch.lastX);
    touch.lastX = event.clientX;
  }, input);
  canvas.addEventListener('pointerup', event => {
    if (!touch || touch.id !== event.pointerId) return;
    const gesture = touch;
    touch = undefined;
    if (!gesture.dragged && !blocked() &&
        Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < touchDragThreshold) {
      actions.tap(event.clientX, event.clientY);
    }
  }, input);
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, event => {
      if (touch?.id === event.pointerId) touch = undefined;
    }, input);
  }

  // Mobile browsers can follow a pointer gesture with a compatibility click.
  canvas.addEventListener('click', event => {
    const source = (event as PointerEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities;
    if ((event as PointerEvent).pointerType === 'touch' || source?.firesTouchEvents) {
      event.stopImmediatePropagation();
    }
  }, { ...input, capture: true });

  const buttons: [HTMLButtonElement, (() => void) | undefined][] = [
    [attack, actions.attack], [skill, actions.skill], [target, actions.target],
  ];
  for (const [button, action] of buttons) {
    button.addEventListener('click', event => {
      if (blocked()) return;
      action?.();
      if (event.detail > 0) canvas.focus({ preventScroll: true });
    }, input);
  }
  for (const [button, action] of [[claim, actions.claim], [equip, actions.equip]] as const) {
    button.addEventListener('click', async event => {
      if (blocked() || !action || button.hidden || button.disabled) return;
      button.disabled = true;
      try {
        await action();
      } catch {
        showText(notice, '操作失敗，請重試。');
      } finally {
        button.disabled = false;
        if (event.detail > 0) canvas.focus({ preventScroll: true });
      }
    }, input);
  }
  const shortcuts: Record<string, HTMLButtonElement> = { Digit1: attack, Digit2: skill, KeyR: target };
  window.addEventListener('keydown', event => {
    const button = shortcuts[event.code];
    if (!button || blocked() || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof HTMLElement && event.target.matches('input, select, textarea, [contenteditable]'))) return;
    event.preventDefault();
    button.click();
  }, input);
  document.querySelector('#continent-jobs')!.addEventListener('click', reset, input);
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
    draggingCamera: () => Boolean(touch?.dragged),
    isMenuOpen,
    setOverview(open: boolean) {
      mapOpen = open;
      hud.hidden = open;
      if (open) reset();
    },
    render(state: ContinentHudState) {
      hud.hidden = mapOpen;
      playerJob.textContent = HARBOR_CLASSES[state.job].name.zh;
      level.textContent = 'Lv. ' + state.level;
      playerLife.textContent = state.hp + ' / ' + state.maxHp;
      meter(playerHp, state.hp, state.maxHp);
      xp.hidden = state.xp === undefined || !(state.nextLevelXp && state.nextLevelXp > 0);
      if (!xp.hidden) meter(xp, state.xp!, state.nextLevelXp!);
      showText(equipment, state.equipped);
      enemy.hidden = !state.target;
      if (state.target) {
        enemyName.textContent = state.target.name;
        enemyLife.textContent = state.target.hp + ' / ' + state.target.maxHp;
        meter(enemyHp, state.target.hp, state.target.maxHp);
      }
      skillLabel.textContent = state.skillLabel;
      skill.disabled = state.skillReady === false;
      equip.hidden = !(state.canEquip && actions.equip && state.equipTarget && state.equipComparison);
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
