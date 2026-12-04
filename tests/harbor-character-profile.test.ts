import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASS_CATALOG } from '../src/config/classes';
import {
  HARBOR_CLASSES, HARBOR_JOBS, activeHarborCharacter, canUpgradeBriarBand, createHarborCharacterStore, harborProgress,
  type HarborJob,
} from '../src/scenes/harbor/character-profile';

type Access = NonNullable<Parameters<typeof createHarborCharacterStore>[0]>;

function memoryRoster(initial?: unknown) {
  let raw = initial;
  let failWrite = false;
  const access: Access = async (visit, writer) => {
    const change = visit(structuredClone(raw));
    if (change.next !== undefined) {
      if (failWrite || !writer || writer.aborted) throw new Error('Write aborted');
      raw = structuredClone(change.next);
    }
    return change.result;
  };
  return { access, raw: () => raw, failWrite: (fail = true) => { failWrite = fail; } };
}

describe('harbor character roster', () => {
  beforeEach(() => {
    // Model the platform holding an exclusive lock until its callback settles.
    let held = false;
    vi.stubGlobal('navigator', {
      locks: { async request(_name: string, options: LockOptions, visit: LockGrantedCallback<void>) {
        expect(options.ifAvailable).toBe(true);
        if (held) return visit(null);
        held = true;
        try { return await visit({} as Lock); } finally { held = false; }
      } },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates all five canonical jobs and loads each saved choice with its own weapon after reopen', async () => {
    const backend = memoryRoster();
    const entrance = createHarborCharacterStore(backend.access);
    expect(HARBOR_JOBS).toEqual(Object.keys(CLASS_CATALOG.jobs));
    expect((await entrance.read()).roster.characters).toEqual([]);
    for (const job of HARBOR_JOBS) {
      const saved = await entrance.create(job, HARBOR_CLASSES[job].name.zh);
      expect(saved.status).toBe('ok');
      expect(activeHarborCharacter(saved.roster)).toMatchObject({ job, gear: 'primary' });
    }
    expect((await entrance.create('barbarian', '覆寫測試')).status).toBe('conflict');
    expect((await entrance.select('barbarian')).status).toBe('ok');
    expect((await entrance.equip('alternate', 'barbarian')).status).toBe('ok');
    expect((await entrance.select('necromancer')).status).toBe('ok');
    expect((await entrance.equip('alternate', 'necromancer')).status).toBe('ok');
    await entrance.close();

    const reopened = createHarborCharacterStore(backend.access);
    const loaded = await reopened.read();
    expect(loaded.status).toBe('ok');
    expect(loaded.roster.characters).toHaveLength(5);
    expect(activeHarborCharacter(loaded.roster)).toMatchObject({ job: 'necromancer', name: '死靈法師', gear: 'alternate' });
    expect(activeHarborCharacter((await reopened.select('barbarian')).roster)).toMatchObject({ name: '野蠻人', gear: 'alternate' });
    expect(activeHarborCharacter((await reopened.select('paladin')).roster)?.gear).toBe('primary');
    await reopened.close();
  });

  it('blocks a second tab until the owner closes and refuses gear writes from a stale character view', async () => {
    const backend = memoryRoster();
    const original = createHarborCharacterStore(backend.access);
    const copy = createHarborCharacterStore(backend.access);
    await original.create('necromancer', '燈火');
    expect(await copy.read()).toMatchObject({ status: 'read-only', roster: { activeId: 'necromancer' } });
    expect((await copy.create('barbarian', '第二分頁')).status).toBe('read-only');
    await original.create('barbarian', '第一分頁');
    await original.close();

    expect(await copy.equip('alternate', 'necromancer')).toMatchObject({ status: 'conflict', roster: { activeId: 'barbarian' } });
    const saved = await copy.equip('alternate', 'barbarian');
    expect(saved.status).toBe('ok');
    expect(saved.roster.characters).toEqual([
      { id: 'necromancer', job: 'necromancer', name: '燈火', gear: 'primary', wins: 0, ringTier: 0, ringEquipped: false },
      { id: 'barbarian', job: 'barbarian', name: '第一分頁', gear: 'alternate', wins: 0, ringTier: 0, ringEquipped: false },
    ]);
    await copy.close();
  });

  it('restores each mill winner with its own equipped ring and commits only that hero’s second win', async () => {
    const backend = memoryRoster();
    const store = createHarborCharacterStore(backend.access);
    for (const job of HARBOR_JOBS) {
      await store.create(job, HARBOR_CLASSES[job].name.zh);
      const reward = await store.claimVictory(job, 0);
      expect(activeHarborCharacter(reward.roster)).toMatchObject({ job, wins: 1, ringEquipped: false });
      expect((await store.equipRing(job, true)).status).toBe('ok');
    }
    await store.close();

    const reopened = createHarborCharacterStore(backend.access);
    const rematched = new Set<HarborJob>();
    for (const job of HARBOR_JOBS) {
      expect(activeHarborCharacter((await reopened.select(job)).roster)).toMatchObject({ job, wins: 1, ringEquipped: true });
      const second = await reopened.claimVictory(job, 1);
      expect(second.status).toBe('ok');
      rematched.add(job);
      for (const saved of second.roster.characters) {
        expect(saved.wins).toBe(rematched.has(saved.job) ? 2 : 1);
        expect(saved.ringEquipped).toBe(true);
      }
    }
    await reopened.close();
  });

  it('does not publish a changed weapon when the storage write aborts', async () => {
    const backend = memoryRoster();
    const store = createHarborCharacterStore(backend.access);
    await store.create('barbarian', '試裝');
    backend.failWrite();
    const failed = await store.equip('alternate', 'barbarian');
    expect(failed.status).toBe('unavailable');
    expect(activeHarborCharacter(failed.roster)?.gear).toBe('primary');
    expect(activeHarborCharacter((await store.read()).roster)?.gear).toBe('primary');
    await store.close();
  });

  it.each([
    { raw: { version: 4, activeId: 'ancient', characters: [] }, status: 'unsupported-version' },
    { raw: { version: 1, activeId: 'paladin', characters: [] }, status: 'invalid-save' },
    { raw: { version: 1, activeId: null, characters: new Array(1) }, status: 'invalid-save' },
    { raw: null, status: 'invalid-save' },
  ])('preserves invalid and future envelopes ($status)', async ({ raw, status }) => {
    const backend = memoryRoster(raw);
    const store = createHarborCharacterStore(backend.access);
    expect((await store.read()).status).toBe(status);
    const second = createHarborCharacterStore(backend.access);
    expect((await second.read()).status).toBe('read-only');
    expect((await second.create('druid', '第二分頁')).status).toBe('read-only');
    await second.close();
    expect((await store.create('barbarian', '新角色')).status).toBe(status);
    expect(backend.raw()).toBe(raw);
    await store.close();
  });

  it('normalizes valid names and rejects controls, unsupported jobs and overlong names', async () => {
    const store = createHarborCharacterStore(memoryRoster().access);
    for (const badName of ['', '   ', '甲\n乙', '甲\u202E乙', '甲'.repeat(21)]) {
      expect((await store.create('assassin', badName)).status).toBe('invalid-input');
    }
    expect((await store.create('__proto__' as HarborJob, '試裝')).status).toBe('invalid-input');
    const saved = await store.create('assassin', '  e\u0301山  ');
    expect(activeHarborCharacter(saved.roster)?.name).toBe('é山');
    await store.close();
  });

  it('migrates a V1 roster only on the next successful write and preserves both characters', async () => {
    const raw = {
      version: 1, activeId: 'barbarian', characters: [
        { id: 'barbarian', job: 'barbarian', name: '斧衛', gear: 'alternate' },
        { id: 'necromancer', job: 'necromancer', name: '骨燈', gear: 'primary' },
      ],
    };
    const backend = memoryRoster(raw);
    const store = createHarborCharacterStore(backend.access);
    const initial = await store.read();
    expect(initial).toEqual({
      status: 'ok',
      roster: { ...raw, version: 3, characters: raw.characters.map(character => ({ ...character, wins: 0, ringTier: 0, ringEquipped: false })) },
    });
    expect(backend.raw()).toBe(raw);
    expect((await store.equipRing('barbarian', true)).status).toBe('invalid-input');
    expect(backend.raw()).toBe(raw);

    await store.claimVictory('barbarian', 0);
    await store.equipRing('barbarian', true);
    await store.close();

    const reopened = createHarborCharacterStore(backend.access);
    const loaded = await reopened.read();
    expect(backend.raw()).toEqual(loaded.roster);
    expect(loaded.roster).toEqual({
      version: 3, activeId: 'barbarian', characters: [
        { ...raw.characters[0], wins: 1, ringTier: 1, ringEquipped: true },
        { ...raw.characters[1], wins: 0, ringTier: 0, ringEquipped: false },
      ],
    });
    await reopened.close();
  });

  it('retries an aborted victory and grants each encounter only once', async () => {
    const backend = memoryRoster();
    const store = createHarborCharacterStore(backend.access);
    await store.create('barbarian', '斧衛');
    expect((await store.claimVictory('barbarian', 1)).status).toBe('conflict');
    expect((await store.claimVictory('necromancer', 0)).status).toBe('conflict');
    expect((await store.claimVictory('barbarian', -1)).status).toBe('invalid-input');

    const before = backend.raw();
    backend.failWrite();
    const failed = await store.claimVictory('barbarian', 0);
    expect(failed.status).toBe('unavailable');
    expect(activeHarborCharacter(failed.roster)?.wins).toBe(0);
    expect(backend.raw()).toBe(before);

    backend.failWrite(false);
    const [first, retry] = await Promise.all([
      store.claimVictory('barbarian', 0), store.claimVictory('barbarian', 0),
    ]);
    expect(first.status).toBe('ok');
    expect(retry).toEqual(first);
    expect(activeHarborCharacter(first.roster)).toMatchObject({ wins: 1, ringEquipped: false });
    expect(harborProgress(0)).toEqual({ level: 1, xp: 0, ringUnlocked: false });
    expect(harborProgress(1)).toEqual({ level: 2, xp: 100, ringUnlocked: true });
    expect(harborProgress(2)).toEqual({ level: 2, xp: 200, ringUnlocked: true });
    expect(harborProgress(3)).toEqual({ level: 3, xp: 300, ringUnlocked: true });
    await store.equipRing('barbarian', true);
    await store.claimVictory('barbarian', 1);
    expect((await store.claimVictory('barbarian', 0)).status).toBe('conflict');
    expect(activeHarborCharacter((await store.read()).roster)).toMatchObject({ wins: 2, ringEquipped: true });
    const viewOnly = createHarborCharacterStore(backend.access);
    expect((await viewOnly.claimVictory('barbarian', 2)).status).toBe('read-only');
    expect((await viewOnly.equipRing('barbarian', false)).status).toBe('read-only');
    await viewOnly.close();
    await store.close();
  });

  it('preserves a damaged V2 save and blocks equipping a ring that was never earned', async () => {
    const raw = {
      version: 2, activeId: 'necromancer', characters: [
        { id: 'necromancer', job: 'necromancer', name: '骨燈', gear: 'alternate', wins: 0, ringEquipped: true },
      ],
    };
    const backend = memoryRoster(raw);
    const store = createHarborCharacterStore(backend.access);
    expect((await store.read()).status).toBe('invalid-save');
    expect((await store.claimVictory('necromancer', 0)).status).toBe('invalid-save');
    expect((await store.equipRing('necromancer', false)).status).toBe('invalid-save');
    expect(backend.raw()).toBe(raw);
    await store.close();
  });

  it('migrates a V2 roster without awarding upgrades, then upgrades only for the owning tab and slot', async () => {
    const raw = {
      version: 2, activeId: 'necromancer', characters: [
        { id: 'necromancer', job: 'necromancer', name: '骨燈', gear: 'alternate', wins: 4, ringEquipped: true },
        { id: 'barbarian', job: 'barbarian', name: '斧衛', gear: 'primary', wins: 3, ringEquipped: false },
        { id: 'paladin', job: 'paladin', name: '劍衛', gear: 'primary', wins: 0, ringEquipped: false },
      ],
    };
    const backend = memoryRoster(raw);
    const owner = createHarborCharacterStore(backend.access);
    const migrated = {
      ...raw, version: 3,
      characters: raw.characters.map(hero => ({ ...hero, ringTier: hero.wins > 0 ? 1 : 0 })),
    };
    expect(await owner.read()).toEqual({ status: 'ok', roster: migrated });
    expect(backend.raw()).toBe(raw);
    const secondTab = createHarborCharacterStore(backend.access);
    expect((await secondTab.upgradeRing('necromancer')).status).toBe('read-only');
    expect((await owner.upgradeRing('barbarian')).status).toBe('conflict');

    backend.failWrite();
    expect(await owner.upgradeRing('necromancer')).toEqual({ status: 'unavailable', roster: migrated });
    expect(backend.raw()).toBe(raw);
    backend.failWrite(false);
    const upgraded = await owner.upgradeRing('necromancer');
    expect(upgraded).toEqual({ status: 'ok', roster: {
      ...migrated, characters: [{ ...migrated.characters[0], ringTier: 2 }, ...migrated.characters.slice(1)],
    } });
    const committed = backend.raw();
    expect(await owner.upgradeRing('necromancer')).toEqual(upgraded);
    expect(backend.raw()).toBe(committed);
    await secondTab.close();
    await owner.close();
  });

  it.each(HARBOR_JOBS)('lets %s claim a third victory, manually upgrade, and earn a fourth win after reload', async job => {
    const backend = memoryRoster();
    const owner = createHarborCharacterStore(backend.access);
    await owner.create(job, HARBOR_CLASSES[job].name.zh);
    expect((await owner.upgradeRing(job)).status).toBe('invalid-input');
    await owner.claimVictory(job, 0);
    await owner.claimVictory(job, 1);
    expect((await owner.upgradeRing(job)).status).toBe('invalid-input');
    const earned = activeHarborCharacter((await owner.claimVictory(job, 2)).roster)!;
    expect(earned).toMatchObject({ wins: 3, ringTier: 1, ringEquipped: false });
    expect(harborProgress(earned.wins)).toMatchObject({ level: 3, xp: 300 });
    expect(canUpgradeBriarBand(earned)).toBe(true);
    const [upgraded, repeated] = await Promise.all([owner.upgradeRing(job), owner.upgradeRing(job)]);
    expect(repeated).toEqual(upgraded);
    expect(activeHarborCharacter(upgraded.roster)).toEqual({ ...earned, ringTier: 2 });
    expect(canUpgradeBriarBand(activeHarborCharacter(upgraded.roster)!)).toBe(false);
    await owner.equipRing(job, true);
    await owner.close();

    const reopened = createHarborCharacterStore(backend.access);
    expect(activeHarborCharacter((await reopened.read()).roster)).toEqual({ ...earned, ringTier: 2, ringEquipped: true });
    const fourth = activeHarborCharacter((await reopened.claimVictory(job, 3)).roster)!;
    expect(fourth).toEqual({ ...earned, wins: 4, ringTier: 2, ringEquipped: true });
    expect(harborProgress(fourth.wins)).toMatchObject({ level: 3, xp: 400 });
    await reopened.close();
  });

  it.each([
    { wins: 0, ringTier: 1, ringEquipped: false },
    { wins: 1, ringTier: 0, ringEquipped: false },
    { wins: 2, ringTier: 2, ringEquipped: true },
    { wins: 3, ringTier: 3, ringEquipped: true },
    { wins: 3, ringTier: true, ringEquipped: true },
  ])('preserves invalid V3 ring progress %o', async progress => {
    const raw = { version: 3, activeId: 'barbarian', characters: [
      { id: 'barbarian', job: 'barbarian', name: '斧衛', gear: 'primary', ...progress },
    ] };
    const backend = memoryRoster(raw);
    const store = createHarborCharacterStore(backend.access);
    expect((await store.read()).status).toBe('invalid-save');
    expect((await store.upgradeRing('barbarian')).status).toBe('invalid-save');
    expect(backend.raw()).toBe(raw);
    await store.close();
  });
});
