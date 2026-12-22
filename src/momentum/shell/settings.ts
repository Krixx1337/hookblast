import { canBindButton, canBindKey, DEFAULT_KEYS, DEFAULT_PAD, parseBindings, type KeyBindings, type PadBindings } from './bindings';

export interface Settings {
  /** Volumes, 0..1. */
  master: number;
  music: number;
  effects: number;
  shake: number;
  flashes: boolean;
  motion: 'system' | 'full' | 'reduced';
  /** `free` never captures the mouse. */
  aimMode: 'locked' | 'free';
  mouseSensitivity: number;
  /** Right stick, 0..1. */
  aimDeadzone: number;
  aimAssist: boolean;
  hudScale: number;
  keys: KeyBindings;
  pad: PadBindings;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  master: 0.8, music: 0.7, effects: 0.9, shake: 1, flashes: true, motion: 'system',
  aimMode: 'locked', mouseSensitivity: 1, aimDeadzone: 0.35, aimAssist: true, hudScale: 1,
  keys: DEFAULT_KEYS, pad: DEFAULT_PAD,
};

/** Lowest, highest and step of everything that is a number. */
export const RANGES = {
  master: [0, 1, 0.1], music: [0, 1, 0.1], effects: [0, 1, 0.1], shake: [0, 1, 0.1],
  mouseSensitivity: [0.2, 3, 0.1], aimDeadzone: [0.1, 0.6, 0.05], hudScale: [0.7, 1.5, 0.1],
} as const satisfies Partial<Record<keyof Settings, readonly [number, number, number]>>;
export type RangeSetting = keyof typeof RANGES;

/** Every field is checked alone, so one bad value doesn't cost the player the rest. */
export function parseSettings(raw: unknown): Settings {
  const saved = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const range = (key: RangeSetting): number => {
    const value = saved[key];
    return typeof value === 'number' && Number.isFinite(value) ? clampSetting(key, value) : DEFAULT_SETTINGS[key];
  };
  const flag = (key: 'flashes' | 'aimAssist') => (typeof saved[key] === 'boolean' ? saved[key] : DEFAULT_SETTINGS[key]);
  return {
    master: range('master'), music: range('music'), effects: range('effects'), shake: range('shake'),
    flashes: flag('flashes'),
    motion: saved.motion === 'full' || saved.motion === 'reduced' ? saved.motion : 'system',
    aimMode: saved.aimMode === 'free' ? 'free' : 'locked',
    mouseSensitivity: range('mouseSensitivity'), aimDeadzone: range('aimDeadzone'), aimAssist: flag('aimAssist'),
    hudScale: range('hudScale'),
    keys: parseBindings(saved.keys, DEFAULT_KEYS, canBindKey), pad: parseBindings(saved.pad, DEFAULT_PAD, canBindButton),
  };
}

export function clampSetting(key: RangeSetting, value: number): number {
  const [low, high] = RANGES[key];
  // Stepping by 0.1 leaves dust like 0.30000000000000004.
  return Math.round(Math.max(low, Math.min(high, value)) * 100) / 100;
}
