import { distance, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block, type Place } from './arenas/arena';
import { explode } from './combat';
import { check, FLOOR, idle, only, room, run, shoot } from './fixtures';
import { startAgain } from './practice';
import { physicsOf, rulesOf, type Rules } from './rules';
import type { State } from './state';
import { CRUMBLE_TICKS, SPEAR } from './tuning';
import type { EventId, Input } from './types';

const FAR = [vec(100, 605), vec(200, 605)];
const WALL = block('solid', 1000, 400, 64, 220);

/** Seat 0 has a spear, seat 1 a grenade. */
function duel(spots: readonly Vec2[], places: readonly Place[] = [FLOOR], event: EventId = 'dry', rules: Partial<Rules> = {}): State {
  const round = room([...spots, ...FAR].slice(0, 4), places, event);
  Object.assign(round, { rules: { ...rulesOf({ event }), crates: undefined, ...rules } });
  Object.assign(round.players[0], { weapon: 'spear', ammo: SPEAR.shots });
  return round;
}
const spear = (round: State) => round.shots.find(({ kind }) => kind === 'spear');
/** Let go of one wound up this far. */
function toss(round: State, charge = 1) {
  Object.assign(round.players[0], { charge, trigger: 'down' });
  return run(round, 1, [idle]);
}
/** Throw, and go on until this holds. */
function until(round: State, done: () => boolean, inputs: Input[] = [], charge = 1) {
  const events = toss(round, charge);
  for (let i = 0; i < 200 && !done(); i++) {
    events.push(...run(round, 1, inputs));
    check(round);
  }
  expect(done()).toBe(true);
  return events;
}

describe('winding up', () => {
  const thrown = (ticks: number) => {
    const round = duel([vec(500, 605), vec(1500, 605)]);
    const held = run(round, ticks, [{ ...shoot, aim: vec(1, -0.2) }]);
    expect(only(held, 'fire')).toEqual([]);
    const [fired] = only(run(round, 1, [{ ...idle, aim: vec(1, -0.2) }]), 'fire');
    const { x, y } = spear(round)!.velocity;
    return { charge: fired.charge!, speed: Math.hypot(x, y) };
  };

  it('throws once the button comes up, harder the longer it was held', () => {
    const [tap, half, full, longer] = [1, SPEAR.windUp / 2, SPEAR.windUp + 1, SPEAR.windUp * 3].map(thrown);
    expect(tap).toMatchObject({ charge: 0 });
    expect(tap.speed).toBeLessThan(half.speed);
    expect(half.speed).toBeLessThan(full.speed);
    expect(full.charge).toBeCloseTo(1, 5);
    expect(longer).toEqual(full);
  });

  it('starts over after a hit, without throwing', () => {
    const round = duel([vec(500, 605), vec(1500, 605)]);
    run(round, 30, [shoot]);
    explode(round, vec(480, 620), 1, 'grenade');
    expect(only(run(round, 2, [shoot]), 'fire')).toEqual([]);
    expect(round.players[0].charge).toBeLessThan(0.1);
  });

  it('is heavy: a tap drops much more on the way than a full throw', () => {
    const drop = (charge: number) => {
      const round = duel([vec(300, 200), vec(1500, 605)]);
      toss(round, charge);
      const { y } = spear(round)!.position;
      while (spear(round)!.position.x < 600) run(round, 1);
      return spear(round)!.position.y - y;
    };
    expect(drop(1)).toBeLessThan(30);
    expect(drop(0)).toBeGreaterThan(110);
  });

  it('gets a tap about as far as a short lob, however it is aimed', () => {
    const reach = (charge: number) => Math.max(...[0.3, 0.6, 1].map((up) => {
      const round = duel([vec(100, 605), vec(2900, 605), vec(3000, 605), vec(3100, 605)], [block('solid', 0, 620, 3200, 50)]);
      Object.assign(round.players[0], { charge, trigger: 'down' });
      run(round, 1, [{ ...idle, aim: vec(1, -up) }]);
      let far = 0;
      for (let i = 0; i < 100 && spear(round) && !spear(round)!.resting; i++) {
        far = spear(round)!.position.x - 100;
        run(round, 1);
      }
      return far;
    }));
    expect(reach(0)).toBeGreaterThan(260);
    expect(reach(0)).toBeLessThan(360);
    // Nobody clicks for just one tick.
    expect(reach(8 / SPEAR.windUp)).toBeLessThan(reach(0) + 60);
    expect(reach(1)).toBeGreaterThan(1000);
  });

  it('decides how far they come along, and whether they get pinned', () => {
    const taken = (charge: number) => {
      const round = duel([vec(500, 605), vec(600, 605)]);
      until(round, () => !!spear(round)?.carrying, [], charge);
      let ticks = 0;
      for (; spear(round); ticks++) run(round, 1);
      return ticks;
    };
    expect(taken(1)).toBeGreaterThan(taken(0) * 2);
    const round = duel([vec(850, 605), vec(950, 605)], [FLOOR, WALL]);
    toss(round, 0);
    const events = run(round, 60);
    expect(only(events, 'hit').map(({ seat }) => seat)).toEqual([1]);
    expect(only(events, 'lodge').filter(({ victim }) => victim !== undefined)).toEqual([]);
  });
});

describe('whoever a spear hits', () => {
  it('comes along, can do nothing about it, and flies on', () => {
    const round = duel([vec(500, 605), vec(700, 605)]);
    const back: Input = { ...idle, move: -1, jump: true, hook: true, fire: true, aim: vec(-1, 0) };
    until(round, () => !!spear(round)?.carrying);
    const from = round.players[1].position.x;
    const events = run(round, SPEAR.far - 1, [idle, back]);
    expect(spear(round)?.carrying?.seat).toBe(1);
    expect(only(events, 'fire')).toEqual([]);
    expect(only(events, 'jump')).toEqual([]);
    // As fast as anybody at that speed, which in Teeworlds is a little less than it says.
    expect(round.players[1].position.x - from).toBeGreaterThan(900 * 0.93 * (SPEAR.far - 1) / 60);
    run(round, 3, [idle, back]);
    expect(spear(round)).toBeUndefined();
    expect(round.players[1].velocity.x).toBeGreaterThan(300);
    // The button was down all along, so it has to come up first.
    expect(round.players[1].trigger).toBe('spent');
  });

  it('is pinned to a wall for a moment, then free', () => {
    const round = duel([vec(500, 605), vec(800, 605)], [FLOOR, WALL]);
    const events = until(round, () => !!spear(round)?.resting);
    expect(only(events, 'hit').map(({ seat, by, weapon }) => [seat, by, weapon])).toEqual([[1, 0, 'spear']]);
    expect(only(events, 'lodge')).toMatchObject([{ seat: 0, victim: 1 }]);
    const { x } = round.players[1].position;
    expect(1000 - x).toBeLessThan(20);
    run(round, SPEAR.pin - 2, [idle, { ...idle, move: -1 }]);
    expect(round.players[1].position.x).toBeCloseTo(x, 3);
    run(round, 20, [idle, { ...idle, move: -1 }]);
    expect(spear(round)).toBeUndefined();
    expect(round.players[1].position.x).toBeLessThan(x - 10);
  });

  it('flies off the wall when something else hits them', () => {
    const round = duel([vec(500, 605), vec(800, 605)], [FLOOR, WALL]);
    until(round, () => !!spear(round)?.resting);
    run(round, 2);
    explode(round, vec(980, 630), 2, 'grenade');
    run(round, 2);
    expect(spear(round)).toBeUndefined();
    expect(Math.hypot(round.players[1].velocity.x, round.players[1].velocity.y)).toBeGreaterThan(300);
  });

  it('comes off the wall with it when it moves, or breaks', () => {
    for (const how of ['move', 'break'] as const) {
      const round = duel([vec(500, 605), vec(800, 605)], [FLOOR, { ...WALL, kind: 'brittle', tough: true }]);
      until(round, () => !!spear(round)?.resting);
      const { y } = round.players[1].position;
      const wall = round.blocks[1];
      expect(spear(round)?.stuckTo?.block).toBe(wall.id);
      if (how === 'move') wall.y -= 5;
      else wall.broken = true;
      run(round, 1);
      if (how === 'move') expect(round.players[1].position.y).toBeCloseTo(y - 5, 3);
      else expect(spear(round)).toBeUndefined();
    }
  });

  it('is out in the water, for whoever threw it, and the spear is gone', () => {
    const round = duel([vec(500, 605), vec(700, 605)], [block('solid', 0, 620, 800, 50)]);
    const events = until(round, () => !!round.players[1].out);
    expect(only(events, 'splash')).toMatchObject([{ seat: 1, by: 0 }]);
    expect(spear(round)).toBeUndefined();
  });
});

it('sticks in a wall when it misses, hurts nobody there, and goes', () => {
  const round = duel([vec(500, 500), vec(1500, 605)], [FLOOR, WALL]);
  const events = until(round, () => !!spear(round)?.resting);
  expect(only(events, 'lodge')).toMatchObject([{ seat: 0 }]);
  Object.assign(round.players[1], { position: vec(980, 500), velocity: vec() });
  expect(only(run(round, 10), 'hit')).toEqual([]);
  run(round, SPEAR.stick);
  expect(spear(round)).toBeUndefined();
});

it('belongs to a rival who blasts it off the wall', () => {
  const round = duel([vec(500, 500), vec(1500, 605)], [FLOOR, WALL]);
  until(round, () => !!spear(round)?.resting);
  const at = { ...spear(round)!.position };
  explode(round, vec(at.x - 10, at.y + 30), 1, 'grenade');
  run(round, 3);
  expect(spear(round)).toMatchObject({ owner: 1 });
  expect(distance(spear(round)!.position, at)).toBeGreaterThan(20);
});

it('belongs to a rival who hammers it off the wall', () => {
  const round = duel([vec(500, 500), vec(1500, 605)], [FLOOR, WALL]);
  until(round, () => !!spear(round)?.resting);
  const at = { ...spear(round)!.position };
  Object.assign(round.players[1], { weapon: 'hammer', position: vec(at.x - 60, at.y), velocity: vec(), cooldown: 0, trigger: 'up' });
  run(round, 4, [idle, { ...shoot, aim: vec(1, 0) }]);
  expect(spear(round)).toMatchObject({ owner: 1 });
  expect(distance(spear(round)!.position, at)).toBeGreaterThan(20);
});

it('leaves partners alone', () => {
  const round = duel([vec(500, 605), vec(700, 605)], [FLOOR], 'dry', { teams: true });
  toss(round);
  expect(only(run(round, 40), 'hit')).toEqual([]);
});

it('only takes along where hits throw', () => {
  const round = duel([vec(500, 605), vec(700, 605)], [FLOOR], 'dry', { strike: 'out' });
  until(round, () => !!round.players[1].out);
  expect(spear(round)).toBeUndefined();
});

it('lets go when everybody starts over', () => {
  const round = duel([vec(500, 605), vec(700, 605)], [FLOOR], 'playground');
  until(round, () => !!spear(round)?.carrying);
  startAgain(round);
  run(round, 1);
  expect(round.shots).toEqual([]);
});

describe('breakable tiles', () => {
  const SIZE = 32;
  /** Tiles from `x` to the right and from `y` down. */
  const tiles = (x: number, y: number, cols: number, rows: number, tough = false) => Array.from({ length: cols * rows }, (_, i) =>
    ({ ...block('brittle', x + i % cols * SIZE, y + Math.floor(i / cols) * SIZE, SIZE, SIZE), ...(tough && { tough }) }));
  const gone = (round: State) => round.blocks.filter(({ broken }) => broken);
  const layers = (round: State, side: 'x' | 'y') => new Set(gone(round).map(tile => tile[side])).size;
  /** Until it is stuck, or gone. */
  const land = (round: State, charge: number, aim: Vec2 = vec(1, 0)) => {
    Object.assign(round.players[0], { charge, trigger: 'down' });
    const events = run(round, 1, [{ ...idle, aim }]);
    for (let i = 0; i < 90 && spear(round) && !spear(round)!.resting; i++) {
      events.push(...run(round, 1));
      check(round);
    }
    return events;
  };
  const wall = (thick: number, tough = false) => duel([vec(500, 505), vec(300, 605)], [block('solid', 0, 620, 400, 50), block('solid', 400, 520, 130, 40), ...tiles(700, 200, thick, 14, tough)]);
  /** Straight down onto a floor, with solid ground on the left. */
  const floor = (rows: number) => duel([vec(560, 400), vec(300, 605)], [block('solid', 0, 620, 400, 50), ...tiles(400, 620, 12, rows)]);

  it('are smashed one layer deep by half a throw and four by a full one, whichever way it flies', () => {
    for (const [charge, deep] of [[0.1, 0], [0.5, 1], [0.7, 2], [1, 4]]) {
      const across = wall(8);
      land(across, charge);
      expect(layers(across, 'x'), `across ${charge}`).toBe(deep);
      // High up, or the water ends it first.
      const down = duel([vec(560, 100), vec(300, 605)], [block('solid', 0, 620, 400, 50), ...tiles(400, 300, 12, 8)]);
      land(down, charge, vec(0, 1));
      expect(layers(down, 'y'), `down ${charge}`).toBe(deep);
    }
  });

  it('let it fly on behind a thin wall, slower', () => {
    const round = wall(1);
    land(round, 1);
    expect(layers(round, 'x')).toBe(1);
    const thrown = wall(1);
    Object.assign(thrown.players[0], { charge: 1, trigger: 'down' });
    run(thrown, 1, [idle]);
    const before = thrown.shots[0].velocity.x;
    while (!thrown.shots[0].smashed) run(thrown, 1);
    expect(thrown.shots[0].velocity.x).toBeCloseTo(before * SPEAR.keen, 0);
    run(thrown, 5);
    expect(thrown.shots[0].position.x).toBeGreaterThan(700 + SIZE);
  });

  it('leave a hole that somebody falls through, for whoever threw it', () => {
    const round = floor(1);
    Object.assign(round.players[1], { position: vec(560 + 42, 605), velocity: vec() });
    land(round, 1, vec(0, 1));
    expect(gone(round).length).toBeGreaterThan(1);
    Object.assign(round.players[1], { position: vec(gone(round)[0].x + SIZE, 605), velocity: vec() });
    const { y } = round.players[1].position;
    run(round, 30);
    expect(round.players[1].position.y).toBeGreaterThan(y + 40);
  });

  it('shake and fall where it gets stuck, that one tile alone', () => {
    const round = wall(8);
    const events = land(round, 0.5);
    const { block: id } = spear(round)!.stuckTo!;
    expect(only(events, 'crumble')).toMatchObject([{ blocks: [id] }]);
    expect(only(run(round, CRUMBLE_TICKS - 1), 'break')).toEqual([]);
    expect(only(run(round, 2), 'break')).toMatchObject([{ blocks: [id], by: 0 }]);
    expect(spear(round)).toBeUndefined();
  });

  it('do not mind a tap', () => {
    const round = floor(1);
    const events = land(round, 0, vec(0.1, 1));
    expect(only([...events, ...run(round, SPEAR.stick)], 'crumble')).toEqual([]);
    expect(round.blocks.some(({ broken, cracked }) => broken || cracked)).toBe(false);
  });

  it('are not dug up along the floor by a flat throw', () => {
    const round = duel([vec(560, 605), vec(300, 605)], [block('solid', 0, 620, 400, 50), ...tiles(400, 620, 30, 1)]);
    land(round, 1);
    expect(gone(round)).toEqual([]);
  });

  it('stop it and crack when they are tough, and give way to the next one', () => {
    const round = wall(1, true);
    land(round, 1);
    expect(spear(round)?.resting).toBe(true);
    expect(gone(round)).toEqual([]);
    expect(round.blocks.filter(({ cracked }) => cracked)).toHaveLength(1);
    run(round, SPEAR.stick);
    land(round, 1);
    expect(gone(round).length).toBeGreaterThan(0);
  });

  it('owe whoever falls through a shaken one to the thrower', () => {
    const round = wall(8);
    land(round, 0.5);
    const tile = round.blocks.find(({ id }) => id === spear(round)!.stuckTo!.block)!;
    // Nothing else but water below.
    for (const other of round.blocks) if (other.kind === 'brittle' && other !== tile) other.y -= 2000;
    Object.assign(round.players[1], { position: vec(tile.x + 16, tile.y - 15), velocity: vec(), influences: [] });
    const events = [];
    for (let i = 0; i < 200 && !round.players[1].out; i++) events.push(...run(round, 1));
    expect(only(events, 'splash').filter(({ seat }) => seat === 1)).toMatchObject([{ by: 0, how: 'floor' }]);
  });

  describe('with somebody on it', () => {
    const pushed = (thick: number, charge: number, more: readonly Place[] = []) => {
      const round = duel([vec(500, 605), vec(620, 605)], [block('solid', 0, 620, 1600, 50), ...tiles(700, 300, thick, 10), ...more]);
      const events = land(round, charge);
      return { round, events, victim: round.players[1] };
    };

    it('are smashed too, and they come out on the other side', () => {
      const { round, victim } = pushed(2, 1);
      expect(layers(round, 'x')).toBe(2);
      expect(victim.position.x).toBeGreaterThan(700 + 2 * SIZE + 14);
    });

    it('pin them once it has no more force, and hold until the pin ends', () => {
      const { round, events, victim } = pushed(6, 0.5);
      expect(layers(round, 'x')).toBe(1);
      expect(only(events, 'lodge')).toMatchObject([{ victim: 1 }]);
      const tile = round.blocks.find(({ id }) => id === spear(round)!.stuckTo!.block)!;
      const { x } = victim.position;
      while (spear(round)) run(round, 1);
      expect(tile.broken).toBe(false);
      expect(victim.position.x).toBeCloseTo(x, 0);
      run(round, CRUMBLE_TICKS);
      expect(tile.broken).toBe(true);
    });

    it('pin them to solid ground behind it', () => {
      const { round, events } = pushed(1, 1, [block('solid', 700 + SIZE, 300, 64, 320)]);
      expect(layers(round, 'x')).toBe(1);
      expect(only(events, 'lodge')).toMatchObject([{ victim: 1 }]);
    });
  });
});

it.each([[0, false], [0.3, false], [0.45, true], [1, true]])('with light taps, one wound up to %f takes them out: %s', (charge, out) => {
  const round = duel([vec(500, 605), vec(620, 605)], [FLOOR], 'dry', { strike: 'out' });
  Object.assign(round, { physics: physicsOf({ event: 'dry', rules: { physics: { spear: { weak: 0.2 } } } }) });
  const events = until(round, () => !spear(round), [], charge);
  expect(!!round.players[1].out).toBe(out);
  expect(only(events, 'hit').length).toBe(out ? 0 : 1);
});
