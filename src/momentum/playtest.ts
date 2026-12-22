import type { KillSource, RoomEvent, RoomWorld } from '@hookblast/momentum';
import type { DeviceKind } from './input';

/** After this long without input, time stops counting as play. */
const IDLE_SECONDS = 10;

export interface PlaytestStats {
  kills: Record<KillSource, number>;
  medianKillSpeed: number;
  bestChain: number;
  longestAirTime: number;
  restarts: number;
  /** Minutes of active play per device; idle and paused time is left out. */
  minutes: Record<DeviceKind, number>;
}

/** Totals for the whole page visit, so a restart doesn't wipe them. */
export class PlaytestRecorder {
  private readonly kills: Record<KillSource, number> = { slam: 0, throw: 0, terrain: 0, blast: 0 };
  private readonly speeds: number[] = [];
  private readonly seconds: Record<DeviceKind, number> = { keyboard: 0, gamepad: 0 };
  private bestChain = 0;
  private longestAirTime = 0;
  private restarts = 0;
  private idle = Infinity;

  tick(world: RoomWorld, events: readonly RoomEvent[], device: DeviceKind, busy: boolean, dt: number): void {
    this.idle = busy ? 0 : this.idle + dt;
    if (this.idle < IDLE_SECONDS) this.seconds[device] += dt;
    this.bestChain = Math.max(this.bestChain, world.stats.bestChain);
    this.longestAirTime = Math.max(this.longestAirTime, world.stats.longestAirTime);
    for (const event of events) {
      // Crates are ammo: breaking one says nothing about fighting.
      if (event.type !== 'kill' || event.kind === 'crate') continue;
      this.kills[event.source] += 1;
      this.speeds.push(event.speed);
    }
  }

  get sessionBestChain(): number { return this.bestChain; }

  restart(): void { this.restarts += 1; }

  stats(): PlaytestStats {
    return {
      kills: { ...this.kills },
      medianKillSpeed: median(this.speeds),
      bestChain: this.bestChain,
      longestAirTime: this.longestAirTime,
      restarts: this.restarts,
      minutes: { keyboard: this.seconds.keyboard / 60, gamepad: this.seconds.gamepad / 60 },
    };
  }
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
