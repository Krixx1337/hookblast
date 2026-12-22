import { WEAPONS, type WeaponId } from '@hookblast/momentum';
import { describe, expect, it } from 'vitest';
import { median, PlaytestRecorder } from './playtest';
import { createTestWorld } from './testWorld';

const kill = (source: 'slam' | 'throw', speed: number, chain = 1) =>
  ({ type: 'kill', position: { x: 0, y: 0 }, bodyId: 1, kind: 'drone', source, speed, chain }) as const;

const [first, second] = WEAPONS.map(({ id }) => id);
const at = { x: 0, y: 0 };
const fire = (weapon: WeaponId) => ({ type: 'fire', position: at, weapon, direction: at }) as const;

function memoryStorage() {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value); } };
}

describe('PlaytestRecorder', () => {
  it('counts kills by source, takes median speed from slams only, and skips crates', () => {
    const recorder = new PlaytestRecorder();
    const world = createTestWorld();
    recorder.tick(world, [kill('slam', 900), kill('slam', 1100), kill('slam', 2000), kill('throw', 3000)], 'keyboard', true, 1 / 60);
    recorder.tick(world, [{ ...kill('slam', 5000), kind: 'crate' }], 'keyboard', true, 1 / 60);
    expect(recorder.stats().keyboard).toMatchObject({
      kills: { slam: 3, throw: 1, terrain: 0, blast: 0 }, medianSlamSpeed: 1100,
    });
  });

  it('keeps a separate record per device', () => {
    const recorder = new PlaytestRecorder();
    const world = createTestWorld();
    world.player.airTime = 4;
    recorder.tick(world, [kill('slam', 900, 7)], 'keyboard', true, 60);
    recorder.restart('keyboard');
    world.player.airTime = 1;
    recorder.tick(world, [kill('throw', 900, 2)], 'gamepad', true, 30);
    const { keyboard, gamepad } = recorder.stats();
    expect(keyboard).toMatchObject({ bestChain: 7, longestAirTime: 4, restarts: 1, minutes: 1, kills: { slam: 1, throw: 0 } });
    expect(gamepad).toMatchObject({ bestChain: 2, longestAirTime: 1, restarts: 0, minutes: 0.5, kills: { slam: 0, throw: 1 } });
    expect(recorder.bestChain).toBe(7);
  });

  it('counts shots per weapon, and kills only for the weapon behind them', () => {
    const recorder = new PlaytestRecorder();
    recorder.tick(createTestWorld(), [fire(first), fire(second), { ...kill('throw', 900), weapon: first }, kill('slam', 900)], 'keyboard', true, 1);
    const { keyboard, gamepad } = recorder.stats();
    expect(keyboard.weapons[first]).toEqual({ shots: 1, kills: 1 });
    expect(keyboard.weapons[second]).toEqual({ shots: 1, kills: 0 });
    expect(gamepad.weapons[second]).toEqual({ shots: 0, kills: 0 });
  });

  it('counts shots that follow another weapon, not the swaps between them', () => {
    const recorder = new PlaytestRecorder();
    const swap = (weapon: WeaponId) => ({ type: 'weapon-switch', position: at, weapon }) as const;
    recorder.tick(createTestWorld(), [fire(first), fire(first), swap(second), swap(first), fire(first), swap(second), fire(second), fire(first)], 'keyboard', true, 5);
    expect(recorder.stats().keyboard).toMatchObject({ switchedShots: 2, switchedShotsPerMinute: 24 });
  });

  it('takes the median from the latest slams only', () => {
    const recorder = new PlaytestRecorder();
    const world = createTestWorld();
    recorder.tick(world, Array.from({ length: 500 }, () => kill('slam', 900)), 'keyboard', true, 1);
    recorder.tick(world, Array.from({ length: 500 }, () => kill('slam', 1500)), 'keyboard', true, 1);
    expect(recorder.stats().keyboard).toMatchObject({ medianSlamSpeed: 1500, kills: { slam: 1000 } });
  });

  it('leaves out idle time', () => {
    const recorder = new PlaytestRecorder();
    const world = createTestWorld();
    recorder.tick(world, [], 'gamepad', false, 1);
    expect(recorder.stats().gamepad.minutes).toBe(0);
    recorder.tick(world, [], 'gamepad', true, 1);
    for (let i = 0; i < 120; i += 1) recorder.tick(world, [], 'gamepad', false, 1);
    expect(recorder.stats().gamepad.minutes).toBeLessThan(0.2);
  });

  it('survives a reload', () => {
    const storage = memoryStorage();
    const recorder = new PlaytestRecorder(storage);
    recorder.tick(createTestWorld(), [kill('slam', 1200, 3)], 'gamepad', true, 1);
    recorder.save();
    expect(new PlaytestRecorder(storage).stats()).toEqual(recorder.stats());
  });

  it('ignores damaged or blocked storage', () => {
    const empty = new PlaytestRecorder().stats();
    for (const saved of ['{', '3', '{"keyboard":{"seconds":"x","kills":null,"slamSpeeds":[null]}}']) {
      expect(new PlaytestRecorder({ getItem: () => saved, setItem: () => {} }).stats()).toEqual(empty);
    }
    const blocked = () => { throw new Error('blocked'); };
    expect(() => new PlaytestRecorder({ getItem: blocked, setItem: blocked }).save()).not.toThrow();
  });

  it('takes the median of even counts', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});
