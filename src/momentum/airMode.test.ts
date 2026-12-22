import { describe, expect, it } from 'vitest';
import { AirMode } from './airMode';
import { InputHub } from './input';

describe('AirMode', () => {
  it('starts as Teeworlds, and keeps the choice and minutes over a reload', () => {
    const items = new Map<string, string>();
    const storage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value); } };
    const air = new AirMode(storage);
    expect(air.loose).toBe(false);
    air.tick('keyboard', true, 60);
    air.toggle();
    air.tick('gamepad', true, 120);
    air.tick('gamepad', false, 600);
    const reloaded = new AirMode(storage);
    expect(reloaded.loose).toBe(true);
    expect(reloaded.stats()).toEqual({ teeworlds: { keyboard: 1, gamepad: 0 }, loose: { keyboard: 0, gamepad: 2 } });
  });

  it('survives damaged storage', () => {
    for (const saved of ['{', '7', '{"mode":3,"seconds":{"loose":null}}']) {
      expect(new AirMode({ getItem: () => saved, setItem: () => {} }).loose).toBe(false);
    }
  });

  it('toggles once per press of View on a pad', () => {
    const hub = new InputHub();
    const send = (pressed: boolean) => hub.updatePads([{
      index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: pressed && index === 8, value: 0 })),
    }], 0);
    send(true);
    send(true);
    expect(hub.takeAirToggle()).toBe(true);
    send(true);
    expect(hub.takeAirToggle()).toBe(false);
  });
});
