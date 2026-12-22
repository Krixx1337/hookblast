import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS, DEFAULT_PAD } from './bindings';
import { clampSetting, DEFAULT_SETTINGS, parseSettings } from './settings';

describe('clampSetting', () => {
  it('clamps to range bounds and avoids floating-point dust', () => {
    expect(clampSetting('master', -0.5)).toBe(0);
    expect(clampSetting('master', 1.8)).toBe(1);
    expect(clampSetting('master', 0.1 + 0.2)).toBe(0.3);
    expect(clampSetting('mouseSensitivity', 0.01)).toBe(0.2);
    expect(clampSetting('mouseSensitivity', 99)).toBe(3);
    expect(clampSetting('aimDeadzone', 0.9)).toBe(0.6);
    expect(clampSetting('hudScale', 2)).toBe(1.5);
  });
});

describe('parseSettings', () => {
  it('returns defaults for null, undefined, or non-object input', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('bad')).toEqual(DEFAULT_SETTINGS);
  });

  it('preserves valid fields while falling back individually on bad ones', () => {
    const parsed = parseSettings({
      master: 0.4,
      music: Number.NaN,
      effects: Infinity,
      shake: 2.5,
      flashes: false,
      motion: 'reduced',
      aimMode: 'free',
      mouseSensitivity: 1.5,
      aimDeadzone: 0.25,
      aimAssist: false,
      hudScale: 1.2,
      keys: 'corrupt',
      pad: null,
    });
    expect(parsed.master).toBe(0.4);
    expect(parsed.music).toBe(DEFAULT_SETTINGS.music);
    expect(parsed.effects).toBe(DEFAULT_SETTINGS.effects);
    expect(parsed.shake).toBe(1);
    expect(parsed.flashes).toBe(false);
    expect(parsed.motion).toBe('reduced');
    expect(parsed.aimMode).toBe('free');
    expect(parsed.mouseSensitivity).toBe(1.5);
    expect(parsed.aimDeadzone).toBe(0.25);
    expect(parsed.aimAssist).toBe(false);
    expect(parsed.hudScale).toBe(1.2);
    expect(parsed.keys).toEqual(DEFAULT_KEYS);
    expect(parsed.pad).toEqual(DEFAULT_PAD);
  });

  it('defaults unknown enum values to system/locked', () => {
    const parsed = parseSettings({ motion: 'turbo', aimMode: 'auto' });
    expect(parsed.motion).toBe('system');
    expect(parsed.aimMode).toBe('locked');
  });
});
