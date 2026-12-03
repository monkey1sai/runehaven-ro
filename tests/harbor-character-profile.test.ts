import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASS_CATALOG } from '../src/config/classes';
import {
  HARBOR_CLASSES, HARBOR_JOBS, activeHarborCharacter, createHarborCharacterStore,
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
  return { access, raw: () => raw, failWrite: () => { failWrite = true; } };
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
      { id: 'necromancer', job: 'necromancer', name: '燈火', gear: 'primary' },
      { id: 'barbarian', job: 'barbarian', name: '第一分頁', gear: 'alternate' },
    ]);
    await copy.close();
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
    { raw: { version: 2, activeId: 'ancient', characters: [] }, status: 'unsupported-version' },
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
});
