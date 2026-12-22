import type { KillSource, RoomEvent, RoomWorld } from '@hookblast/momentum';
import type { DeviceKind } from './input';

/** After this long without input, time stops counting as play. */
const IDLE_SECONDS = 10;
const STORAGE_KEY = 'hookblast-room-playtest-1';
const SAVE_SECONDS = 1;
const DEVICES: readonly DeviceKind[] = ['keyboard', 'gamepad'];
const SOURCES: readonly KillSource[] = ['slam', 'throw', 'terrain', 'blast'];

export interface DeviceStats {
  kills: Record<KillSource, number>;
  /** Slam kills only: other sources report a body's speed, not the player's. */
  medianSlamSpeed: number;
  bestChain: number;
  longestAirTime: number;
  restarts: number;
  /** Minutes of active play; idle and paused time is left out. */
  minutes: number;
}

export type PlaytestStats = Record<DeviceKind, DeviceStats>;

interface DeviceRecord {
  kills: Record<KillSource, number>;
  slamSpeeds: number[];
  bestChain: number;
  longestAirTime: number;
  restarts: number;
  seconds: number;
}

export type PlaytestStorage = Pick<Storage, 'getItem' | 'setItem'>;

const emptyRecord = (): DeviceRecord => ({
  kills: { slam: 0, throw: 0, terrain: 0, blast: 0 },
  slamSpeeds: [], bestChain: 0, longestAirTime: 0, restarts: 0, seconds: 0,
});

/** One record per device. Survives restarts, and reloads when given storage. */
export class PlaytestRecorder {
  private readonly records: Record<DeviceKind, DeviceRecord>;
  private idle = Infinity;
  private unsaved = 0;

  constructor(private readonly storage?: PlaytestStorage) {
    this.records = load(storage);
  }

  get bestChain(): number {
    return Math.max(this.records.keyboard.bestChain, this.records.gamepad.bestChain);
  }

  tick(world: RoomWorld, events: readonly RoomEvent[], device: DeviceKind, busy: boolean, dt: number): void {
    const record = this.records[device];
    this.idle = busy ? 0 : this.idle + dt;
    if (this.idle < IDLE_SECONDS) record.seconds += dt;
    record.longestAirTime = Math.max(record.longestAirTime, world.player.airTime);
    for (const event of events) {
      // Crates are ammo: breaking one says nothing about fighting.
      if (event.type !== 'kill' || event.kind === 'crate') continue;
      record.kills[event.source] += 1;
      record.bestChain = Math.max(record.bestChain, event.chain);
      if (event.source === 'slam') record.slamSpeeds.push(event.speed);
    }
    this.unsaved += dt;
    if (this.unsaved >= SAVE_SECONDS) this.save();
  }

  restart(device: DeviceKind): void { this.records[device].restarts += 1; }

  save(): void {
    this.unsaved = 0;
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.records));
    } catch {
      // Full or blocked storage only costs the numbers after a reload.
    }
  }

  stats(): PlaytestStats {
    return { keyboard: summarise(this.records.keyboard), gamepad: summarise(this.records.gamepad) };
  }
}

function summarise(record: DeviceRecord): DeviceStats {
  const { kills, slamSpeeds, bestChain, longestAirTime, restarts, seconds } = record;
  return { kills: { ...kills }, medianSlamSpeed: median(slamSpeeds), bestChain, longestAirTime, restarts, minutes: seconds / 60 };
}

/** Takes only well-formed numbers, so an old or damaged save can't break the page. */
function load(storage?: PlaytestStorage): Record<DeviceKind, DeviceRecord> {
  const records = { keyboard: emptyRecord(), gamepad: emptyRecord() };
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null') as Partial<Record<DeviceKind, Partial<DeviceRecord>>> | null;
    for (const device of DEVICES) {
      const from = saved?.[device];
      if (!from) continue;
      const to = records[device];
      for (const key of ['bestChain', 'longestAirTime', 'restarts', 'seconds'] as const) to[key] = count(from[key]);
      for (const source of SOURCES) to.kills[source] = count(from.kills?.[source]);
      if (Array.isArray(from.slamSpeeds)) to.slamSpeeds = from.slamSpeeds.filter(Number.isFinite);
    }
  } catch {
    // Start again from zero.
  }
  return records;
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
