import { add, distance, length, scale, sub, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { block, type Place } from './arenas/arena';
import { curveOf, discOf, harms, mine, traceThrow, type Disc } from './boomerangs';
import { FLOOR, idle, only, room, run, setup, shoot } from './fixtures';
import { rulesOf, type Pool, type Rules } from './rules';
import type { Body, State } from './state';
import { BODY_RADIUS, BOOMERANG, CURVE, ORBIT, PARRY, POWERS, SLASH, TILE } from './tuning';
import type { EventId, Input, ModId } from './types';
import { deal, equip } from './weapons';

const MODE = { loadout: ['boomerang'], endless: true, strike: 'out', crates: undefined } satisfies Partial<Rules>;
const far = vec(1800, 606);

function duel(positions: readonly Vec2[], places?: readonly Place[], rules: Partial<Rules> = MODE, event: EventId = 'dry'): State {
  const round = room(positions, places, event);
  Object.assign(round, { rules: { ...rulesOf({ event }), ...rules } });
  deal(round);
  return round;
}
const input = (seat: number, change: Partial<Input>): Input[] => Object.assign([], { [seat]: { ...idle, ...change } });
/** Hold for this long and let go. */
const press = (round: State, ticks: number, aim = vec(1, 0), seat = 0) =>
  [...run(round, ticks, input(seat, { aim, fire: true })), ...run(round, 1, input(seat, { aim }))];
const tap = (round: State, aim = vec(1, 0), seat = 0) => press(round, 3, aim, seat);
const toss = (round: State, aim = vec(1, 0), seat = 0) => press(round, BOOMERANG.windUp + 1, aim, seat);
const actions = (events: ReturnType<typeof run>, seat = 0) => only(events, 'boomerang').filter(event => event.seat === seat).map(({ action }) => action);

/** One that is out there already, so not in its owner's hand. */
function put(round: State, position: Vec2, velocity = vec(), owner = 0, more: Partial<Disc> = {}): Disc {
  const disc: Disc = { id: round.nextId++, kind: 'boomerang', owner, position, velocity, age: 5, charge: 1, turnAt: 60, bounces: 0, struck: [], ...more };
  round.shots.push(disc);
  round.players[owner].hand = 0;
  return disc;
}
const lying = { resting: true, turnAt: 0, age: 0 };
const stray = { ...lying, stray: true };

describe('a slash', () => {
  it('comes from a short press, and a longer one throws', () => {
    const round = duel([vec(300, 606), far]);
    const events = press(round, SLASH.tap);
    expect(only(events, 'slash')).toEqual([{ type: 'slash', seat: 0, position: vec(300, 606), aim: vec(1, 0) }]);
    expect(only(events, 'fire')).toEqual([]);
    expect(round.players[0]).toMatchObject({ hand: 1, slashAt: round.tick });
    run(round, 60);
    expect(only(press(round, SLASH.tap + 1), 'fire')).toHaveLength(1);
    expect(round.players[0].hand).toBe(0);
  });

  it('stays a throw when a hit takes the wind-up away', () => {
    const round = duel([vec(300, 606), far]);
    run(round, 30, [shoot]);
    round.players[0].charge = 0;
    expect(only(run(round, 1), 'fire')).toHaveLength(1);
  });

  it('cuts whoever is near and in front, and nobody else', () => {
    const outcome = (spot: Vec2, places?: Place[]) => {
      const round = duel([vec(500, 606), spot, far], places);
      for (const body of round.players) body.velocity = vec();
      return only([...tap(round), ...run(round, SLASH.lead + SLASH.ticks)], 'splash');
    };
    expect(outcome(vec(580, 606))).toEqual([{ type: 'splash', seat: 1, by: 0, how: 'cut', trick: 'slash', position: expect.anything() }]);
    expect(outcome(vec(620, 606))).toEqual([]);
    expect(outcome(vec(430, 606))).toEqual([]);
    expect(outcome(vec(580, 606), [FLOOR, block('solid', 535, 500, 20, 120)])).toEqual([]);
  });

  it('is dangerous for a moment, and then the hand needs a rest', () => {
    const at = (age: number) => {
      const round = duel([vec(500, 606), far, vec(1700, 606)]);
      tap(round);
      run(round, age - 1);
      round.players[1].position = vec(570, 606);
      return only(run(round, 1), 'splash').length;
    };
    const dangerous = Array.from({ length: 12 }, (_, age) => age).filter(age => age && at(age));
    expect(dangerous).toEqual([3, 4, 5, 6, 7]);

    const round = duel([vec(500, 606), far]);
    tap(round);
    const again = run(round, 100, [shoot]).length;
    expect(again).toBe(0);
    const spam = duel([vec(500, 606), far]);
    let swings = 0;
    for (let i = 0; i < 120; i++) swings += only(run(spam, 1, i % 4 < 2 ? [shoot] : []), 'slash').length;
    expect(swings).toBeLessThanOrEqual(5);
    expect(swings).toBeGreaterThan(2);
  });

  it('pushes both apart when two swing at each other, also a few ticks later', () => {
    for (const late of [0, 1, 2]) {
      const round = duel([vec(500, 606), vec(570, 606), far]);
      const both = (i: number): Input[] => [{ ...idle, fire: i < 3 }, { ...idle, aim: vec(-1, 0), fire: i >= late && i < 3 + late }];
      const events = Array.from({ length: 20 }, (_, i) => run(round, 1, both(i))).flat();
      expect(only(events, 'splash')).toEqual([]);
      expect([actions(events, 0), actions(events, 1)]).toEqual([['clash'], ['clash']]);
      expect(distance(round.players[0].position, round.players[1].position)).toBeGreaterThan(120);
    }
  });

  it('cuts a weak tile and only cracks a tough one, but not the floor under your feet', () => {
    const wall = (tough: boolean) => [0, 1, 2].map(i => ({ ...block('brittle', 550, 524 + i * TILE, TILE), tough }));
    const foam = Array.from({ length: 20 }, (_, i) => block('brittle', 300 + i * TILE, 620, TILE));
    const cut = duel([vec(500, 606), far], [...foam, ...wall(false)]);
    expect(only([...tap(cut), ...run(cut, 8)], 'break')).toHaveLength(1);
    const cracked = duel([vec(500, 606), far], [FLOOR, ...wall(true)]);
    const events = [...tap(cracked), ...run(cracked, 8)];
    expect([only(events, 'break').length, only(events, 'crack').length]).toEqual([0, 1]);
    const bare = duel([vec(500, 606), far], foam);
    expect(only([...tap(bare), ...run(bare, 8)], 'break')).toEqual([]);
  });

  it('knocks rivals away with one from a crate, and landing it uses one up', () => {
    const round = room([vec(500, 606), vec(580, 606)]);
    equip(round.players[0], 'boomerang');
    const events = [...tap(round), ...run(round, 8)];
    expect(only(events, 'splash')).toEqual([]);
    expect(only(events, 'hit')).toHaveLength(1);
    expect(only(events, 'hit')[0].power).toBeGreaterThan(600);
    expect(round.players[0].ammo).toBe(BOOMERANG.shots - 1);
    round.players[0].ammo = 1;
    run(round, 40);
    round.players[1].position = add(round.players[0].position, vec(60, 0));
    tap(round);
    run(round, 8);
    expect(round.players[0]).toMatchObject({ weapon: 'grenade', hand: undefined });
  });

  it('ends with whoever swings, and with the round', () => {
    const round = duel([vec(500, 606), vec(700, 606), far]);
    tap(round);
    round.players[0].taken = { by: 2, how: 'cut' };
    run(round, 1);
    expect(round.players[0].hand).toBeUndefined();
    round.players[1].position = vec(500, round.water! - 20);
    expect(only(run(round, 8), 'splash').filter(({ how }) => how === 'cut')).toEqual([]);

    const over = duel([vec(500, 606), vec(570, 606), far]);
    tap(over);
    over.over = true;
    expect(only(run(over, 8), 'splash')).toEqual([]);
  });
});

describe('a parry', () => {
  /** Seat 1 threw at seat 0, who swings with this many ticks to go. */
  const incoming = (places?: Place[]) => {
    const round = duel([vec(500, 606), vec(1100, 606), vec(100, 606)], places);
    const disc = put(round, vec(760, 606), vec(-1300, 0), 1);
    round.players[0].charge = 0;
    round.players[0].woundAt = round.tick;
    round.players[0].trigger = 'down';
    return { round, disc };
  };

  it('sends it back at its thrower, faster, and cuts them down', () => {
    const { round, disc } = incoming();
    const events = run(round, 12);
    expect(actions(events, 0)).toEqual(['parry']);
    expect(disc).toMatchObject({ owner: 1, sentBy: 0, hunting: true });
    expect(disc.velocity.x).toBeCloseTo(1300 * PARRY.faster);
    expect(harms(round, disc, 1)).toBe(true);
    expect(harms(round, disc, 0)).toBe(false);
    expect(only(run(round, 40), 'splash')).toEqual([expect.objectContaining({ seat: 1, by: 0, how: 'cut', trick: 'parry' })]);
  });

  it('cannot be called off by its owner, who may catch it once it has passed them', () => {
    const { round, disc } = incoming();
    run(round, 14);
    expect(actions(run(round, 1, input(1, { fire: true })), 1)).toEqual([]);
    // Over it.
    round.players[1].position = vec(1100, 480);
    while (disc.position.x < 1160) {
      run(round, 1);
      round.players[1].position = vec(1100, 480);
    }
    expect(harms(round, disc, 1)).toBe(false);
    expect(harms(round, disc, 2)).toBe(true);
    const events = run(round, 150);
    expect(only(events, 'splash')).toEqual([]);
    expect(actions(events, 1)).toContain('catch');
    expect(round.players[1].hand).toBe(1);
  });

  it('is over for its owner once it hits a wall', () => {
    const { round, disc } = incoming([FLOOR, block('solid', 900, 300, 40, 320)]);
    run(round, 60);
    expect(harms(round, disc, 1)).toBe(false);
  });

  it('goes back and forth, faster every time up to a limit', () => {
    const round = duel([vec(500, 606), vec(1100, 606), far]);
    const disc = put(round, vec(700, 606), vec(-1300, 0), 1);
    round.players[1].hand = 1;
    const speeds: number[] = [];
    for (let i = 0; i < 200 && speeds.length < 5; i++) {
      for (const seat of [0, 1]) Object.assign(round.players[seat], { swing: { aim: vec(seat ? -1 : 1, 0), struck: [] }, slashAt: round.tick, position: vec(seat ? 1100 : 500, 606), velocity: vec() });
      if (only(run(round, 1), 'boomerang').some(({ action }) => action === 'parry')) speeds.push(length(disc.velocity));
    }
    expect(speeds.map(Math.round)).toEqual([1625, 2000, 2000, 2000, 2000]);
    expect(only(round.events, 'splash')).toEqual([]);
  });

  it('needs the right moment and the right side', () => {
    const { round } = incoming();
    round.players[0].aim = vec(-1, 0);
    const events = run(round, 20, input(0, { aim: vec(-1, 0) }));
    expect(only(events, 'splash')).toEqual([expect.objectContaining({ seat: 0, by: 1 })]);
  });
});

describe('a curveball', () => {
  /** Turn by this much in every one of the last ticks before letting go. */
  function flick(round: State, end: Vec2, turn: number, ticks: number): void {
    const angle = Math.atan2(end.y, end.x);
    const aim = (left: number) => vec(Math.cos(angle - turn * left), Math.sin(angle - turn * left));
    run(round, BOOMERANG.windUp, [{ ...shoot, aim: aim(ticks) }]);
    for (let left = ticks - 1; left > 0; left--) run(round, 1, [{ ...shoot, aim: aim(left) }]);
    run(round, 1, [{ ...idle, aim: end }]);
  }

  it('comes from a flick, the way it went', () => {
    for (const way of [1, -1]) {
      const round = duel([vec(300, 606), far]);
      flick(round, vec(0.6, -0.8), way * 0.25, 4);
      expect(discOf(round, 0)!.curve).toBeCloseTo(way);
    }
    // A stick that snaps over in two ticks.
    const round = duel([vec(300, 606), far]);
    flick(round, vec(0, -1), 0.7, 2);
    expect(discOf(round, 0)!.curve).toBeGreaterThan(0.9);
  });

  it('does not come from a shaky hand, or from following somebody', () => {
    const round = duel([vec(300, 606), far]);
    for (let i = 0; i < 60; i++) run(round, 1, [{ ...shoot, aim: vec(1, i % 2 ? 0.1 : -0.1) }]);
    expect(curveOf(round.players[0])).toBe(0);
    // Somebody runs past 180 away, at 600 a second.
    for (let i = 0; i < 60; i++) run(round, 1, [{ ...shoot, aim: vec(i * 10 - 300, -180) }]);
    expect(Math.abs(curveOf(round.players[0]))).toBe(0);
  });

  it('gets round a trunk and hits somebody behind it, which steering alone does not', () => {
    const trunk = [FLOOR, block('solid', 560, 492, 64, 128)];
    const hits = (aim: Vec2, curve: number) => {
      const round = duel([vec(300, 606), vec(800, 606), far], trunk);
      return traceThrow(round, 0, aim, 1, curve).some(spot => distance(spot, round.players[1].position) < BOOMERANG.reach + BODY_RADIUS);
    };
    const angles = Array.from({ length: 60 }, (_, i) => -i * Math.PI / 120).map(angle => vec(Math.cos(angle), Math.sin(angle)));
    const good = angles.filter(aim => hits(aim, 0.8));
    expect(good.length).toBeGreaterThan(1);
    expect(angles.filter(aim => hits(aim, 0))).toEqual([]);

    const round = duel([vec(300, 606), vec(800, 606), far], trunk);
    flick(round, good[Math.floor(good.length / 2)], (CURVE.still + 0.8 * (CURVE.full - CURVE.still)) / 4, 4);
    expect(only(run(round, 50), 'splash')).toEqual([expect.objectContaining({ seat: 1, by: 0, trick: 'curve' })]);
  });

  it('flies as traced', () => {
    const round = duel([vec(400, 606), far]);
    flick(round, vec(0.5, -0.8), 0.3, 4);
    const { aim } = round.players[0];
    const path = traceThrow(round, 0, aim, 1, 1);
    // The throw itself flew its first tick already. The one before let go from where they stood.
    run(round, 12, [{ ...idle, aim }]);
    expect(distance(discOf(round, 0)!.position, path[13])).toBeLessThan(1);
  });
});

describe('circling', () => {
  /** Held on since the press that called it. */
  function orbiting(places?: Place[], others: Vec2[] = [far], rules = MODE): { round: State; disc: Disc; owner: Body } {
    const round = duel([vec(500, 500), ...others], places ?? [block('solid', 440, 514, 120, 20), { ...FLOOR, x: 1600 }], rules);
    const disc = put(round, vec(900, 500), vec(), 0, { velocity: vec(300, 0) });
    const events = run(round, 40, [shoot]);
    expect(actions(events)).toEqual(['recall', 'orbit']);
    return { round, disc, owner: round.players[0] };
  }

  it('goes round at the same distance, is not in the hand, and gets caught in the end', () => {
    const { round, disc, owner } = orbiting();
    round.blocks = [];
    owner.velocity = vec(0, -400);
    expect(disc.orbiting).toBe(true);
    expect(owner.hand).toBe(0);
    let furthest = 0;
    const events = [];
    for (let i = 0; i < ORBIT.ticks + 5; i++) {
      events.push(...run(round, 1, [shoot]));
      if (disc.orbiting && round.shots.includes(disc)) furthest = Math.max(furthest, distance(disc.position, owner.position));
    }
    expect(furthest).toBeCloseTo(ORBIT.radius, 0);
    expect(actions(events)).toEqual(['catch']);
    expect(owner.hand).toBe(1);
    // Still the same press: it does nothing more.
    run(round, 30, [shoot]);
    expect(owner.charge).toBeUndefined();
  });

  it('cuts whoever comes near, but not through a wall', () => {
    const { round } = orbiting();
    round.players[1].position = vec(600, 470);
    expect(only(run(round, 25, [shoot]), 'splash')).toEqual([expect.objectContaining({ seat: 1, by: 0, trick: 'orbit' })]);

    const shut = orbiting([block('solid', 440, 514, 120, 20), block('solid', 440, 400, 120, 20), { ...FLOOR, x: 1600 }]);
    let inside = 0;
    for (let i = 0; i < 60; i++) {
      run(shut.round, 1, [shoot]);
      const { x, y } = shut.disc.position;
      if (x > 440 && x < 560 && (y > 514 && y < 534 || y > 400 && y < 420)) inside++;
      shut.round.players[1].position = vec(500, 560);
      shut.round.players[1].velocity = vec();
    }
    expect(inside).toBe(0);
    expect(shut.disc.orbiting).toBe(true);
    expect(shut.round.players[1].out).toBeUndefined();
  });

  it('is flung at full strength where its owner aims', () => {
    const { round, disc, owner } = orbiting();
    const events = run(round, 1, [{ ...idle, aim: vec(1, 0) }]);
    expect(actions(events)).toEqual(['fling']);
    expect(disc.velocity.x).toBeCloseTo(BOOMERANG.fast);
    expect(disc.position.y).toBeCloseTo(owner.position.y);
    expect(disc).toMatchObject({ charge: 1, orbiting: undefined, returning: undefined });
    expect(actions(run(round, 200))).toEqual(['catch']);
  });

  it('is only caught after a tap', () => {
    const round = duel([vec(500, 606), far]);
    put(round, vec(570, 606), vec());
    expect(actions([...run(round, 5, [shoot]), ...run(round, 10)])).toEqual(['recall', 'orbit', 'catch']);
  });

  it('meets a rival throw, which knocks both away, and so does a slash', () => {
    const { round, disc } = orbiting();
    disc.angle = 0;
    const throwAt = put(round, vec(620, 500), vec(-1200, 0), 1);
    const events = run(round, 8, [shoot]);
    expect(actions(events, 1)).toContain('clash');
    expect(only(events, 'splash')).toEqual([]);
    expect(throwAt.velocity.x).toBeGreaterThan(-1000);
    expect(disc.orbiting).toBeUndefined();

    const cut = orbiting();
    // Above the floor, and on its way down to them.
    cut.disc.angle = -0.7;
    Object.assign(cut.round.players[1], { position: vec(640, 500), swing: { aim: vec(-1, 0), struck: [] }, slashAt: cut.round.tick });
    const met = run(cut.round, 6, [shoot]);
    expect(actions(met)).toContain('clash');
    expect(only(met, 'splash')).toEqual([]);
  });

  it('ends when its owner is out, and does not follow them back to their spot', () => {
    const { round } = orbiting();
    round.players.push(...room([far, far, far]).players.slice(2));
    round.players[0].taken = { by: 1, how: 'cut' };
    run(round, 2, [shoot]);
    expect(round.shots).toEqual([]);

    const paint = duel([vec(500, 500), vec(960, 300)], [{ ...FLOOR, y: 514 }], MODE, 'paint');
    const disc = put(paint, vec(560, 500), vec(-500, 0), 0, { returning: true });
    paint.players[0].trigger = 'spent';
    run(paint, 2, [shoot]);
    expect(disc.orbiting).toBe(true);
    paint.players[0].taken = { by: 1, how: 'cut' };
    run(paint, 2, [shoot]);
    expect(disc.orbiting).toBeUndefined();
    expect(paint.players[0].hand! + mine(paint, 0).length).toBe(1);
  });

  it('lets go of the last one when the round is over, without a throw', () => {
    const { round } = orbiting();
    round.over = true;
    expect(actions(run(round, 60, [shoot]))).toEqual(['catch']);
  });
});

describe('stealing', () => {
  it('takes a while, and then anybody may walk over it', () => {
    const round = duel([vec(300, 606), vec(900, 606), far]);
    const disc = put(round, vec(900, 606), vec(), 0, lying);
    expect(actions(run(round, BOOMERANG.stray - 1))).toEqual([]);
    expect(actions(run(round, 1))).toEqual(['stray']);
    // Gone in the same tick: they stood on it.
    expect(actions(round.events as never, 1)).toEqual(['steal']);
    expect(round.shots).not.toContain(disc);
    expect(round.players[1].hand).toBe(2);
    expect(round.players[0]).toMatchObject({ hand: 0, reload: BOOMERANG.fresh });
    run(round, BOOMERANG.fresh);
    expect(round.players[0].hand).toBe(1);
  });

  it('works by hook, unless its owner calls it first', () => {
    const lineUp = () => {
      const round = duel([vec(300, 606), vec(1000, 606), far]);
      put(round, vec(700, 606), vec(), 0, stray);
      return round;
    };
    const hook = input(1, { aim: vec(-1, 0), hook: true });
    const taken = lineUp();
    expect(actions(run(taken, 45, hook), 1)).toEqual(['steal']);
    expect(taken.players[1].hand).toBe(2);

    const called = lineUp();
    while (called.players[1].reeling === undefined) run(called, 1, hook);
    const events = [...run(called, 1, [shoot, ...hook.slice(1)]), ...run(called, 60, hook)];
    expect(actions(events)).toEqual(['recall', 'catch']);
    expect(called.players[1]).toMatchObject({ hand: 1, reeling: undefined });
  });

  it('goes to the nearest of two, by luck when they are just as near, and to one only', () => {
    const near = duel([vec(300, 606), vec(880, 606), vec(910, 606)]);
    put(near, vec(900, 606), vec(), 0, stray);
    run(near, 1);
    expect(near.players.map(({ hand }) => hand)).toEqual([0, 1, 2]);
    const winners = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const tie = duel([vec(300, 606), vec(870, 606), vec(930, 606)]);
      tie.random = i * 7919;
      put(tie, vec(900, 606), vec(), 0, stray);
      run(tie, 1);
      expect(tie.players[1].hand! + tie.players[2].hand!).toBe(3);
      winners.add(tie.players[1].hand!);
    }
    expect(winners.size).toBe(2);
  });

  it('stops at three each, counting those out there', () => {
    const round = duel([vec(300, 606), vec(900, 606), far]);
    round.players[1].hand = 2;
    put(round, vec(900, 606), vec(), 0, stray);
    put(round, vec(1500, 606), vec(), 1, lying);
    round.players[1].hand = 2;
    expect(actions(run(round, 5), 1)).toEqual([]);
    expect(mine(round, 0)).toHaveLength(1);
  });

  it('gives several throws in a row, and one press with an empty hand calls them all', () => {
    const round = duel([vec(300, 606), far], undefined, { ...MODE, hurt: false });
    round.players[0].hand = 2;
    toss(round, vec(1, -0.1));
    expect(round.players[0].hand).toBe(1);
    // No recall while there is one in hand.
    const events = press(round, BOOMERANG.next + SLASH.tap + 2, vec(1, -0.2));
    expect(only(events, 'fire')).toHaveLength(1);
    expect(actions(events)).toEqual([]);
    expect(mine(round, 0)).toHaveLength(2);
    expect(actions([...run(round, 1, [shoot]), ...run(round, 90)]).filter(action => action !== 'orbit')).toEqual(['recall', 'recall', 'catch', 'catch']);
    expect(round.players[0].hand).toBe(2);
  });

  it('does not pass the old crate timer to a stolen boomerang', () => {
    const round = room([vec(300, 606), vec(900, 606), far]);
    equip(round.players[0], 'boomerang');
    const thief = round.players[1];
    equip(thief, 'grenade', 'freeze');
    thief.kitUntil = round.tick + 2;
    put(round, thief.position, vec(), 0, stray);
    expect(actions(run(round, 3), 1)).toEqual(['steal']);
    expect(thief).toMatchObject({ weapon: 'boomerang', ammo: 1, mod: undefined });
  });

  it('arms somebody with another weapon for one throw, except where theirs never runs out', () => {
    const lineUp = (rules: Partial<Rules>) => {
      const round = room([vec(300, 606), vec(900, 606), far]);
      Object.assign(round.rules, rules);
      deal(round);
      equip(round.players[0], 'boomerang');
      put(round, vec(900, 606), vec(), 0, stray);
      run(round, 1);
      return round.players[1];
    };
    expect(lineUp({})).toMatchObject({ weapon: 'boomerang', ammo: 1, hand: 1 });
    expect(lineUp({ endless: true, loadout: ['hammer'] }).weapon).toBe('hammer');
  });
});

describe('specials', () => {
  it('restores an endless modified kit after throwing the last crate disc', () => {
    const round = duel([vec(300, 606), far], undefined, {
      ...MODE, loadout: [{ weapon: 'boomerang', mod: 'bomb' }], crates: { ...rulesOf({ event: 'dry' }).crates!, shots: 1 },
    });
    round.crates.push({ id: 99, weapon: 'boomerang', mod: 'triple', position: vec(300, 590), falling: false });
    run(round, 1);
    expect(round.players[0]).toMatchObject({ mod: 'triple', ammo: 1 });
    toss(round);
    expect(round.players[0]).toMatchObject({ mod: 'bomb', ammo: Infinity });
  });

  const armed = (mod: ModId, positions: readonly Vec2[], places?: readonly Place[], rules: Partial<Rules> = MODE) => {
    const round = duel(positions, places, rules);
    round.players[0].mod = mod;
    return round;
  };

  it('come from a crate, and change nothing about what is in hand', () => {
    const round = duel([vec(300, 606), far]);
    round.players[0].hand = 2;
    round.crates.push({ id: 99, weapon: 'boomerang', mod: 'big', position: vec(300, 590), falling: false });
    expect(only(run(round, 1), 'pickup')).toEqual([{ type: 'pickup', seat: 0, weapon: 'boomerang', mod: 'big' }]);
    run(round, 500);
    expect(round.players[0]).toMatchObject({ hand: 2, mod: 'big' });
    toss(round);
    expect(discOf(round, 0)!.mod).toBe('big');
    expect(round.players[0].mod).toBeUndefined();
    run(round, 160);
    toss(round);
    expect(mine(round, 0).some(({ mod }) => mod)).toBe(false);
  });

  it('are dealt by the round, and only where the rules have any', () => {
    const mods = (pool: Pool) => {
      const round = duel([vec(300, 606), far]);
      Object.assign(round.rules, { crates: { pool, most: 40, first: [0, 0], gap: [1, 0], from: 0 } });
      round.crateSpots = [900, 1000];
      round.nextCrate = 0;
      run(round, 40);
      return new Set(round.crates.map(({ mod }) => mod));
    };
    const specials: Pool = (['triple', 'big', 'bomb'] as const).map(mod => ({ weapon: 'boomerang', mod }));
    expect(mods(specials)).toEqual(new Set(['triple', 'big', 'bomb']));
    expect(mods(['boomerang'])).toEqual(new Set([undefined]));
  });

  it('triple: a fan of three, and one of them stays', () => {
    const round = armed('triple', [vec(300, 606), far], undefined, { ...MODE, hurt: false });
    toss(round, vec(1, -0.5));
    run(round, 15, input(0, { aim: vec(1, -0.5) }));
    const discs = mine(round, 0);
    expect(discs.map(({ extra }) => !!extra).sort()).toEqual([false, true, true]);
    const [middle, a, b] = discs.map(({ velocity }) => Math.atan2(velocity.y, velocity.x));
    expect([a - middle, b - middle].map(Math.abs)).toEqual([expect.closeTo(POWERS.fan), expect.closeTo(POWERS.fan)]);
    run(round, 200);
    expect(round.shots).toEqual([]);
    expect(round.players[0].hand).toBe(1);
  });

  it('triple: extra ones that stop are gone', () => {
    const round = armed('triple', [vec(300, 606), far], [FLOOR, block('solid', 700, 0, 40, 620)]);
    toss(round);
    run(round, 100);
    expect(mine(round, 0).filter(({ extra }) => extra)).toEqual([]);
    expect(mine(round, 0)).toHaveLength(1);
  });

  it('big: reaches twice as far and goes through tough tiles', () => {
    const wall = [0, 1, 2, 3].map(i => ({ ...block('brittle', 700, 492 + i * TILE, TILE), tough: true }));
    const round = armed('big', [vec(300, 606), vec(900, 540), far], [FLOOR, ...wall, block('solid', 910, 554, 80, 20)]);
    const events = [...toss(round), ...run(round, 45)];
    expect(only(events, 'break')).not.toEqual([]);
    expect(only(events, 'splash').map(({ seat }) => seat)).toEqual([1]);
    const plain = duel([vec(300, 606), vec(900, 540), far], [FLOOR, block('solid', 910, 554, 80, 20)]);
    expect(only([...toss(plain), ...run(plain, 45)], 'splash')).toEqual([]);
  });

  it('a tough tile cracks and sends a normal one back', () => {
    const wall = [0, 1, 2].map(i => ({ ...block('brittle', 700, 524 + i * TILE, TILE), tough: true }));
    const round = duel([vec(300, 606), far], [FLOOR, ...wall]);
    const events = [...toss(round), ...run(round, 120)];
    expect(only(events, 'crack')).toHaveLength(1);
    expect(only(events, 'break')).toEqual([]);
    expect(actions(events).slice(0, 2)).toEqual(['bounce', 'catch']);
  });

  describe('bomb', () => {
    const blasts = (events: ReturnType<typeof run>) => only(events, 'blast').filter(({ weapon }) => weapon === 'boomerang');

    it('goes off on a rival, a wall, a press, or at the end of its flight, and leaves a normal one', () => {
      const wall = [FLOOR, block('solid', 700, 0, 40, 620)];
      const cases: [Vec2, Place[] | undefined, boolean][] = [[vec(700, 606), undefined, false], [far, wall, false], [far, undefined, true], [far, undefined, false]];
      for (const [rival, places, early] of cases) {
        const round = armed('bomb', [vec(300, 606), rival, vec(1850, 606)], places);
        const events = [...toss(round), ...run(round, 10), ...run(round, 1, early ? [shoot] : []), ...run(round, 60)];
        expect(blasts(events)).toEqual([expect.objectContaining({ owner: 0, radius: POWERS.blast })]);
        expect(round.shots).toHaveLength(1);
        expect(round.shots[0]).toMatchObject({ resting: true, mod: undefined });
      }
    });

    it('takes out rivals in plain view and only throws its owner', () => {
      const wall = block('solid', 800, 400, 20, 220);
      const round = armed('bomb', [vec(560, 606), vec(700, 606), vec(860, 606), far], [FLOOR, wall]);
      const events = [...toss(round), ...run(round, 6)];
      expect(only(events, 'splash').map(({ seat, by, how }) => [seat, by, how])).toEqual([[1, 0, 'cut']]);
      expect(only(events, 'hit')).toEqual([expect.objectContaining({ seat: 0, by: 0 })]);
    });

    it('belongs to whoever parried it', () => {
      const round = duel([vec(500, 606), vec(1000, 606), far]);
      put(round, vec(620, 606), vec(-1300, 0), 1, { mod: 'bomb' });
      Object.assign(round.players[0], { swing: { aim: vec(1, 0), struck: [] }, slashAt: round.tick });
      run(round, 4);
      const events = run(round, 40, input(1, { fire: true }));
      expect(blasts(events)).toEqual([expect.objectContaining({ owner: 0 })]);
      expect(only(events, 'splash')).toEqual([expect.objectContaining({ seat: 1, by: 0 })]);
    });

    it('only throws people about where one hit is not enough', () => {
      const round = room([vec(300, 606), vec(700, 606)]);
      equip(round.players[0], 'boomerang');
      round.players[0].mod = 'bomb';
      const events = [...toss(round), ...run(round, 40)];
      expect(only(events, 'splash')).toEqual([]);
      expect(only(events, 'hit').some(({ seat }) => seat === 1)).toBe(true);
    });
  });
});

describe('tricks', () => {
  it('tell a bank shot and one from behind from a plain one', () => {
    const plain = duel([vec(300, 606), vec(900, 606), far]);
    expect(only([...toss(plain), ...run(plain, 40)], 'splash')[0]).not.toHaveProperty('trick');
    const back = duel([vec(300, 606), vec(600, 606), far]);
    put(back, vec(900, 606), vec(-1000, 0), 0, { returning: true });
    expect(only(run(back, 30), 'splash')[0].trick).toBe('back');
    const bank = duel([vec(300, 606), vec(700, 380), far], [FLOOR, block('solid', 610, 394, 80, 20), block('solid', 900, 0, 40, 620)]);
    const spot = vec(900, 480);
    put(bank, vec(700, 610), scale(sub(spot, vec(700, 580)), 6), 0, { turnAt: 200 });
    bank.players[0].aim = vec(1, -0.5);
    expect(only(run(bank, 40, [{ ...idle, aim: vec(-1, -0.5) }]), 'splash')[0]?.trick).toBe('bank');
  });
});

describe('the hand', () => {
  it('is known for everyone with a boomerang, and nobody else', () => {
    const round = duel([vec(300, 606), far]);
    expect(round.players[0].hand).toBe(1);
    toss(round);
    expect(round.players[0].hand).toBe(0);
    run(round, 160);
    expect(round.players[0].hand).toBe(1);
    equip(round.players[0], 'hammer');
    expect(round.players[0].hand).toBeUndefined();
    equip(round.players[0], 'boomerang');
    expect(round.players[0].hand).toBe(1);
  });

  it('drops a wind-up, and what is out there, with the weapon', () => {
    const round = room([vec(300, 606), far]);
    equip(round.players[0], 'boomerang');
    Object.assign(round.players[0], { ammo: 4, hand: 2 });
    toss(round, vec(1, -0.3));
    run(round, 20, [shoot]);
    expect(round.players[0].charge).toBeGreaterThan(0);
    round.crates.push({ id: 99, weapon: 'hammer', position: vec(300, 590), falling: false });
    expect(actions(run(round, 1, [shoot]))).toEqual(['lost']);
    expect(round.players[0]).toMatchObject({ weapon: 'hammer', hand: undefined, charge: undefined });
    expect(only(run(round, 5), 'fire')).toEqual([]);
  });
});

describe('any mix', () => {
  const RULES: [EventId, 'grove' | 'range' | 'court' | 'canvas', Partial<Rules>][] = [
    ['dry', 'grove', { ...MODE }],
    ['catch', 'range', { loadout: ['boomerang'], endless: true }],
    ['volley', 'court', { loadout: ['boomerang'], hurt: true }],
    ['paint', 'canvas', { ...MODE }],
  ];
  const mash = (i: number, seat: number): Input => ({
    move: Math.sign(Math.sin(i / 40 + seat)), aim: vec(Math.cos(i / (9 + seat) + seat), Math.sin(i / 14 + seat) - 0.2), jump: i % (50 + seat) === 0,
    hook: i % 90 < 30, fire: i % (70 + seat * 9) < 35 || i % 31 < 5,
  });

  it.each(RULES)('%s on %s keeps the count, and a copy plays on just the same', (event, arena, rules) => {
    const pool: Pool = (['triple', 'big', 'bomb'] as const).map(mod => ({ weapon: 'boomerang', mod }));
    const crates = { pool, most: 2, first: [60, 0] as const, gap: [120, 0] as const, from: 70 };
    for (let seed = 1; seed <= 4; seed++) {
      let round = createRound({ ...setup(event, arena, seed), rules: { ...rules, crates } }) as State;
      let copy = structuredClone(round);
      const seen = new Set<string>();
      for (let i = 0; i < 1500; i++) {
        const inputs = [0, 1, 2, 3].map(seat => mash(i, seat));
        step(round, inputs);
        step(copy, inputs);
        if (i % 97 === 0) {
          expect(copy).toEqual(round);
          copy = structuredClone(round);
        }
        for (const found of round.events) seen.add(found.type === 'boomerang' ? found.action : found.type);
        for (const player of round.players) {
          expect(player.hand === undefined).toBe(player.weapon !== 'boomerang');
          expect((player.hand ?? 0) + mine(round, player.seat).filter(({ extra }) => !extra).length).toBeLessThanOrEqual(BOOMERANG.most);
        }
        for (const { position, velocity } of round.shots) expect(Number.isFinite(position.x + position.y + velocity.x + velocity.y)).toBe(true);
      }
      expect(copy).toEqual(round);
      expect([...seen]).toEqual(expect.arrayContaining(['slash', 'fire']));
      round = copy;
    }
  });
});

it('knows how far a flick has to turn', () => {
  // Following somebody turns a third of what counts, a flick of a quarter turn all of it.
  expect(CURVE.still).toBeGreaterThan(3.3 * CURVE.window / 60);
  expect(CURVE.full).toBeLessThan(Math.PI / 2);
});
