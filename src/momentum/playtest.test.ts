import { describe, expect, it } from 'vitest';
import { median, PlaytestRecorder } from './playtest';
import { createTestWorld } from './testWorld';

describe('PlaytestRecorder', () => {
  it('counts kills by source and their median speed', () => {
    const recorder = new PlaytestRecorder();
    const world = createTestWorld();
    const kill = (source: 'slam' | 'throw', speed: number) =>
      ({ type: 'kill', position: { x: 0, y: 0 }, bodyId: 1, kind: 'drone', source, speed, chain: 1 }) as const;
    recorder.tick(world, [kill('slam', 900), kill('slam', 2000), kill('throw', 1100)], 'keyboard', true, 1 / 60);
    recorder.tick(world, [{ ...kill('throw', 3000), kind: 'crate' }], 'keyboard', true, 1 / 60);
    expect(recorder.stats()).toMatchObject({ kills: { slam: 2, throw: 1, terrain: 0, blast: 0 }, medianKillSpeed: 1100 });
  });

  it('keeps session records after a restart resets the world', () => {
    const recorder = new PlaytestRecorder();
    const world = createTestWorld();
    world.stats.longestAirTime = 4;
    world.stats.bestChain = 7;
    recorder.tick(world, [], 'keyboard', true, 1 / 60);
    recorder.restart();
    recorder.tick(createTestWorld(), [], 'keyboard', true, 1 / 60);
    expect(recorder.stats()).toMatchObject({ longestAirTime: 4, bestChain: 7, restarts: 1 });
  });

  it('counts minutes per device and leaves out idle time', () => {
    const recorder = new PlaytestRecorder();
    const world = createTestWorld();
    recorder.tick(world, [], 'gamepad', false, 1);
    for (let i = 0; i < 60; i += 1) recorder.tick(world, [], 'gamepad', true, 1);
    for (let i = 0; i < 120; i += 1) recorder.tick(world, [], 'keyboard', false, 1);
    const { minutes } = recorder.stats();
    expect(minutes.gamepad).toBeCloseTo(1);
    expect(minutes.keyboard).toBeLessThan(0.2);
  });

  it('takes the median of even counts', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});
