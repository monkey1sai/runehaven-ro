import type { ClassJob } from '../../systems/classes/profile';
import { BRIAR_BAND } from '../../data/world/harbor-progression';

export type HarborJob = ClassJob;
export type HarborGear = 'primary' | 'alternate';
type LocalizedText = { zh: string; en: string };

export const HARBOR_CLASSES: Readonly<Record<HarborJob, {
  name: LocalizedText;
  equipment: Readonly<Record<HarborGear, LocalizedText>>;
  offhand?: LocalizedText;
}>> = {
  barbarian: {
    name: { zh: '野蠻人', en: 'Barbarian' },
    equipment: {
      primary: { zh: '鐵脊戰斧', en: 'Ironspine Axe' },
      alternate: { zh: '餘燼破斧', en: 'Embercleaver' },
    },
  },
  paladin: {
    name: { zh: '聖騎士', en: 'Paladin' },
    equipment: {
      primary: { zh: '港衛長劍', en: 'Harborsteel Sword' },
      alternate: { zh: '晨光權槌', en: 'Dawnward Mace' },
    },
    offhand: { zh: '紋章盾', en: 'Crest Shield' },
  },
  assassin: {
    name: { zh: '刺客', en: 'Assassin' },
    equipment: {
      primary: { zh: '暗潮短匕', en: 'Undertow Dagger' },
      alternate: { zh: '赤紋彎刃', en: 'Redwake Kris' },
    },
    offhand: { zh: '副手短匕', en: 'Parrying dagger' },
  },
  necromancer: {
    name: { zh: '死靈法師', en: 'Necromancer' },
    equipment: {
      primary: { zh: '霜骨法杖', en: 'Frostbone Staff' },
      alternate: { zh: '魂燈法杖', en: 'Soul Lantern Staff' },
    },
  },
  druid: {
    name: { zh: '德魯伊', en: 'Druid' },
    equipment: {
      primary: { zh: '山梣枝杖', en: 'Ashwood Staff' },
      alternate: { zh: '萌芽長杖', en: 'Springbloom Staff' },
    },
  },
};
export const HARBOR_JOBS = Object.keys(HARBOR_CLASSES) as readonly HarborJob[];
export const HARBOR_ROSTER_KEY = 'runehaven.harbor.roster';
export const HARBOR_CHARACTER_NAME_LIMIT = 20;
const XP_PER_VICTORY = 100;
const MAX_VICTORIES = Math.floor(Number.MAX_SAFE_INTEGER / XP_PER_VICTORY);

export interface HarborCharacter {
  readonly id: string;
  readonly job: HarborJob;
  readonly name: string;
  readonly gear: HarborGear;
  readonly wins: number;
  readonly ringTier: 0 | 1 | 2;
  readonly ringEquipped: boolean;
}

export interface HarborRoster {
  readonly version: 3;
  readonly activeId: string | null;
  readonly characters: readonly HarborCharacter[];
}

type RosterStatus = 'ok' | 'read-only' | 'unavailable' | 'invalid-save' | 'unsupported-version' | 'invalid-input' | 'conflict';
export type HarborRosterResult = { status: RosterStatus; roster: HarborRoster };

export function activeHarborCharacter(roster: HarborRoster): HarborCharacter | null {
  return roster.characters.find(character => character.id === roster.activeId) ?? null;
}

export function harborProgress(wins: number) {
  return { xp: wins * XP_PER_VICTORY, level: wins >= 3 ? 3 : wins === 0 ? 1 : 2, ringUnlocked: wins > 0 };
}

export function canUpgradeBriarBand(character: Pick<HarborCharacter, 'wins' | 'ringTier'>) {
  return character.ringTier === 1 && character.wins >= BRIAR_BAND.upgradeWins;
}

const emptyRoster = (): HarborRoster => ({ version: 3, activeId: null, characters: [] });
const result = (status: RosterStatus, roster = emptyRoster()): HarborRosterResult => ({ status, roster });
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
const isJob = (value: unknown): value is HarborJob => typeof value === 'string' && Object.hasOwn(HARBOR_CLASSES, value);
const isGear = (value: unknown): value is HarborGear => value === 'primary' || value === 'alternate';

function normalizeName(value: unknown): string | null {
  if (typeof value !== 'string' || /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(value)) return null;
  const name = value.trim().normalize('NFC');
  return name && [...name].length <= HARBOR_CHARACTER_NAME_LIMIT ? name : null;
}

function isVictoryCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_VICTORIES;
}

function readCharacter(value: unknown, version: 1 | 2 | 3): HarborCharacter | null {
  const fieldCount = version === 1 ? 4 : version === 2 ? 6 : 7;
  if (!isObject(value) || Object.keys(value).length !== fieldCount ||
      !isJob(value.job) || value.id !== value.job || typeof value.name !== 'string' ||
      normalizeName(value.name) !== value.name || !isGear(value.gear)) return null;

  const wins = version === 1 ? 0 : value.wins;
  const ringEquipped = version === 1 ? false : value.ringEquipped;
  if (!isVictoryCount(wins) || typeof ringEquipped !== 'boolean') return null;
  const ringTier = version === 3 ? value.ringTier : wins > 0 ? 1 : 0;
  if (ringTier !== 0 && ringTier !== 1 && ringTier !== 2) return null;
  if ((ringTier === 0) !== (wins === 0) || (ringTier === 0 && ringEquipped) ||
      (ringTier === 2 && wins < BRIAR_BAND.upgradeWins)) return null;
  return { id: value.job, job: value.job, name: value.name, gear: value.gear, wins, ringTier, ringEquipped };
}

function readRoster(raw: unknown): HarborRosterResult {
  if (raw === undefined) return result('ok');
  if (!isObject(raw) || typeof raw.version !== 'number' || !Number.isInteger(raw.version)) return result('invalid-save');
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3) return result('unsupported-version');
  const { activeId, version } = raw;
  if (Object.keys(raw).length !== 3 || !Array.isArray(raw.characters) || raw.characters.length > HARBOR_JOBS.length) {
    return result('invalid-save');
  }
  // Upgrade the payload in memory. The next successful change commits it in the existing IndexedDB transaction.
  const characters = Array.from(raw.characters, (character: unknown) => readCharacter(character, version));
  if (!characters.every(character => character !== null) ||
      new Set(characters.map(character => character.id)).size !== characters.length ||
      (characters.length ? !characters.some(character => character.id === activeId) : activeId !== null)) {
    return result('invalid-save');
  }
  return result('ok', { version: 3, activeId: activeId as string | null, characters });
}

// Keep reads and writes in one native IndexedDB transaction so an opened view cannot write a stale envelope.
type RosterAccess = (
  visit: (current: unknown) => { result: HarborRosterResult; next?: HarborRoster },
  writer?: AbortSignal,
) => Promise<HarborRosterResult>;

function openRoster(key: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(key, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('roster');
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Roster database blocked'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result);
  });
}

const indexedRoster = (key: string): RosterAccess => async (visit, writer) => {
  const db = await openRoster(key);
  try {
    if (writer?.aborted) throw new Error('Roster writer released');
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('roster', writer ? 'readwrite' : 'readonly');
      const store = tx.objectStore('roster');
      const request = store.get('save');
      let outcome: HarborRosterResult;
      const abort = () => {
        try { tx.abort(); } catch { /* The transaction has already reached a terminal state. */ }
      };
      const finish = () => writer?.removeEventListener('abort', abort);
      writer?.addEventListener('abort', abort, { once: true });
      request.onsuccess = () => {
        try {
          const change = visit(request.result);
          outcome = change.result;
          if (change.next !== undefined) store.put(change.next, 'save');
        } catch { abort(); }
      };
      tx.oncomplete = () => { finish(); resolve(outcome); };
      tx.onabort = () => { finish(); reject(tx.error ?? new Error('Roster transaction aborted')); };
    });
  } finally {
    db.close();
  }
};

function unavailable(error: unknown, previous?: HarborRoster): HarborRosterResult {
  const status = error instanceof DOMException && error.name === 'VersionError' ? 'unsupported-version' : 'unavailable';
  return result(status, previous);
}

export function createHarborCharacterStore(access?: RosterAccess, key = HARBOR_ROSTER_KEY) {
  const accessRoster = access ?? indexedRoster(key);
  let lifetime = new AbortController();
  let writer: Promise<AbortSignal | null> | undefined;
  let writerFinished: Promise<void> | undefined;
  let closed = false;

  function claimWriter(): Promise<AbortSignal | null> {
    const signal = lifetime.signal;
    if (writer) return writer;
    if (closed || !globalThis.navigator?.locks) return Promise.resolve(null);
    writer = new Promise(resolve => {
      writerFinished = navigator.locks.request<void>(key, { ifAvailable: true }, async lock => {
        if (!lock || signal.aborted) { resolve(null); return; }
        await new Promise<void>(release => {
          signal.addEventListener('abort', () => release(), { once: true });
          resolve(signal);
        });
      }).catch(() => resolve(null));
    });
    const attempt = writer;
    void attempt.then(signal => { if (!signal && writer === attempt) writer = undefined; });
    return attempt;
  }

  function releaseWriter() {
    const released = writerFinished;
    lifetime.abort();
    lifetime = new AbortController();
    writer = undefined;
    writerFinished = undefined;
    return released;
  }

  globalThis.addEventListener?.('pagehide', releaseWriter);

  async function read(): Promise<HarborRosterResult> {
    const lease = await claimWriter();
    try {
      const current = await accessRoster(raw => ({ result: readRoster(raw) }));
      return lease && !lease.aborted ? current : result('read-only', current.roster);
    } catch (error) {
      return lease && !lease.aborted ? unavailable(error) : result('read-only');
    }
  }

  async function mutate(update: (roster: HarborRoster) => HarborRosterResult): Promise<HarborRosterResult> {
    let previous: HarborRoster | undefined;
    try {
      const lease = await claimWriter();
      return await accessRoster(raw => {
        const current = readRoster(raw);
        if (!lease || lease.aborted) return { result: result('read-only', current.roster) };
        if (current.status !== 'ok') return { result: current };
        previous = current.roster;
        const changed = update(current.roster);
        return changed.status === 'ok' && changed.roster !== current.roster
          ? { result: changed, next: changed.roster }
          : { result: changed };
      }, lease ?? undefined);
    } catch (error) { return unavailable(error, previous); }
  }

  function updateActive(expectedActiveId: string, update: (active: HarborCharacter) => HarborCharacter | 'invalid-input' | 'conflict') {
    return mutate(roster => {
      const active = activeHarborCharacter(roster);
      if (!active) return result('invalid-input', roster);
      if (active.id !== expectedActiveId) return result('conflict', roster);
      const changed = update(active);
      if (typeof changed === 'string') return result(changed, roster);
      if (changed === active) return result('ok', roster);
      const characters = roster.characters.map(character => character.id === active.id ? changed : character);
      return result('ok', { ...roster, characters });
    });
  }

  return {
    read,
    async close() {
      closed = true;
      const released = releaseWriter();
      globalThis.removeEventListener?.('pagehide', releaseWriter);
      await released;
    },
    create(job: HarborJob, name: string) {
      return mutate(roster => {
        const normalized = normalizeName(name);
        if (!isJob(job) || normalized === null) return result('invalid-input', roster);
        if (roster.characters.some(character => character.job === job)) return result('conflict', roster);
        const character: HarborCharacter = {
          id: job, job, name: normalized, gear: 'primary', wins: 0, ringTier: 0, ringEquipped: false,
        };
        return result('ok', { ...roster, activeId: character.id, characters: [...roster.characters, character] });
      });
    },
    select(id: string) {
      return mutate(roster => {
        if (!roster.characters.some(character => character.id === id)) return result('invalid-input', roster);
        return result('ok', roster.activeId === id ? roster : { ...roster, activeId: id });
      });
    },
    equip(gear: HarborGear, expectedActiveId: string) {
      return updateActive(expectedActiveId, active => {
        if (!isGear(gear)) return 'invalid-input';
        return active.gear === gear ? active : { ...active, gear };
      });
    },
    claimVictory(expectedActiveId: string, expectedWins: number) {
      return updateActive(expectedActiveId, active => {
        if (!isVictoryCount(expectedWins) || expectedWins === MAX_VICTORIES) return 'invalid-input';
        // A retry of the latest committed encounter returns the saved reward without another write.
        if (active.wins === expectedWins + 1) return active;
        if (active.wins !== expectedWins) return 'conflict';
        return { ...active, wins: active.wins + 1, ringTier: active.ringTier || 1 };
      });
    },
    equipRing(expectedActiveId: string, equipped: boolean) {
      return updateActive(expectedActiveId, active => {
        if (typeof equipped !== 'boolean' || active.ringTier === 0) return 'invalid-input';
        return active.ringEquipped === equipped ? active : { ...active, ringEquipped: equipped };
      });
    },
    upgradeRing(expectedActiveId: string) {
      return updateActive(expectedActiveId, active => {
        if (active.ringTier === 2) return active;
        if (!canUpgradeBriarBand(active)) return 'invalid-input';
        return { ...active, ringTier: 2 };
      });
    },
  };
}
