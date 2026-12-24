import { describe, expect, it } from 'vitest';
import { countMatch, parseProfile } from './profile';
import { DEFAULT_KEYS, DEFAULT_SETTINGS, parseSettings } from './settings';

const GARBAGE = [undefined, null, 7, 'nope', [], { stats: 3, keys: 'x', gummies: { a: 1 } }];

describe('settings', () => {
  it('survives anything in storage', () => {
    for (const raw of GARBAGE) expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps the good values next to the bad ones', () => {
    const saved = parseSettings({ master: 9, music: 'loud', shake: 0.2, flashes: false, keys: { left: ['KeyA'] } });
    expect(saved).toMatchObject({ master: 1, music: DEFAULT_SETTINGS.music, shake: 0.2, flashes: false, keys: DEFAULT_KEYS });
  });

  it('keeps Teeworlds numbers as they are, within reason', () => {
    expect(parseSettings({ mouseSens: 137, mouseDistance: 650 })).toMatchObject({ mouseSens: 137, mouseDistance: 650 });
    expect(parseSettings({ zoom: 130 }).zoom).toBe(130);
    expect(parseSettings({ zoom: 5 }).zoom).toBe(70);
    expect(parseSettings({}).zoom).toBe(100);
    expect(parseSettings({ rawMouse: false, showFps: 'yes' })).toMatchObject({ rawMouse: false, showFps: false });
    expect(parseSettings({ mouseSens: -3, mouseDistance: 'far' })).toMatchObject({ mouseSens: 1, mouseDistance: 400 });
  });

  it('keeps rebound keys through a save', () => {
    const keys = { ...DEFAULT_KEYS, jump: ['KeyK'] };
    expect(parseSettings(JSON.parse(JSON.stringify({ ...DEFAULT_SETTINGS, keys }))).keys).toEqual(keys);
  });
});

describe('profile', () => {
  it('survives anything in storage', () => {
    for (const raw of GARBAGE) expect(parseProfile(raw)).toMatchObject({ difficulty: 'normal', gummies: [], hints: [], stats: { wins: 0 } });
    expect(parseProfile({ stats: { wins: -4, matches: 1.5, streak: '3', bestStreak: 6 } }).stats).toMatchObject({ wins: 0, matches: 0, streak: 0, bestStreak: 6 });
  });

  it('keeps what comes up next, and only names', () => {
    expect(parseProfile({ turns: { quick: ['dry', 3, 'paint'], dry: 'raft' } }).turns).toEqual({ quick: ['dry', 'paint'], dry: [] });
    expect(parseProfile({ turns: 7 }).turns).toEqual({});
  });

  it('keeps variant queues alongside the existing mode and map queues after a reload', () => {
    const turns = { quick: ['fuse'], dry: ['bumper'], 'variant:dry': ['hammers', 'moon'] };
    const saved = parseProfile({ turns });
    expect(parseProfile(JSON.parse(JSON.stringify(saved))).turns).toEqual(turns);
  });

  it('keeps the best streak after it ends', () => {
    const { stats } = parseProfile(undefined);
    for (const won of [true, true, false, true]) countMatch(stats, won);
    expect(stats).toMatchObject({ matches: 4, wins: 3, streak: 1, bestStreak: 2 });
  });
});
