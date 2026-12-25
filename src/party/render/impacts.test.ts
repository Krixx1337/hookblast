import type { Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { step } from '../sim';
import { block, type Place } from '../sim/arenas/arena';
import { FLOOR, idle, room, shoot } from '../sim/fixtures';
import { freeze } from '../sim/ice';
import type { State } from '../sim/state';
import type { EventId, Input, RoundEvent } from '../sim/types';
import { Impacts, type Splat } from './impacts';
import { MOTION } from './motion';

const WALL = block('solid', 800, 0, 40, 620);

/** One player at a speed of their choice, with whatever else is around, in the real simulation. */
function start(velocity: Vec2, { at = { x: 600, y: 300 }, places = [FLOOR, WALL], event = 'dry' as EventId, others = [] as Vec2[] } = {}): State {
  const round = room([at, ...others], places as Place[], event);
  round.players[0].velocity = { ...velocity };
  return round;
}

/** Everything that counts as a splat for the first player, and all events. */
function watch(round: State, ticks = 60, input: (i: number) => (Input | undefined)[] = () => []) {
  const impacts = new Impacts(round);
  const splats: Splat[] = [];
  const events: RoundEvent[] = [];
  let slowed = 0;
  for (let i = 0; i < ticks; i++) {
    step(round, input(i));
    impacts.observe(round);
    const splat = impacts.splats[0];
    if (splat && splat.speed > MOTION.splat.from) splats.push(splat);
    slowed = Math.max(slowed, Math.hypot(impacts.changes[0].x, impacts.changes[0].y));
    events.push(...round.events);
  }
  return { splats, events, slowed, ways: splats.map(({ way }) => way) };
}

describe('flying into something', () => {
  it('is seen once, on the side it is on, and as hard as it was', () => {
    const right = watch(start({ x: 2000, y: -200 }));
    expect(right.ways).toEqual([{ x: 1, y: 0 }]);
    expect(right.splats[0].speed).toBeGreaterThan(1000);
    expect(watch(start({ x: -2000, y: -200 }, { places: [FLOOR, block('solid', 300, 0, 40, 620)] })).ways).toEqual([{ x: -1, y: 0 }]);
    const slower = watch(start({ x: 1400, y: -200 })).splats[0].speed;
    expect(slower).toBeLessThan(right.splats[0].speed - 200);
    expect(watch(start({ x: 100, y: -1100 }, { places: [FLOOR, block('solid', 0, 100, 1900, 40)] })).ways).toEqual([{ x: 0, y: -1 }]);
  });

  it('leaves floors to the landing, also right beside a wall', () => {
    const { splats, events } = watch(start({ x: 0, y: 1500 }, { at: { x: 786, y: 300 } }));
    expect(events.filter(({ type }) => type === 'land')).toHaveLength(1);
    expect(splats).toEqual([]);
  });
});

describe('nothing is flat against anything', () => {
  const run = (move: number): Input => ({ ...idle, move });
  const none = (result: ReturnType<typeof watch>, least: number) => {
    // Or the test would not be about anything.
    expect(result.slowed).toBeGreaterThan(least);
    expect(result.splats).toEqual([]);
  };

  it('while running, turning, stopping, and running into a wall', () => {
    const round = start({ x: 500, y: 0 }, { at: { x: 500, y: 606 } });
    none(watch(round, 160, i => [run(i < 20 ? 1 : i < 40 ? -1 : i < 60 ? 0 : 1)]), 400);
    expect(round.players[0].position.x).toBeCloseTo(786, 0);
  });

  it('when a hook catches and swings somebody', () => {
    const round = start({ x: 900, y: 500 }, { at: { x: 300, y: 300 }, places: [FLOOR, block('solid', 0, 0, 1900, 60)] });
    const result = watch(round, 40, () => [{ ...idle, aim: { x: -0.4, y: -1 }, hook: true }]);
    expect(result.events.some(event => event.type === 'hook' && event.action === 'attach')).toBe(true);
    none(result, 50);
  });

  it('for somebody grabbed and held against a wall', () => {
    const round = start({ x: 0, y: -900 }, { at: { x: 786, y: 500 }, others: [{ x: 600, y: 480 }] });
    const result = watch(round, 60, () => [undefined, { ...idle, aim: { x: 1, y: 0 }, hook: true }]);
    expect(result.events.some(({ type }) => type === 'grab')).toBe(true);
    none(result, 60);
  });

  it('for somebody who turns to ice', () => {
    const round = start({ x: 1000, y: -100 }, { at: { x: 200, y: 600 }, places: [FLOOR] });
    freeze(round, round.players[0]);
    none(watch(round, 30), 5);
    expect(round.players[0].ice).toBeDefined();
  });

  it('for somebody hit, caught, or thrown back by a wall they were shot at', () => {
    for (const event of ['dry', 'catch'] as const) {
      const round = start({ x: -900, y: 0 }, { event, at: { x: 786, y: 500 }, others: [{ x: 620, y: 500 }] });
      const result = watch(round, 30, i => [undefined, i ? idle : { ...shoot, aim: { x: 1, y: 0 } }]);
      expect(result.events.some(({ type }) => type === (event === 'dry' ? 'hit' : 'caught'))).toBe(true);
      none(result, 300);
    }
  });

  it('for whoever is hit just as they get to the wall, as the blow shows already', () => {
    const round = start({ x: 2000, y: 0 }, { at: { x: 770, y: 300 } });
    const impacts = new Impacts(round);
    step(round, []);
    round.events.push({ type: 'hit', seat: 0, by: 0, power: 900, wobble: 0, weapon: 'grenade' });
    impacts.observe(round);
    expect(impacts.changes[0].x).toBeLessThan(-1900);
    expect(impacts.splats[0]).toBeUndefined();
  });

  it('at the top of the sky, where there is nothing to see', () => {
    none(watch(start({ x: 0, y: -2000 }), 40), 1000);
  });

  it('off a bumper, or off the curtain over the net', () => {
    const bumper = watch(start({ x: 1200, y: -100 }, { places: [FLOOR, block('bumper', 800, 0, 40, 620)] }));
    expect(bumper.events.some(({ type }) => type === 'bounce')).toBe(true);
    none(bumper, 1200);
    const curtain = watch(start({ x: 1600, y: -100 }, { event: 'volley', at: { x: 700, y: 200 }, places: [FLOOR, block('net', 950, 450, 20, 170)] }));
    expect(curtain.events.some(({ type }) => type === 'bounce')).toBe(true);
    none(curtain, 1000);
  });

  it('for somebody put back at the start, right beside a wall', () => {
    const round = start({ x: 1200, y: 900 }, { event: 'playground', at: { x: 300, y: 500 }, places: [block('solid', 700, 620, 200, 50), WALL] });
    round.water = 672;
    round.spawns = [{ x: 785, y: 606 }];
    const result = watch(round, 20);
    expect(result.events.some(({ type }) => type === 'splash')).toBe(true);
    expect(round.players[0].position.x).toBeCloseTo(785, 0);
    none(result, 1000);
  });
});
