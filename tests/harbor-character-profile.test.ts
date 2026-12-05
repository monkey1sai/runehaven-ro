import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASS_CATALOG } from '../src/config/classes';
import { readAdventureGrowth } from '../src/scenes/harbor/adventure-growth';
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

  it('settles field loot with Base and Job XP once, keeps the previous armor, and survives reopen', async () => {
    const backend = memoryRoster();
    const store = createHarborCharacterStore(backend.access);
    await store.create('barbarian', '初戰');
    const prior = await store.claimAdventureVictory('barbarian', 0, { baseXp: 100, jobXp: 60 }, '0:legacy');
    expect(prior.roster.version).toBe(4);
    const drop = { armorId: 'shell-coat', materials: 1, directDrop: true } as const;
    const reward = { baseXp: 100, jobXp: 60, fieldLoot: drop };
    backend.failWrite();
    expect((await store.claimAdventureVictory('barbarian', 1, reward, '1:field-a')).status).toBe('unavailable');
    expect(await store.read()).toEqual(prior);
    backend.failWrite(false);

    const first = await store.claimAdventureVictory('barbarian', 1, reward, '1:field-a');
    expect(first.roster.version).toBe(5);
    expect(activeHarborCharacter(first.roster)).toMatchObject({
      wins: 2, growth: { baseXp: 200, jobXp: 120 },
      fieldInventory: { items: { 'shell-coat': { materials: 1, owned: true } } },
      lastAdventureReward: { fieldLoot: drop },
    });
    expect(activeHarborCharacter(first.roster)?.fieldInventory?.equipped).toBeUndefined();
    expect(await store.claimAdventureVictory('barbarian', 1, reward, '1:field-a')).toEqual(first);
    expect((await store.claimAdventureVictory('barbarian', 1, { ...reward, fieldLoot: { ...drop, directDrop: false } }, '1:field-a')).status).toBe('conflict');
    expect((await store.equipFieldGear('barbarian', 'reed-mantle')).status).toBe('invalid-input');
    expect((await store.equipFieldGear('barbarian', 'shell-coat')).status).toBe('ok');
    await store.close();

    const reopened = createHarborCharacterStore(backend.access);
    const repeated = await reopened.claimAdventureVictory('barbarian', 1, reward, '1:field-a');
    expect(activeHarborCharacter(repeated.roster)?.fieldInventory).toEqual({
      items: { 'shell-coat': { materials: 1, owned: true } }, equipped: 'shell-coat',
    });
    const next = await reopened.claimAdventureVictory('barbarian', 2, reward, '2:field-b');
    expect(activeHarborCharacter(next.roster)?.fieldInventory).toEqual({
      items: { 'shell-coat': { materials: 2, owned: true } }, equipped: 'shell-coat',
    });
    expect((await reopened.claimAdventureVictory('barbarian', 1, reward, '1:field-a')).status).toBe('conflict');
    expect((await reopened.claimVictory('barbarian', 3)).roster.version).toBe(5);
    await reopened.close();
  });

  it('can craft armor once using common materials and compare slots without stale equipment writes', async () => {
    const backend = memoryRoster();
    const store = createHarborCharacterStore(backend.access);
    await store.create('necromancer', '河灘鍛造');
    const fieldLoot = { armorId: 'reed-mantle', materials: 1, directDrop: false } as const;
    for (let wins = 0; wins < 3; wins++) {
      expect((await store.claimAdventureVictory('necromancer', wins, { baseXp: 100, jobXp: 60, fieldLoot }, wins + ':heron')).status).toBe('ok');
    }
    expect((await store.equipFieldGear('necromancer', 'reed-mantle')).status).toBe('invalid-input');
    const crafted = await store.craftFieldGear('necromancer', 'reed-mantle');
    expect(activeHarborCharacter(crafted.roster)?.fieldInventory).toEqual({
      items: { 'reed-mantle': { materials: 0, owned: true } },
    });
    expect(await store.craftFieldGear('necromancer', 'reed-mantle')).toEqual(crafted);
    expect((await store.equipFieldGear('necromancer', 'reed-mantle')).status).toBe('ok');
    await store.claimAdventureVictory('necromancer', 3, {
      baseXp: 100, jobXp: 60, fieldLoot: { armorId: 'shell-coat', materials: 1, directDrop: true },
    }, '3:beetle');
    expect((await store.equipFieldGear('necromancer', 'shell-coat')).status).toBe('conflict');
    expect((await store.equipFieldGear('necromancer', 'shell-coat', 'reed-mantle')).status).toBe('ok');
    await store.create('paladin', '另一角色');
    expect((await store.craftFieldGear('necromancer', 'reed-mantle')).status).toBe('conflict');
    expect(activeHarborCharacter((await store.read()).roster)?.fieldInventory).toBeUndefined();
    await store.claimAdventureVictory('paladin', 0, { baseXp: 1, jobXp: 1 }, '0:other');
    expect((await store.read()).roster.version).toBe(5);
    await store.close();
  });

  it('rejects a V5 save if its equipped armor is not owned', async () => {
    const backend = memoryRoster();
    const store = createHarborCharacterStore(backend.access);
    await store.create('barbarian', '受損存檔');
    await store.claimAdventureVictory('barbarian', 0, {
      baseXp: 100, jobXp: 60, fieldLoot: { armorId: 'shell-coat', materials: 1, directDrop: false },
    }, '0:shell');
    const raw = backend.raw() as { characters: { fieldInventory: { equipped?: string } }[] };
    raw.characters[0].fieldInventory.equipped = 'shell-coat';
    expect((await store.read()).status).toBe('invalid-save');
    await store.close();
  });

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
    { raw: { version: 6, activeId: 'ancient', characters: [] }, status: 'unsupported-version' },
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

  it('migrates gear, ring and wins without crediting old wins as adventure experience', async () => {
    const veteran = { id: 'barbarian', job: 'barbarian', name: '斧衛', gear: 'alternate', wins: 3, ringTier: 2, ringEquipped: true };
    const raw = { version: 3, activeId: 'barbarian', characters: [veteran] };
    const backend = memoryRoster(raw);
    const store = createHarborCharacterStore(backend.access);
    const reward = { baseXp: 1, jobXp: 2 };
    const claim = () => store.claimAdventureVictory('barbarian', 3, reward, '3:beetle-first');

    expect(activeHarborCharacter((await store.read()).roster)).toEqual(veteran);
    backend.failWrite();
    expect((await claim()).status).toBe('unavailable');
    expect(backend.raw()).toBe(raw);
    backend.failWrite(false);
    const [first, retry] = await Promise.all([claim(), claim()]);
    expect(first.roster.version).toBe(4);
    expect(retry).toEqual(first);
    expect(activeHarborCharacter(first.roster)).toMatchObject({
      ...veteran,
      wins: 4,
      growth: reward,
      lastAdventureReward: { encounterId: '3:beetle-first', wins: 4, ...reward },
    });
    expect((await store.claimAdventureVictory('barbarian', 3, { ...reward, jobXp: 3 }, '3:beetle-first')).status).toBe('conflict');
    expect((await store.claimAdventureVictory('barbarian', 3, reward, '3:another')).status).toBe('conflict');
    expect((await store.claimAdventureVictory('barbarian', 4, reward, '3:beetle-first')).status).toBe('invalid-input');
    await store.close();

    const reopened = createHarborCharacterStore(backend.access);
    expect(await reopened.read()).toEqual(first);
    expect(await reopened.claimAdventureVictory('barbarian', 3, reward, '3:beetle-first')).toEqual(first);
    const millWin = await reopened.claimVictory('barbarian', 4);
    expect(millWin.roster.version).toBe(4);
    expect(activeHarborCharacter(millWin.roster)).toEqual({ ...activeHarborCharacter(first.roster), wins: 5 });
    expect((await reopened.claimAdventureVictory('barbarian', 4, reward, '4:stale-adventure')).status).toBe('conflict');
    await reopened.close();
  });

  it('commits each growth choice once and restores the chosen learned skill', async () => {
    const backend = memoryRoster();
    const owner = createHarborCharacterStore(backend.access);
    const readOnly = createHarborCharacterStore(backend.access);
    const job = 'barbarian';
    await owner.create(job, '斧衛');
    const reward = { baseXp: 1_000_000, jobXp: 1_000_000 };
    const victory = await owner.claimAdventureVictory(job, 0, reward, '0:beetle');
    const growth = activeHarborCharacter(victory.roster)!.growth!;

    expect((await readOnly.allocateStat(job, 'agi', growth)).status).toBe('read-only');
    const [raised, repeated] = await Promise.all([
      owner.allocateStat(job, 'agi', growth), owner.allocateStat(job, 'agi', growth),
    ]);
    expect(raised.status).toBe('ok');
    expect(repeated.status).toBe('conflict');
    const allocated = activeHarborCharacter(raised.roster)!.growth!;
    expect(allocated.stats.agi).toBe(growth.stats.agi + 1);

    const [firstSkill, secondSkill] = readAdventureGrowth(job, allocated).skills.filter(skill => skill.canLearn);
    expect((await owner.setAdventureSkill(job, firstSkill.key, allocated)).status).toBe('invalid-input');
    backend.failWrite();
    expect((await owner.learnSkill(job, firstSkill.key, allocated)).status).toBe('unavailable');
    expect(activeHarborCharacter((await owner.read()).roster)?.growth).toEqual(allocated);
    backend.failWrite(false);
    const learned = await owner.learnSkill(job, firstSkill.key, allocated);
    const oneSkill = activeHarborCharacter(learned.roster)!.growth!;
    expect((await owner.learnSkill(job, firstSkill.key, allocated)).status).toBe('conflict');
    const second = await owner.learnSkill(job, secondSkill.key, oneSkill);
    const bothSkills = activeHarborCharacter(second.roster)!.growth!;
    const equipped = await owner.setAdventureSkill(job, secondSkill.key, bothSkills);
    expect(equipped.status).toBe('ok');
    expect((await owner.setAdventureSkill(job, firstSkill.key, bothSkills)).status).toBe('conflict');
    expect(await owner.setAdventureSkill(job, secondSkill.key, bothSkills)).toEqual(equipped);

    await owner.create('druid', '溪谷');
    expect((await owner.allocateStat(job, 'agi', bothSkills)).status).toBe('conflict');
    expect((await owner.claimAdventureVictory(job, 1, reward, '1:stale-character')).status).toBe('conflict');
    await owner.close();
    const restored = await readOnly.select(job);
    expect(activeHarborCharacter(restored.roster)).toEqual(activeHarborCharacter(equipped.roster));
    await readOnly.close();
  });

  it('preserves the raw V4 record when saved growth or the receipt is malformed', async () => {
    const source = memoryRoster();
    const owner = createHarborCharacterStore(source.access);
    await owner.create('barbarian', '斧衛');
    const saved = await owner.claimAdventureVictory('barbarian', 0, { baseXp: 1, jobXp: 1 }, '0:beetle');
    const character = activeHarborCharacter(saved.roster)!;
    await owner.close();

    for (const corrupt of [
      { ...character, growth: { ...character.growth, baseXp: -1 } },
      { ...character, lastAdventureReward: { ...character.lastAdventureReward, encounterId: '1:wrong-sequence' } },
      { ...character, adventureSkill: 'unknown' },
    ]) {
      const raw = { ...saved.roster, characters: [corrupt] };
      const backend = memoryRoster(raw);
      const reader = createHarborCharacterStore(backend.access);
      expect((await reader.read()).status).toBe('invalid-save');
      expect((await reader.claimVictory('barbarian', 1)).status).toBe('invalid-save');
      expect(backend.raw()).toBe(raw);
      await reader.close();
    }
  });
});
