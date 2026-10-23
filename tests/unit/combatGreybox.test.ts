import { describe, expect, it } from 'vitest';
import { GreyboxSession, type GreyboxJob } from '../../src/ui/combat-greybox/session';

const actor = (s: GreyboxSession, id: string) => s.snapshot().world.core.actors.find(a => a.id === id)!;
function runTo(s: GreyboxSession, time: number, from = 0) {
  for (let t = from + 100; t <= time; t += 100) s.frame(t);
}
function running(job: GreyboxJob = 'swordsman') {
  const s = new GreyboxSession(job); s.start(); s.frame(0); return s;
}

describe('combat greybox session boundary', () => {
  it('requires running for all player commands and issues the selected profile', () => {
    const s = new GreyboxSession('magician');
    expect(s.skills.map(skill => skill.id)).toEqual(['player/frost', 'player/fire', 'player/guard']);
    for (const result of [s.move([1, 0]), s.cast('frost'), s.cancel(), s.orderCompanion()]) expect(result.ok).toBe(false);
    expect(s.snapshot().world.sequence).toBe(0);
    expect(s.snapshot().world.profiles[0].profile.job).toBe('magician');
  });
  it('uses real damage, guard reduction, resource cost and cooldown', () => {
    const s = running();
    expect(s.cast('break').ok).toBe(true);
    expect(actor(s, 'player').resource).toBe(800);
    expect(actor(s, 'enemy').health).toBeLessThan(s.snapshot().world.profiles[1].profile.quantities.health);
    runTo(s, 2000);
    expect(actor(s, 'enemy').cast?.skillId).toBe('enemy/frost');
    expect(s.cast('guard').ok).toBe(true);
    const health = actor(s, 'player').health;
    runTo(s, 4000, 2000);
    expect(health - actor(s, 'player').health).toBe(107);
    expect(actor(s, 'player').cooldowns['player/guard']).toBe(32000);
  });
  it('interrupts through the core, preserving sequence after cooldown/locked enemy rejections', () => {
    const s = running(); runTo(s, 2100);
    expect(s.cast('interrupt').ok).toBe(true);
    expect(actor(s, 'enemy').schoolLocks.frost).toBe(6100);
    const seq = s.snapshot().world.sequence;
    expect(s.cast('interrupt')).toEqual({ok: false, reason: 'cooldown'});
    expect(s.snapshot().world.sequence).toBe(seq);
    runTo(s, 6000, 2100);
    expect(actor(s, 'enemy').cast).toBeNull();
    expect(s.cast('break').ok).toBe(true);
    expect(s.move([-1, 0]).ok).toBe(true);
  });
  it('keeps offline companion orders and uses its legal interrupt resource/cooldown', async () => {
    const s = running(); expect(s.orderCompanion().ok).toBe(true);
    await Promise.resolve(); await Promise.resolve();
    expect(s.snapshot().adviceStatus).toBe('offline');
    runTo(s, 2100);
    expect(s.snapshot().world.companion).toMatchObject({order: 'enemy', orderRevision: 1});
    expect(actor(s, 'enemy').cast).toBeNull();
    expect(actor(s, 'enemy').schoolLocks.frost).toBe(6100);
    expect(actor(s, 'companion')).toMatchObject({resource: 900, cooldowns: {'companion/interrupt': 12100}});
    expect(actor(s, 'player').resource).toBe(1000);
  });
  it('supports actual casting/cancel and preserves sequence after spatial rejection', () => {
    const s = running('magician');
    expect(s.cast('frost').ok).toBe(true);
    expect(s.cancel().ok).toBe(true);
    expect(actor(s, 'player').cast).toBeNull();
    // Moving below the pillar blocks LOS to the fixed practice mage.
    expect(s.move([0, 1]).ok).toBe(true); runTo(s, 1000);
    expect(s.move([0, 0]).ok).toBe(true);
    const seq = s.snapshot().world.sequence;
    expect(s.cast('frost')).toEqual({ok: false, reason: 'line-of-sight'});
    expect(s.snapshot().world.sequence).toBe(seq);
    runTo(s, 2000, 1000); // Enemy's same blocked attempt must not consume sequence.
    expect(actor(s, 'enemy').cast).toBeNull();
    expect(s.cast('guard').ok).toBe(true);
    expect(s.move([0, -1]).ok).toBe(true);
  });
  it('pauses movement, drops wall-clock gaps and restarts a fresh job/world', () => {
    const s = running(); s.move([-1, 0]); s.frame(35);
    const position = s.snapshot().world.positions.player;
    s.pause(); expect(s.snapshot().world.directions.player).toEqual([0, 0]);
    s.frame(50000); expect(s.snapshot().world.core.now).toBe(20);
    s.start(); s.frame(100000); expect(s.snapshot().world.core.now).toBe(20);
    s.frame(100005); expect(s.snapshot().world.core.now).toBe(40);
    expect(s.snapshot().world.positions.player).toEqual(position);
    s.orderCompanion(); s.restart('magician');
    expect(s.snapshot()).toMatchObject({phase: 'ready', result: null, world: {core: {now: 0}, sequence: 0, companion: {order: null}}});
    expect(s.snapshot().world.positions.player).toEqual([24000, 14000]);
    s.start(); s.frame(300000); expect(s.snapshot().world.core.now).toBe(0);
    expect(s.skills[0].id).toBe('player/frost');
  });
  it('produces identical complete world snapshots at 30/60/144 Hz', () => {
    const run = (hz: number) => {
      const s = running(); s.orderCompanion(); s.move([-1, 0]);
      for (let i = 1; i <= hz * 10; i++) s.frame(i * 1000 / hz);
      return s.snapshot().world;
    };
    expect(run(30)).toEqual(run(60)); expect(run(144)).toEqual(run(60));
  });
  it('caps time at 120000 and ignores later frames without throwing or advancing', () => {
    const s = running(); s.move([0, 1]); runTo(s, 1000); s.move([0, 0]); runTo(s, 120000, 1000);
    expect(s.snapshot()).toMatchObject({phase: 'ended', result: 'timeout', world: {core: {now: 120000}, directions: {player: [0, 0]}}});
    const before = s.snapshot().world;
    expect(() => s.frame(1e9)).not.toThrow();
    s.start(); s.frame(1e9 + 100); expect(s.snapshot().world).toEqual(before);
    expect(s.cast('guard').ok).toBe(false);
  });
  it('ends on actual player death and rejects all later commands', () => {
    const s = running(); s.move([-1, 0]); runTo(s, 60000);
    expect(s.snapshot()).toMatchObject({phase: 'ended', result: 'defeat'});
    expect(actor(s, 'player').health).toBe(0);
    const before = s.snapshot().world;
    for (const result of [s.move([1, 0]), s.cast('guard'), s.cancel(), s.orderCompanion()]) expect(result.ok).toBe(false);
    s.frame(1e9); expect(s.snapshot().world).toEqual(before);
  });
  it('ends immediately when repeated legal mage casts kill the enemy', () => {
    const s = running('magician');
    for (let time = 0; time < 40000 && s.snapshot().phase === 'running'; time += 2000) {
      expect(s.cast('frost').ok).toBe(true);
      runTo(s, time + 2000, time);
    }
    expect(s.snapshot()).toMatchObject({phase: 'ended', result: 'victory'});
    expect(actor(s, 'enemy').health).toBe(0);
    expect(actor(s, 'player').health).toBeGreaterThan(0);
    const before = s.snapshot().world;
    s.frame(1000000); expect(s.snapshot().world).toEqual(before);
  });
});
