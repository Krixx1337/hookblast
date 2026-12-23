import {
  canBindButton, canBindKey, DEFAULT_PAD as HEIST_PAD, parseBindings, type PadBindings,
} from '../../momentum/shell/bindings';
import { clampGauge, type Gauge } from './gauge';

export const ACTIONS = ['left', 'right', 'jump', 'fire', 'hook'] as const;
export type Action = (typeof ACTIONS)[number];
/** A controller always moves with its stick. */
export const BUTTON_ACTIONS = ['jump', 'fire', 'hook'] as const;
export type ButtonAction = (typeof BUTTON_ACTIONS)[number];

/** `KeyboardEvent.code`, or `Mouse0` to `Mouse4`. */
export type Keys = Readonly<Record<Action, readonly string[]>>;
/** Button numbers of the browser's standard controller. */
export type Buttons = Readonly<Record<ButtonAction, readonly number[]>>;

export const ACTION_NAMES: Readonly<Record<Action, string>> = {
  left: 'Move left', right: 'Move right', jump: 'Jump', fire: 'Fire', hook: 'Hook',
};

export const DEFAULT_KEYS: Keys = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['Space', 'KeyW'], fire: ['Mouse0'], hook: ['Mouse2'],
};
export const DEFAULT_BUTTONS: Buttons = { jump: HEIST_PAD.jump, fire: HEIST_PAD.fire, hook: HEIST_PAD.hook };

export interface Settings {
  /** All 0–1. */
  master: number;
  music: number;
  effects: number;
  shake: number;
  muted: boolean;
  flashes: boolean;
  followCamera: boolean;
  /** Straight from the mouse, without the system's speed and acceleration. Feels slow to anyone used to those. */
  rawMouse: boolean;
  showFps: boolean;
  /** Crosshair units per 100 counts of the mouse, as `inp_mousesens` in Teeworlds. */
  mouseSens: number;
  /** How far the crosshair gets from the player, as `cl_mouse_max_distance` in Teeworlds. */
  mouseDistance: number;
  /** How close the follow camera is, in percent. */
  zoom: number;
  keys: Keys;
  buttons: Buttons;
}

export type Toggle = 'muted' | 'flashes' | 'followCamera' | 'rawMouse' | 'showFps';
export type Level = 'master' | 'music' | 'effects' | 'shake';

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  master: 0.8, music: 0.6, effects: 0.9, shake: 1, muted: false, flashes: true, followCamera: true, rawMouse: false, showFps: false,
  mouseSens: 200, mouseDistance: 400, zoom: 100, keys: DEFAULT_KEYS, buttons: DEFAULT_BUTTONS,
};

/** Every field is checked alone, so one bad value doesn't cost the player the rest. */
export function parseSettings(raw: unknown): Settings {
  const saved = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const level = (key: Level): number => {
    const value = saved[key];
    return typeof value === 'number' && Number.isFinite(value) ? clampLevel(value) : DEFAULT_SETTINGS[key];
  };
  const gauge = (key: Gauge): number => {
    const value = saved[key];
    return typeof value === 'number' && Number.isFinite(value) ? clampGauge(key, value) : DEFAULT_SETTINGS[key];
  };
  const flag = (key: Toggle) => (typeof saved[key] === 'boolean' ? saved[key] : DEFAULT_SETTINGS[key]);
  return {
    master: level('master'), music: level('music'), effects: level('effects'), shake: level('shake'),
    muted: flag('muted'), flashes: flag('flashes'), followCamera: flag('followCamera'), rawMouse: flag('rawMouse'), showFps: flag('showFps'),
    mouseSens: gauge('mouseSens'), mouseDistance: gauge('mouseDistance'), zoom: gauge('zoom'),
    keys: parseBindings(saved.keys, DEFAULT_KEYS, canBindKey),
    buttons: parseBindings(saved.buttons, DEFAULT_BUTTONS, canBindButton),
  };
}

/** Rounded, as steps of 0.1 leave dust like 0.30000000000000004. */
export const clampLevel = (value: number): number => Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;

const UNUSED = { nextWeapon: [], lastWeapon: [], slot1: [], slot2: [], slot3: [], slot4: [] };

/** The device code is Heist's, which also has weapon buttons. */
export const heistKeys = (keys: Keys) => ({ ...UNUSED, slot5: [], ...keys });
export const heistButtons = (buttons: Buttons): PadBindings => ({ ...UNUSED, ...buttons });
