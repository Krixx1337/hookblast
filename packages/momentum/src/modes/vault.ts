import type { Vec2 } from '../types';
import { DT, TUNING } from '../tuning';
import { sweepCircles } from '../vector';
import type { World } from '../world';
import { Escape, exitCentre } from './escape';
import { alive, reinforce } from './reinforcements';
import type { Mode } from './types';

export const VAULT = {
  coreReach: 30,
  coreLoot: 60,
  /** Share of par after which hunters come. */
  alarmShare: 0.6,
  /** Seconds between hunters: the first gap, how much each one shortens it, and the shortest. */
  hunterEvery: 9,
  hunterFaster: 0.8,
  hunterFastest: 4.5,
  /** One hunter at first, one more allowed for every this many sent, up to `mostHunters`. */
  huntersPerStep: 2,
  mostHunters: 5,
} as const;

/** Break in, take the core, get out. Training is the same without the alarm. */
export class Vault implements Mode {
  private escape?: Escape;
  private hunterIn = 0;
  private hunterGap: number = VAULT.hunterEvery;
  private sent = 0;

  constructor(private readonly world: World) {}

  get goal(): Vec2 | undefined {
    return this.escape ? exitCentre(this.world) : this.world.level.core;
  }

  get coreDistance(): Float32Array | undefined {
    return this.escape?.coreDistance;
  }

  step(): void {
    if (this.escape) {
      this.escape.step();
      return;
    }
    const { world } = this;
    const { player, control, level } = world;
    if (level.kind !== 'training') this.stepAlarm();
    const reach = VAULT.coreReach + TUNING.player.halfSize;
    if (player.alive && level.core
      && sweepCircles(control.previousPosition, player.position, level.core, level.core, reach) !== undefined) {
      this.escape = new Escape(world, level.core);
      world.kills.gainLoot(level.core, VAULT.coreLoot);
    }
  }

  killed(): void {}

  private stepAlarm(): void {
    const { world } = this;
    const { state, level, mods } = world;
    const rang = state.alarm >= 1;
    state.alarm = Math.min(1, state.time / Math.max(1, level.parSeconds * VAULT.alarmShare));
    if (state.alarm < 1) return;
    if (!rang) world.emit({ type: 'alarm', position: { ...world.player.position } });
    this.hunterIn -= DT;
    const allowed = Math.min(VAULT.mostHunters, 1 + Math.floor(this.sent / VAULT.huntersPerStep));
    if (this.hunterIn > 0 || alive(world, 'hunter') >= Math.max(1, Math.round(allowed * mods.hunters))) return;
    if (!reinforce(world, 'hunter')) return;
    this.sent += 1;
    this.hunterIn = this.hunterGap;
    this.hunterGap = Math.max(VAULT.hunterFastest, this.hunterGap - VAULT.hunterFaster);
  }
}
