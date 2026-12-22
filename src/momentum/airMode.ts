import type { DeviceKind } from './input';
import type { PlaytestStorage } from './playtest';

/**
 * Playtest switch between two kinds of air control. One of them will go: then
 * delete this file, its test, and whatever stops compiling.
 */
const STORAGE_KEY = 'hookblast-room-air-1';
const SAVE_SECONDS = 1;

export type AirModeId = 'teeworlds' | 'loose';
export const AIR_MODES: Readonly<Record<AirModeId, string>> = { teeworlds: 'Teeworlds', loose: 'loose' };

/** Minutes of active play. */
export type AirStats = Record<AirModeId, Record<DeviceKind, number>>;

export class AirMode {
  private mode: AirModeId = 'teeworlds';
  private readonly seconds: AirStats = { teeworlds: { keyboard: 0, gamepad: 0 }, loose: { keyboard: 0, gamepad: 0 } };
  private unsaved = 0;

  constructor(private readonly storage?: PlaytestStorage) { this.load(); }

  get loose(): boolean { return this.mode === 'loose'; }

  get label(): string { return `Air: ${AIR_MODES[this.mode]}`; }

  toggle(): void {
    this.mode = this.loose ? 'teeworlds' : 'loose';
    this.save();
  }

  tick(device: DeviceKind, playing: boolean, dt: number): void {
    if (playing) this.seconds[this.mode][device] += dt;
    this.unsaved += dt;
    if (this.unsaved >= SAVE_SECONDS) this.save();
  }

  stats(): AirStats {
    const { teeworlds, loose } = this.seconds;
    const minutes = ({ keyboard, gamepad }: Record<DeviceKind, number>) => ({ keyboard: keyboard / 60, gamepad: gamepad / 60 });
    return { teeworlds: minutes(teeworlds), loose: minutes(loose) };
  }

  save(): void {
    this.unsaved = 0;
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify({ mode: this.mode, seconds: this.seconds }));
    } catch {
      // Without storage a reload just starts over.
    }
  }

  private load(): void {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? 'null') as { mode?: unknown; seconds?: Partial<AirStats> } | null;
      if (saved?.mode === 'loose') this.mode = 'loose';
      for (const mode of ['teeworlds', 'loose'] as const) {
        for (const device of ['keyboard', 'gamepad'] as const) {
          const value = saved?.seconds?.[mode]?.[device];
          if (typeof value === 'number' && Number.isFinite(value)) this.seconds[mode][device] = value;
        }
      }
    } catch {
      // Start with the default.
    }
  }
}
