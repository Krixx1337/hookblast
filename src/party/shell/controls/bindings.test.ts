import { describe, expect, it } from 'vitest';
import { DEFAULT_BUTTONS, DEFAULT_KEYS } from '../settings';
import {
  actionOf, buttonName, canBindButton, canBindKey,
  keyName, padStyle, parseBindings, PAUSE_BUTTON, rebind,
} from './bindings';

describe('canBindKey & canBindButton', () => {
  it('rejects fixed keys and pause button', () => {
    expect(canBindKey('Escape')).toBe(false);
    expect(canBindKey('F5')).toBe(false);
    expect(canBindKey('MetaLeft')).toBe(false);
    expect(canBindKey('Space')).toBe(true);
    expect(canBindKey('Mouse0')).toBe(true);
    expect(canBindKey('Mouse9')).toBe(false);

    expect(canBindButton(PAUSE_BUTTON)).toBe(false);
    expect(canBindButton(-1)).toBe(false);
    expect(canBindButton(16)).toBe(false);
    expect(canBindButton(1.5)).toBe(false);
    expect(canBindButton(0)).toBe(true);
    expect(canBindButton(7)).toBe(true);
  });
});

describe('rebind', () => {
  it('swaps on conflict when the other action only has one binding', () => {
    const next = rebind(DEFAULT_KEYS, 'fire', 'Mouse2');
    expect(next.fire).toEqual(['Mouse2']);
    expect(next.hook).toEqual(['Mouse0']);
  });

  it('removes the conflicting input without losing the other action when it has multiple bindings', () => {
    // jump has ['Space', 'KeyW']; binding fire to 'KeyW' leaves jump with ['Space']
    const next = rebind(DEFAULT_KEYS, 'fire', 'KeyW');
    expect(next.fire).toEqual(['KeyW']);
    expect(next.jump).toEqual(['Space']);
  });

  it('swaps pad buttons cleanly', () => {
    const next = rebind(DEFAULT_BUTTONS, 'fire', 6);
    expect(next.fire).toEqual([6]);
    expect(next.hook).toEqual([7]);
  });
});

describe('parseBindings', () => {
  it('accepts valid customized bindings and rejects duplicates or invalid entries', () => {
    const custom = rebind(DEFAULT_KEYS, 'fire', 'Mouse2');
    expect(parseBindings(custom, DEFAULT_KEYS, canBindKey)).toEqual(custom);

    // Duplicate across two actions -> falls back to defaults
    const dup = { ...DEFAULT_KEYS, fire: ['Space'] };
    expect(parseBindings(dup, DEFAULT_KEYS, canBindKey)).toEqual(DEFAULT_KEYS);

    // Forbidden key -> falls back to defaults
    const badKey = { ...DEFAULT_KEYS, fire: ['Escape'] };
    expect(parseBindings(badKey, DEFAULT_KEYS, canBindKey)).toEqual(DEFAULT_KEYS);

    // Missing action -> falls back to defaults
    const { fire: _, ...missing } = DEFAULT_KEYS;
    expect(parseBindings(missing, DEFAULT_KEYS, canBindKey)).toEqual(DEFAULT_KEYS);

    // Pad pause button rejected
    const badPad = { ...DEFAULT_BUTTONS, fire: [PAUSE_BUTTON] };
    expect(parseBindings(badPad, DEFAULT_BUTTONS, canBindButton)).toEqual(DEFAULT_BUTTONS);
  });
});

describe('names & pad styles', () => {
  it('formats key names, detects Xbox vs PlayStation, and maps button glyphs', () => {
    expect(keyName('KeyA')).toBe('A');
    expect(keyName('Digit3')).toBe('3');
    expect(keyName('Mouse0')).toBe('Left click');
    expect(keyName('ArrowLeft')).toBe('←');
    expect(keyName('Numpad1')).toBe('Num 1');

    expect(padStyle('Xbox Wireless Controller (STANDARD GAMEPAD)')).toBe('xbox');
    expect(padStyle('DualSense Wireless Controller (Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(padStyle('Wireless Controller')).toBe('playstation');

    expect(buttonName(0, 'xbox')).toBe('A');
    expect(buttonName(0, 'playstation')).toBe('✕');
    expect(buttonName(4, 'xbox')).toBe('LB');
    expect(buttonName(4, 'playstation')).toBe('L1');

    expect(actionOf(DEFAULT_KEYS, 'Mouse0')).toBe('fire');
    expect(actionOf(DEFAULT_BUTTONS, 7)).toBe('fire');
  });
});
