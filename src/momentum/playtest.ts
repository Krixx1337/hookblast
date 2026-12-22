import { WEAPONS, type KillSource, type RoomEvent, type RoomWorld } from '@hookblast/momentum';
import type { DeviceKind } from './input';

/** After this long without input, time stops counting as play. */
const IDLE_SECONDS = 10;
const STORAGE_KEY = 'hookblast-room-playtest-3';
const SAVE_SECONDS = 1;
const DEVICES: readonly DeviceKind[] = ['keyboard', 'gamepad'];
const SOURCES: readonly KillSource[] = ['slam', 'throw', 'terrain', 'blast', 'shot'];
/** Only the latest slams count towards the median, so a long session stays small. */
const MAX_SLAM_SPEEDS = 500;

export interface WeaponStats {
  shots: number;
  /** Kills it caused, directly or by moving the body. Plain slams and throws belong to no weapon. */
  kills: number;
}

export interface DeviceStats {
  kills: Record<KillSource, number>;
  /** Slam kills only: other sources report a body's speed, not the player's. */
  medianSlamSpeed: number;
  bestChain: number;
  longestAirTime: number;
  restarts: number;
  /** By weapon id. */
  weapons: Record<string, WeaponStats>;
  /** Shots with a different weapon than the shot before. Unlike swaps, scrolling past a weapon doesn't count. */
  switchedShots: number;
  switchedShotsPerMinute: number;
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
  switchedShots: number;
  weapons: Record<string, WeaponStats>;
  seconds: number;
}

export type PlaytestStorage = Pick<Storage, 'getItem' | 'setItem'>;

const emptyRecord = (): DeviceRecord => ({
  kills: { slam: 0, throw: 0, terrain: 0, blast: 0, shot: 0 },
  slamSpeeds: [], bestChain: 0, longestAirTime: 0, restarts: 0, switchedShots: 0, seconds: 0,
  weapons: Object.fromEntries(WEAPONS.map(({ id }) => [id, { shots: 0, kills: 0 }])),
});

/** One record per device. Survives restarts, and reloads when given storage. */
export class PlaytestRecorder {
  private readonly records: Record<DeviceKind, DeviceRecord>;
  private idle = Infinity;
  private unsaved = 0;
  private lastFired?: string;

  constructor(private readonly storage?: PlaytestStorage) {
    this.records = load(storage);
  }

  /** False once the player has been idle for a while. */
  get playing(): boolean { return this.idle < IDLE_SECONDS; }

  get bestChain(): number {
    return Math.max(this.records.keyboard.bestChain, this.records.gamepad.bestChain);
  }

  tick(world: RoomWorld, events: readonly RoomEvent[], device: DeviceKind, busy: boolean, dt: number): void {
    const record = this.records[device];
    this.idle = busy ? 0 : this.idle + dt;
    if (this.playing) record.seconds += dt;
    record.longestAirTime = Math.max(record.longestAirTime, world.player.airTime);
    for (const event of events) {
      if (event.type === 'fire') {
        if (this.lastFired !== undefined && this.lastFired !== event.weapon) record.switchedShots += 1;
        this.lastFired = event.weapon;
        weaponRecord(record, event.weapon).shots += 1;
      }
      // Crates are ammo: breaking one says nothing about fighting.
      if (event.type !== 'kill' || event.kind === 'crate') continue;
      record.kills[event.source] += 1;
      if (event.weapon) weaponRecord(record, event.weapon).kills += 1;
      record.bestChain = Math.max(record.bestChain, event.chain);
      if (event.source !== 'slam') continue;
      record.slamSpeeds.push(event.speed);
      if (record.slamSpeeds.length > MAX_SLAM_SPEEDS) record.slamSpeeds.shift();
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

const weaponRecord = (record: DeviceRecord, weapon: string): WeaponStats => (record.weapons[weapon] ??= { shots: 0, kills: 0 });

function summarise(record: DeviceRecord): DeviceStats {
  const { kills, slamSpeeds, bestChain, longestAirTime, restarts, switchedShots, seconds } = record;
  const minutes = seconds / 60;
  return {
    kills: { ...kills }, medianSlamSpeed: median(slamSpeeds), bestChain, longestAirTime, restarts,
    weapons: structuredClone(record.weapons), minutes,
    switchedShots, switchedShotsPerMinute: minutes > 0 ? switchedShots / minutes : 0,
  };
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
      for (const key of ['bestChain', 'longestAirTime', 'restarts', 'switchedShots', 'seconds'] as const) to[key] = count(from[key]);
      for (const source of SOURCES) to.kills[source] = count(from.kills?.[source]);
      for (const [weapon, stats] of Object.entries(to.weapons)) {
        stats.shots = count(from.weapons?.[weapon]?.shots);
        stats.kills = count(from.weapons?.[weapon]?.kills);
      }
      if (Array.isArray(from.slamSpeeds)) to.slamSpeeds = from.slamSpeeds.filter(Number.isFinite).slice(-MAX_SLAM_SPEEDS);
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
