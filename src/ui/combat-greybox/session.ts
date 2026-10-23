import { ARCH } from '../../config/archStudy';
import { freezeProfile, skillsFor } from '../../systems/archStudy/profile';
import { StudyWorld } from '../../systems/archStudy/world';
import type { Point } from '../../systems/archStudy/space';
import type { SkillDefinition } from '../../systems/pvp';
import { PvpFrameClock } from '../pvp-clock';
import type { RoBaseStats } from '../../data/stats/types';
import { sixSkillsFor, sixSkillId } from '../../systems/archStudy/sixStatPolicy';

export type GreyboxJob = 'swordsman' | 'magician';
type Phase = 'ready' | 'running' | 'paused' | 'ended';
type Result = null | 'victory' | 'defeat' | 'timeout';
type Input = Parameters<StudyWorld['submit']>[0];
type Command = Input extends infer T ? T extends Input ? Omit<T, 'seq' | 'atMs'> : never : never;

const profileFor = (job: GreyboxJob) => freezeProfile({job, stats: job === 'swordsman'
  ? {str: 20, agi: 1, vit: 20, int: 1, dex: 10, luk: 1}
  : {str: 1, agi: 1, vit: 10, int: 20, dex: 20, luk: 1}});

/** DOM-free local practice boundary. Every combat effect remains owned by StudyWorld. */
export class GreyboxSession {
  private world!: StudyWorld;
  private playerSkills: SkillDefinition[] = [];
  private phase: Phase = 'ready';
  private result: Result = null;
  private clock = new PvpFrameClock();
  private remainder = 0;
  private nextEnemyCast = 2000;

  constructor(job: GreyboxJob = 'swordsman', readonly sixStats = false) { this.restart(job); }

  get skills(): SkillDefinition[] { return structuredClone(this.playerSkills); }
  get status(): Phase { return this.phase; }

  snapshot() {
    return {world: this.world.snapshot(), phase: this.phase, result: this.result, adviceStatus: this.world.adviceStatus()};
  }

  start(): void {
    if (this.phase !== 'ready' && this.phase !== 'paused') return;
    this.clock.pause();
    this.phase = 'running';
  }

  pause(): void {
    if (this.phase !== 'running') return;
    this.phase = 'paused';
    this.clearDirection();
    this.clock.pause();
  }

  restart(job: GreyboxJob, stats?:RoBaseStats): void {
    const player = stats ? freezeProfile({job,stats}) : profileFor(job);
    const world = new StudyWorld({sixStats:this.sixStats,actors: [
      {id: 'player', profile: player, team: 1, position: [24000, 14000]},
      {id: 'enemy', profile: profileFor('magician'), team: 2, position: [26000, 14000]},
      {id: 'companion', profile: profileFor('swordsman'), team: 1, position: [28000, 14000]},
    ], companion: {actorId: 'companion', requestAdvice: () => Promise.reject(new Error('offline'))}});
    this.world = world;
    this.playerSkills = (this.sixStats?sixSkillsFor('player', player):skillsFor('player', player)).filter(s=>s.name!=='basic');
    this.phase = 'ready';
    this.result = null;
    this.remainder = 0;
    this.nextEnemyCast = 2000;
    this.clock.reset();
    if(this.sixStats)this.submit({type:'auto',actorId:'enemy',targetId:'player',enabled:true});
  }

  applyBuild(job:GreyboxJob,stats:RoBaseStats):{ok:boolean;reason?:string}{
    if(this.phase!=='ready'&&this.phase!=='ended')return {ok:false,reason:'build-locked'};
    try{this.restart(job,stats);return {ok:true};}catch{return {ok:false,reason:'invalid-build'};}
  }

  toggleAuto():{ok:boolean;reason?:string}{
    if(this.phase!=='running')return this.inactive();
    return this.submit({type:'auto',actorId:'player',targetId:'enemy',enabled:!this.world.snapshot().autoAttacks?.player});
  }

  frame(timestamp: number): void {
    if (this.phase !== 'running') return;
    if (!Number.isFinite(timestamp) || timestamp < 0) throw new Error('Invalid frame');
    this.remainder += this.clock.tick(timestamp);
    // Never send fractional or frame-dependent partitions to StudyWorld/BT.
    while (this.remainder >= ARCH.stepMs && this.phase === 'running') {
      this.remainder -= ARCH.stepMs;
      const now = this.world.time;
      this.world.advanceTo(Math.min(120000, now + ARCH.stepMs));
      if (this.checkEnd()) break;
      const time = this.world.time;
      if (time === this.nextEnemyCast) {
        this.submit({type: 'cast', actorId: 'enemy', skillId: this.sixStats?sixSkillId('enemy','frost'):'enemy/frost', targetId: 'player'});
        this.nextEnemyCast += 4000;
      }
    }
  }

  move(direction: Point): {ok: boolean; reason?: string} {
    if (this.phase !== 'running') return this.inactive();
    return this.submit({type: 'move', actorId: 'player', direction});
  }

  cast(key: string): {ok: boolean; reason?: string} {
    if (this.phase !== 'running') return this.inactive();
    const skill = this.playerSkills.find(s => s.name === key || s.id === key);
    if (!skill) return {ok: false, reason: 'skill'};
    const result = this.submit({type: 'cast', actorId: 'player', skillId: skill.id,
      targetId: skill.target === 'self' ? 'player' : 'enemy'});
    this.checkEnd();
    return result;
  }

  cancel(): {ok: boolean; reason?: string} {
    if (this.phase !== 'running') return this.inactive();
    return this.submit({type: 'cancel', actorId: 'player'});
  }

  orderCompanion(): {ok: boolean; reason?: string} {
    if (this.phase !== 'running') return this.inactive();
    this.world.orderInterruptPriority('enemy');
    return {ok: true};
  }

  private inactive() { return {ok: false, reason: this.phase}; }

  private submit(command: Command) {
    // Re-read accepted sequence: denied player/enemy inputs consume no sequence.
    return this.world.submit({...command, seq: this.world.sequence + 1, atMs: this.world.time} as Input);
  }

  private clearDirection(): void {
    // Dead actors reject even move-zero in the core. Ended worlds never advance.
    this.submit({type: 'move', actorId: 'player', direction: [0, 0]});
  }

  private checkEnd(): boolean {
    const core = this.world.combatState();
    const player = core.actors.find(a => a.id === 'player')!;
    const enemy = core.actors.find(a => a.id === 'enemy')!;
    this.result = player.health === 0 ? 'defeat' : enemy.health === 0 ? 'victory' : core.now >= 120000 ? 'timeout' : null;
    if (!this.result) return false;
    this.phase = 'ended';
    this.world.stopAutoAttacks();
    this.clearDirection();
    this.clock.pause();
    this.remainder = 0;
    return true;
  }
}
