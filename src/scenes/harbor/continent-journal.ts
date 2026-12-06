import { CONTINENT_CONTRACTS } from '../../data/world/continent-contracts';
import { CONTINENT_ROADSIDE, MINE_RESCUE } from '../../data/world/continent-roadside';
import world from '../../data/world/world-blockout.json';
import { CONTINENT_DISCOVERIES } from './continent-discoveries';
import type { HarborJob } from './character-profile';
import type { GroundPoint } from './movement';
import '../../ui/continent-journal.css';

type Contract = (typeof CONTINENT_CONTRACTS)[number];
type Site = (typeof CONTINENT_DISCOVERIES)[number];
type Stage = 'accepted' | 'surveyed' | 'choice0' | 'choice1';
type JournalStorage = Pick<Storage, 'getItem' | 'setItem'>;
type Entry = Partial<Record<Contract['region'], Stage>>;
type Roadside = (typeof CONTINENT_ROADSIDE)[number];
type RoadProgress = { choice: 0 | 1; done: boolean; escort?: true };
type ViewPoint = { x: number; y: number };

const getSite = (id: string): Site => CONTINENT_DISCOVERIES.find(site => site.id === id)!;
const groundDistance = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const closeTo = (site: Site, point: GroundPoint) =>
  groundDistance(site, point) <= site.radiusM;
const roadsideRange = 8;
const stageOrder = { accepted: 1, surveyed: 2, choice0: 3, choice1: 3 } as const;
const chosen = (stage: Stage | undefined) => stage === 'choice0' ? 0 : stage === 'choice1' ? 1 : undefined;

function browserStorage() {
  try { return typeof window === 'undefined' ? undefined : window.localStorage; }
  catch { return undefined; }
}

export function createContinentJournal(job: HarborJob, storage: JournalStorage | undefined = browserStorage()) {
  const storageKey = 'runehaven:p1-journal:v1:' + job;
  function read(): Entry {
    const result: Entry = {};
    try {
      const raw: unknown = JSON.parse(storage?.getItem(storageKey) ?? '{}');
      if (typeof raw === 'object' && raw !== null) {
        for (const { region } of CONTINENT_CONTRACTS) {
          const stage = (raw as Record<string, unknown>)[region];
          if (typeof stage === 'string' && Object.hasOwn(stageOrder, stage)) result[region] = stage as Stage;
        }
      }
    } catch { /* Keep the current session playable with restricted storage. */ }
    return result;
  }

  let entries = read();
  function update(contract: Contract, point: GroundPoint, wins: number, choice?: 0 | 1) {
    const persisted = read();
    for (const { region } of CONTINENT_CONTRACTS) {
      const saved = persisted[region];
      const current = entries[region];
      if (saved && (!current || stageOrder[saved] >= stageOrder[current])) entries[region] = saved;
    }
    const stage = entries[contract.region];
    let next: Stage;
    if (!stage && choice === undefined && closeTo(getSite(contract.start), point)) next = 'accepted';
    else if (stage === 'accepted' && choice === undefined && closeTo(getSite(contract.end), point) &&
        (!contract.requiresWin || wins > 0)) next = 'surveyed';
    else if (stage === 'surveyed' && choice !== undefined && closeTo(getSite(contract.start), point)) {
      next = choice === 0 ? 'choice0' : 'choice1';
    } else return false;

    entries[contract.region] = next;
    try { storage?.setItem(storageKey, JSON.stringify(entries)); }
    catch { /* Keep the choice visible while browser storage is unavailable. */ }
    return true;
  }

  return { stage: (contract: Contract) => entries[contract.region], update };
}

export function createRoadsideJournal(job: HarborJob, storage: JournalStorage | undefined = browserStorage()) {
  const key = 'runehaven:p1-roadside:v1:' + job;
  const entries = new Map<string, RoadProgress>();
  function refresh() {
    try {
      const decoded: unknown = JSON.parse(storage?.getItem(key) ?? '{}');
      if (!decoded || typeof decoded !== 'object') return;
      for (const { id } of CONTINENT_ROADSIDE) {
        const entry = (decoded as Record<string, Partial<RoadProgress> | null>)[id];
        const current = entries.get(id);
        if ((entry?.choice === 0 || entry?.choice === 1) && typeof entry.done === 'boolean' &&
            (entry.done || (!current?.done && (!current?.escort || entry.escort)))) {
          const escort = id === MINE_RESCUE.id && entry.choice === 1 && entry.escort === true;
          entries.set(id, { choice: entry.choice, done: entry.done, ...(escort ? { escort: true } : {}) });
        }
      }
    } catch { /* Roadside progress remains available for the current session. */ }
  }
  refresh();
  function save(id: string, progress: RoadProgress) {
    entries.set(id, progress);
    try { storage?.setItem(key, JSON.stringify(Object.fromEntries(entries))); }
    catch { /* Roadside progress remains available for the current session. */ }
    return true;
  }
  return {
    at: (event: Roadside) => entries.get(event.id),
    mineRescue: () => entries.get(MINE_RESCUE.id),
    onEnemyClaimed(id: string) {
      if (id !== MINE_RESCUE.quarryId) return false;
      refresh();
      const current = entries.get(MINE_RESCUE.id);
      return current?.choice === 0 && !current.done && save(MINE_RESCUE.id, { choice: 0, done: true });
    },
    update(event: Roadside, position: GroundPoint, choice?: 0 | 1, worker?: GroundPoint) {
      refresh();
      const current = entries.get(event.id);
      if (current?.done) return false;
      if (!current) {
        if (choice === undefined || groundDistance(position, event.start) > roadsideRange) return false;
        return save(event.id, { choice, done: false });
      }
      if (choice !== undefined) return false;
      if (event.id === MINE_RESCUE.id) {
        if (current.choice === 0) return false;
        if (!current.escort) {
          if (groundDistance(position, MINE_RESCUE.worker) > roadsideRange) return false;
          return save(event.id, { choice: 1, done: false, escort: true });
        }
        if (!worker || groundDistance(worker, MINE_RESCUE.shelter) > roadsideRange ||
            groundDistance(position, MINE_RESCUE.shelter) > roadsideRange) return false;
        return save(event.id, { choice: 1, done: true, escort: true });
      }
      if (groundDistance(position, event.choices[current.choice].destination) > roadsideRange) return false;
      return save(event.id, { choice: current.choice, done: true });
    },
  };
}

export function moveRescueWorker(from: GroundPoint, player: GroundPoint, seconds: number,
  canTraverse: (from: GroundPoint, to: GroundPoint) => boolean): GroundPoint {
  const gap = groundDistance(from, player);
  if (gap < 2.3 || gap > 16) return from;
  const fraction = Math.min(4.4 * seconds, gap - 2.3) / gap;
  const next = { x: from.x + (player.x - from.x) * fraction, z: from.z + (player.z - from.z) * fraction };
  return canTraverse(from, next) ? next : from;
}

export function installContinentJournal(
  canvas: HTMLCanvasElement, job: HarborJob,
  waypoint: (point: GroundPoint, label: string) => boolean, signal: AbortSignal,
  project?: (point: GroundPoint) => ViewPoint | undefined,
) {
  const journal = createContinentJournal(job);
  const roadside = createRoadsideJournal(job);
  const ribbon = document.querySelector('.continent-ribbon-actions') ?? document.querySelector('main > header')!;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'continent-journal-toggle';
  toggle.textContent = '巡查';
  toggle.setAttribute('aria-haspopup', 'dialog');
  ribbon.append(toggle);

  const prompt = document.createElement('button');
  prompt.type = 'button';
  prompt.className = 'continent-journal-prompt';
  prompt.hidden = true;
  canvas.parentElement!.append(prompt);

  const roadMarkers = document.createElement('div');
  roadMarkers.className = 'continent-road-markers';
  roadMarkers.setAttribute('aria-hidden', 'true');
  const markers = Array.from({ length: 2 }, () => {
    const marker = document.createElement('span');
    marker.hidden = true;
    roadMarkers.append(marker);
    return marker;
  });
  canvas.parentElement!.append(roadMarkers);

  const panel = document.createElement('dialog');
  panel.className = 'continent-journal';
  panel.setAttribute('aria-labelledby', 'continent-journal-heading');
  panel.innerHTML = `
    <header><h2 id="continent-journal-heading">巡查手札</h2><button type="button" autofocus>關閉</button></header>
    <nav aria-label="巡查地區"></nav>
    <article>
      <p data-journal-contact></p><h3></h3><p data-journal-briefing></p>
      <p data-journal-task></p><div data-journal-actions></div>
      <p role="status"></p>
    </article>`;
  document.body.append(panel);
  const contact = panel.querySelector<HTMLElement>('[data-journal-contact]')!;
  const heading = panel.querySelector('h3')!;
  const briefing = panel.querySelector<HTMLElement>('[data-journal-briefing]')!;
  const task = panel.querySelector<HTMLElement>('[data-journal-task]')!;
  const actions = panel.querySelector<HTMLElement>('[data-journal-actions]')!;
  const notice = panel.querySelector<HTMLElement>('[role=status]')!;
  const nav = panel.querySelector('nav')!;
  const input = { signal };
  let contract: Contract = CONTINENT_CONTRACTS[0];
  let position: GroundPoint = { x: 0, z: 0 };
  let wins = 0;
  let overview = false;
  let nearby: Contract | undefined;
  let nearRoadEvent: Roadside | undefined;
  let activeEvent: Roadside | undefined;
  let rescueWorker: GroundPoint = MINE_RESCUE.worker;
  let roadsidePage = false;
  let opener: HTMLElement = toggle;

  const tabs = CONTINENT_CONTRACTS.map(entry => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = entry.label;
    button.addEventListener('click', () => {
      contract = entry;
      roadsidePage = false;
      render();
    }, input);
    nav.append(button);
    return { entry, button };
  });
  const roadsButton = document.createElement('button');
  roadsButton.type = 'button';
  roadsButton.textContent = '路上事件';
  roadsButton.addEventListener('click', () => {
    roadsidePage = true;
    activeEvent = nearRoadEvent;
    render();
  }, input);
  nav.append(roadsButton);

  function render() {
    for (const { entry, button } of tabs) {
      button.setAttribute('aria-pressed', String(!roadsidePage && entry === contract));
      button.textContent = entry.label + (chosen(journal.stage(entry)) === undefined ? '' : ' ✓');
    }
    roadsButton.setAttribute('aria-pressed', String(roadsidePage));

    const stage = journal.stage(contract);
    const start = getSite(contract.start);
    const end = getSite(contract.end);
    contact.textContent = contract.contact;
    heading.textContent = contract.title;
    briefing.textContent = contract.briefing;
    actions.replaceChildren();
    notice.textContent = '';

    function addAction(text: string, action: () => void) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.addEventListener('click', action, { once: true });
      actions.append(button);
    }
    function guide(site: GroundPoint & { label: string }) {
      addAction('前往' + site.label, () => {
        if (waypoint(site, site.label)) panel.close();
        else {
          render();
          notice.textContent = '目前無法規劃路線，請回到主路再試。';
          actions.querySelector('button')?.focus();
        }
      });
    }
    if (roadsidePage) {
      contact.textContent = '沿途記錄';
      if (!activeEvent) {
        heading.textContent = '路上事件';
        briefing.textContent = '沿著主路留意路標，走近便能查看現場。';
        task.textContent = '已完成 ' + CONTINENT_ROADSIDE.filter(entry => roadside.at(entry)?.done).length + '／' + CONTINENT_ROADSIDE.length;
        for (const event of CONTINENT_ROADSIDE) {
          if (!roadside.at(event)) continue;
          addAction(event.title, () => { activeEvent = event; render(); });
        }
        return;
      }
      const event = activeEvent;
      const progress = roadside.at(event);
      heading.textContent = event.title;
      briefing.textContent = event.clue;
      function advance(label: string, choice?: 0 | 1) {
        addAction(label, () => {
          if (roadside.update(event, position, choice, rescueWorker)) {
            render();
            (actions.querySelector('button') ?? roadsButton).focus();
          } else {
            render();
            notice.textContent = '請先走到路標旁。';
          }
        });
      }
      if (progress) {
        const branch = event.choices[progress.choice];
        const destination = roadPoint(event);
        if (progress.done) {
          task.textContent = branch.result;
          guide(destination);
        } else if (event.id === MINE_RESCUE.id && progress.choice === 0) {
          task.textContent = '擊敗石脊礦甲並領取戰利品，完成救援。';
          guide(destination);
        } else if (event.id === MINE_RESCUE.id && progress.escort &&
            groundDistance(destination, position) <= roadsideRange &&
            groundDistance(destination, rescueWorker) > roadsideRange) {
          task.textContent = '礦工還沒到避難棚。回到他身旁，讓他跟上。';
          guide({ ...rescueWorker, label: MINE_RESCUE.worker.label });
        } else {
          task.textContent = event.id === MINE_RESCUE.id && progress.escort
            ? '讓礦工跟在身後，慢慢走到避難棚。'
            : '前往' + destination.label + '確認。';
          if (groundDistance(destination, position) <= roadsideRange) {
            advance(event.id !== MINE_RESCUE.id ? '完成現場紀錄' : progress.escort ? '安置礦工' : '扶起礦工');
          } else guide(destination);
        }
      } else {
        task.textContent = '在路標旁挑一個方向查看。';
        if (groundDistance(event.start, position) <= roadsideRange) {
          advance(event.choices[0].label, 0);
          advance(event.choices[1].label, 1);
        } else guide({ ...event.start, label: event.title });
      }
      addAction('返回沿途記錄', () => { activeEvent = undefined; render(); });
      return;
    }
    function progress(label: string, choice?: 0 | 1) {
      addAction(label, () => {
        const updated = journal.update(contract, position, wins, choice);
        render();
        if (!updated) notice.textContent = '請先抵達地點並完成手札上的條件。';
        (actions.querySelector('button') ?? panel.querySelector('header button'))?.focus();
      });
    }

    const result = chosen(stage);
    if (result !== undefined) {
      const branch = contract.choices[result];
      briefing.textContent = branch.note;
      task.textContent = '已回報。' + branch.label;
      guide(getSite(branch.waypoint));
    } else if (stage === 'surveyed') {
      task.textContent = '調查完成。回到' + start.label + '交付報告，決定要標出的路線。';
      if (closeTo(start, position)) {
        progress(contract.choices[0].label, 0);
        progress(contract.choices[1].label, 1);
      } else guide(start);
    } else if (stage === 'accepted') {
      const needsWin = contract.requiresWin && wins <= 0;
      task.textContent = needsWin ? '先在磨坊附近打倒一隻怪物並領獎，再到' + end.label + '調查。'
        : '到' + end.label + '調查並記下現場情況。';
      if (needsWin) {
        const mill = world.landmarks.find(site => site.id === 'mill')!;
        guide(mill);
      } else if (closeTo(end, position)) {
        progress('記錄調查結果');
      } else guide(end);
    } else {
      task.textContent = '到' + start.label + '找' + contract.contact + '接下巡查。';
      if (closeTo(start, position)) progress('接下巡查');
      else guide(start);
    }
  }

  function open(from: HTMLElement) {
    if (overview || panel.open) return;
    opener = from;
    if (from === prompt) {
      roadsidePage = !!nearRoadEvent;
      activeEvent = nearRoadEvent;
      if (!roadsidePage && nearby) contract = nearby;
    }
    render();
    panel.showModal();
  }
  toggle.addEventListener('click', () => open(toggle), input);
  prompt.addEventListener('click', () => open(prompt), input);
  panel.querySelector('header button')!.addEventListener('click', () => panel.close(), input);
  panel.addEventListener('close', () => {
    (opener === prompt && prompt.hidden ? canvas : opener).focus({ preventScroll: true });
  }, input);
  signal.addEventListener('abort', () => {
    toggle.remove();
    prompt.remove();
    roadMarkers.remove();
    panel.remove();
  }, { once: true });

  function updatePrompt() { prompt.hidden = overview || (!nearby && !nearRoadEvent); }
  function roadPoint(event: Roadside): GroundPoint & { label: string } {
    const progress = roadside.at(event);
    if (event.id === MINE_RESCUE.id && progress?.escort) return MINE_RESCUE.shelter;
    return progress ? event.choices[progress.choice].destination : { ...event.start, label: event.title };
  }
  function updateMarkers() {
    const visible = overview || panel.open || !project ? [] : CONTINENT_ROADSIDE.flatMap(event => {
      const point = roadPoint(event);
      const distance = groundDistance(point, position);
      return distance < 68 ? [{ event, point, distance }] : [];
    }).sort((a, b) => a.distance - b.distance);
    let drawn = 0;
    for (const { event, point } of visible) {
      const screen = project?.(point);
      if (!screen) continue;
      const marker = markers[drawn++];
      const progress = roadside.at(event);
      let title = progress?.done ? '已巡查' : progress ? '調查點' : event.title;
      if (progress && event.id === MINE_RESCUE.id) {
        const outcomes = ['礦道救援 · 已擊退礦甲', '礦道救援 · 礦工已安置'];
        title = progress.done ? outcomes[progress.choice] : point.label;
      }
      if (marker.textContent !== title) marker.textContent = title;
      marker.classList.toggle('completed', !!progress?.done);
      marker.style.transform = 'translate(' + screen.x + 'px, ' + screen.y + 'px) translate(-50%, -100%)';
      marker.hidden = false;
      if (drawn === markers.length) break;
    }
    for (let index = drawn; index < markers.length; index++) markers[index].hidden = true;
  }

  return {
    update(point: GroundPoint, claimedWins: number) {
      position = point;
      wins = claimedWins;
      nearby = CONTINENT_CONTRACTS.find(entry => {
        const stage = journal.stage(entry);
        if (chosen(stage) !== undefined) return false;
        return stage === 'accepted' ? closeTo(getSite(entry.end), point) : closeTo(getSite(entry.start), point);
      });
      nearRoadEvent = CONTINENT_ROADSIDE.find(event => !roadside.at(event)?.done && groundDistance(roadPoint(event), point) <= roadsideRange);
      const text = nearRoadEvent ? '路上事件 · ' + nearRoadEvent.title : nearby ? '巡查 · ' + nearby.title : '';
      if (prompt.textContent !== text) prompt.textContent = text;
      updatePrompt();
    },
    updateMarkers,
    objective() {
      if (nearRoadEvent) return nearRoadEvent.title;
      const active = [contract, ...CONTINENT_CONTRACTS].find(entry => {
        const stage = journal.stage(entry);
        return stage === 'accepted' || stage === 'surveyed';
      });
      if (active) {
        if (journal.stage(active) === 'surveyed') return '回報' + active.contact;
        if (active.requiresWin && wins === 0) return '擊退磨坊野怪並領獎';
        return '調查' + getSite(active.end).label;
      }
      return nearby?.title;
    },
    onEnemyClaimed: roadside.onEnemyClaimed,
    updateRescueWorker(point: GroundPoint, seconds: number, canTraverse: (from: GroundPoint, to: GroundPoint) => boolean) {
      const progress = roadside.mineRescue();
      if (!progress?.escort) return { point: rescueWorker, walking: false };
      if (progress.done) return { point: MINE_RESCUE.shelter, walking: false };
      const next = moveRescueWorker(rescueWorker, point, seconds, canTraverse);
      const walking = next !== rescueWorker;
      rescueWorker = next;
      return { point: next, walking };
    },
    isOpen: () => panel.open,
    setOverview(next: boolean) {
      overview = next;
      toggle.disabled = next;
      if (next && panel.open) panel.close();
      updatePrompt();
      updateMarkers();
    },
  };
}
