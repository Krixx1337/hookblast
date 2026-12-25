import { distance, length, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { block, deck, type Place } from './arenas/arena';
import { discOf, forsake } from './boomerangs';
import { deflect, explode, hit } from './combat';
import { FLOOR, idle, only, room, run, setup, shoot } from './fixtures';
import { rulesOf, type Rules } from './rules';
import type { State } from './state';
import { BOOMERANG, CRATE, SLASH, TILE } from './tuning';
import type { EventId, Input } from './types';
import { deal, equip } from './weapons';

const MODE = { loadout: ['boomerang'], endless: true, strike: 'out', crates: undefined } satisfies Partial<Rules>;
const far = vec(1800, 606);

/** A room where everyone has the mode's own boomerang. */
function duel(positions: readonly Vec2[], places?: readonly Place[], event: EventId = 'dry', rules: Partial<Rules> = MODE): State {
  const round = room(positions, places, event);
  Object.assign(round, { rules: { ...rulesOf({ event }), ...rules } });
  deal(round);
  return round;
}

/** Wind up for this long and let go. Returns what happened. */
function toss(round: State, ticks: number, aim = vec(1, 0), seat = 0) {
  const inputs = (fire: boolean): Input[] => Object.assign([], { [seat]: { ...idle, aim, fire } });
  return [...run(round, ticks, inputs(true)), ...run(round, 1, inputs(false))];
}
const FULL = BOOMERANG.windUp + 1;
/** The shortest press that still throws. */
const LIGHT = SLASH.tap + 1;
const actions = (events: ReturnType<typeof run>, seat = 0) => only(events, 'boomerang').filter(event => event.seat === seat).map(({ action }) => action);
const reachOf = (ticks: number) => {
  const round = duel([vec(100, 606), far], [{ ...FLOOR, y: 620 }], 'dry', { ...MODE, hurt: false });
  toss(round, ticks);
  let reach = 0;
  while (discOf(round, 0) && !round.players[0].out && round.tick < 1000) {
    reach = Math.max(reach, discOf(round, 0)!.position.x - 100);
    run(round, 1);
  }
  return reach;
};

describe('winding up', () => {
  it('throws on release, harder the longer it was held, and further', () => {
    const round = duel([vec(300, 606), far]);
    expect(only(run(round, 20, [shoot]), 'fire')).toEqual([]);
    expect(round.players[0].charge).toBeGreaterThan(0.4);
    const [fire] = only(run(round, 1), 'fire');
    expect(fire.charge).toBeCloseTo(19 / BOOMERANG.windUp);
    expect(round.players[0].charge).toBeUndefined();
    expect(reachOf(LIGHT)).toBeGreaterThan(300);
    expect(reachOf(LIGHT)).toBeLessThan(650);
    expect(reachOf(FULL)).toBeGreaterThan(1200);
  });

  it('waits at full strength until the button comes up', () => {
    const round = duel([vec(300, 606), far]);
    expect(only(run(round, 200, [shoot]), 'fire')).toEqual([]);
    expect(round.players[0].charge).toBe(1);
  });

  it('starts over after a hit, and ends with the weapon', () => {
    const round = duel([vec(300, 606), far]);
    run(round, 30, [shoot]);
    hit(round, round.players[0], 1, 'grenade', vec(1, 0), 0.1);
    expect(round.players[0].charge).toBe(0);
    run(round, 5, [shoot]);
    expect(round.players[0].charge).toBeCloseTo(5 / BOOMERANG.windUp);
    equip(round.players[0], 'hammer');
    expect(round.players[0].charge).toBeUndefined();
    equip(round.players[0], 'boomerang');
    expect(only([...run(round, 20, [shoot]), ...run(round, 2)], 'fire')).toEqual([]);
  });

  it('needs a new press after the countdown, and stops when the round is over', () => {
    const round = createRound({ ...setup('dry', 'grove'), rules: { ...MODE, crates: false } }) as State;
    const all = [shoot, shoot, shoot, shoot];
    expect(only([...run(round, round.startsAt + 40, all), ...run(round, 5)], 'fire')).toEqual([]);
    run(round, 20, [shoot]);
    expect(round.players[0].charge).toBeGreaterThan(0);
    round.over = true;
    expect(only(run(round, 3, [shoot]), 'fire')).toEqual([]);
    expect(round.players[0].charge).toBeUndefined();
  });
});

describe('in flight', () => {
  it('comes back by itself and is ready again quickly', () => {
    const round = duel([vec(300, 606), far]);
    toss(round, LIGHT);
    const events = run(round, 80);
    expect(actions(events)).toEqual(['catch']);
    expect(only([...run(round, LIGHT, [shoot]), ...run(round, 1)], 'fire')).toHaveLength(1);
  });

  it('bends towards the aim, enough for a corner but not for a turn', () => {
    const round = duel([vec(300, 606), far]);
    toss(round, FULL);
    run(round, BOOMERANG.far - 3, [{ ...idle, aim: vec(0, -1) }]);
    const { position, velocity } = discOf(round, 0)!;
    expect(606 - position.y).toBeGreaterThan(250);
    const turned = Math.atan2(-velocity.y, velocity.x);
    expect(turned).toBeGreaterThan(0.7);
    expect(turned).toBeLessThan(1.2);
  });

  it('banks off two walls, and drops at the third hit', () => {
    const walls = [FLOOR, block('solid', 480, 0, 40, 620), block('solid', 280, 0, 40, 500), block('solid', 320, 180, 160, 40)];
    const round = duel([vec(400, 606), far], walls);
    const aim = vec(1, -1);
    toss(round, FULL, aim);
    const events = run(round, 60, [{ ...idle, aim: vec(-1, -1) }]);
    expect(actions(events).slice(0, 3)).toEqual(['bounce', 'bounce', 'drop']);
  });

  it('drops after hitting a wall head-on, lies still, hurts nobody, and waits for its owner to walk over it', () => {
    const round = duel([vec(300, 606), vec(660, 606)], [FLOOR, block('solid', 700, 0, 40, 620)], 'dry', { ...MODE, hurt: false });
    toss(round, FULL);
    expect(actions(run(round, 60))).toEqual(['drop']);
    Object.assign(round.rules, { hurt: true });
    run(round, 60);
    const { position, resting } = discOf(round, 0)!;
    expect(resting).toBe(true);
    expect(position.y).toBeCloseTo(606, 0);
    round.players[1].position = { ...position };
    expect(run(round, 30)).toEqual([]);
    round.players[1].position = { ...far };
    expect(actions(run(round, 80, [{ ...idle, move: 1 }]))).toEqual(['pickup']);
  });

  it('comes when called, off the floor too, and only once until it has dropped again', () => {
    const round = duel([vec(300, 606), far]);
    toss(round, FULL);
    run(round, 10);
    expect(actions(run(round, 1, [shoot]))).toEqual(['recall']);
    expect(actions([...run(round, 1), ...run(round, 1, [shoot]), ...run(round, 1)])).toEqual([]);
    expect(actions(run(round, 60))).toEqual(['catch']);

    put(round, { ...discAt(round, vec(900, 606)), resting: true });
    expect(actions([...run(round, 1, [shoot]), ...run(round, 60)])).toEqual(['recall', 'catch']);
  });

  it('keeps its momentum when called, more of it the harder it was thrown', () => {
    const carry = (ticks: number) => {
      const round = duel([vec(300, 606), far], undefined, 'dry', { ...MODE, hurt: false });
      toss(round, ticks);
      run(round, 8);
      const { x } = discOf(round, 0)!.position;
      let furthest = x;
      const speeds = [length(discOf(round, 0)!.velocity)];
      run(round, 1, [shoot]);
      while (discOf(round, 0)) {
        const { position, velocity } = discOf(round, 0)!;
        furthest = Math.max(furthest, position.x);
        speeds.push(velocity.x);
        run(round, 1);
      }
      // Never a sudden change: no tick takes more than the pull allows.
      for (let i = 1; i < speeds.length; i++) expect(Math.abs(speeds[i] - speeds[i - 1])).toBeLessThan(BOOMERANG.pull / 60 + 1);
      return furthest - x;
    };
    expect(carry(FULL)).toBeGreaterThan(150);
    expect(carry(FULL)).toBeLessThan(230);
    expect(carry(LIGHT)).toBeLessThan(carry(FULL) * 0.6);
  });

  it('cannot be taken back right after the throw, held on or not', () => {
    for (const held of [shoot, idle]) {
      const round = duel([vec(300, 606), far]);
      toss(round, FULL);
      expect(actions([...run(round, 1, [shoot]), ...run(round, 12, [held])])).toEqual(['recall']);
      expect(discOf(round, 0)!.position.x).toBeGreaterThan(400);
    }
  });

  it('comes faster when called on its way back, once', () => {
    const home = (call: boolean) => {
      const round = duel([vec(300, 606), far], undefined, 'dry', { ...MODE, hurt: false });
      toss(round, FULL);
      while (!discOf(round, 0)!.homing) run(round, 1);
      if (call) expect(actions([...run(round, 1, [shoot]), ...run(round, 1), ...run(round, 1, [shoot])])).toEqual(['recall']);
      while (discOf(round, 0)) run(round, 1);
      return round.tick;
    };
    expect(home(true)).toBeLessThan(home(false) - 5);
  });

  it('still hits the wall it was flying at when it is called too late', () => {
    const round = duel([vec(300, 606), far], [FLOOR, block('solid', 700, 0, 40, 620)]);
    toss(round, FULL);
    run(round, 10);
    expect(actions([...run(round, 1, [shoot]), ...run(round, 20)])).toEqual(['recall', 'drop']);
  });

  it('stays away when the way back is shut', () => {
    const wall = block('solid', 600, 300, 40, 320);
    const round = duel([vec(300, 606), far], [FLOOR, wall]);
    put(round, { ...discAt(round, vec(900, 606)), resting: true });
    expect(actions([...run(round, 1, [shoot]), ...run(round, 60)])).toEqual(['recall', 'drop']);
    expect(discOf(round, 0)!.position.x).toBeGreaterThan(640);
  });

  it('bounces off a bumper faster, any number of times', () => {
    const round = duel([vec(300, 606), far], [FLOOR, block('bumper', 700, 0, 40, 620)]);
    toss(round, 20);
    const before = length(discOf(round, 0)!.velocity);
    let events: ReturnType<typeof run> = [];
    while (!only(events, 'bounce').length) events = run(round, 1);
    expect(length(discOf(round, 0)!.velocity)).toBeGreaterThan(before * 1.1);
    expect(actions([...events, ...run(round, 60)])).toEqual(['catch']);
  });

  it('cuts through a thin weak wall, however hard it was thrown', () => {
    const cut = (ticks: number) => {
      const round = duel([vec(300, 606), far], [FLOOR, ...deck(600, 588, TILE), ...deck(600, 556, TILE), ...deck(600, 524, TILE)]);
      const events = [...toss(round, ticks), ...run(round, 40)];
      return { broken: only(events, 'break').length, furthest: Math.max(...round.shots.map(({ position }) => position.x), 0) };
    };
    expect(cut(FULL)).toMatchObject({ broken: 1 });
    expect(cut(FULL).furthest).toBeGreaterThan(900);
    expect(cut(LIGHT)).toMatchObject({ broken: 1 });
    expect(cut(LIGHT).furthest).toBeGreaterThan(640);
  });
});

const discAt = (round: State, position: Vec2, velocity = vec(), owner = 0) =>
  ({ id: round.nextId++, kind: 'boomerang' as const, owner, position, velocity, age: 20, charge: 0, turnAt: 40, bounces: 0, struck: [] });

/** Out there, so not in the hand. */
function put(round: State, disc: ReturnType<typeof discAt> & { resting?: boolean }): void {
  round.shots.push(disc);
  round.players[disc.owner].hand = 0;
}

it('comes along on a hook, off the floor', () => {
  const round = duel([vec(300, 606), far]);
  round.shots.push({ ...discAt(round, vec(700, 606)), resting: true });
  expect(actions(run(round, 45, [{ ...idle, hook: true }]))).toEqual(['pickup']);
  expect(round.players[0].hook.phase).not.toBe('attached');
  // Somebody else's stays where it is.
  round.shots.push({ ...discAt(round, vec(700, 606), vec(), 1), resting: true });
  run(round, 5);
  run(round, 45, [{ ...idle, hook: true }]);
  expect(discOf(round, 1)!.position.x).toBeCloseTo(700);
});

describe('two that meet', () => {
  it('knock each other away and hit nobody', () => {
    const round = duel([vec(300, 606), vec(900, 606)]);
    const both = [{ ...shoot }, { ...shoot, aim: vec(-1, 0) }];
    run(round, FULL, both);
    const events = [...run(round, 1, both.map(input => ({ ...input, fire: false }))), ...run(round, 120, both.map(input => ({ ...input, fire: false })))];
    expect(actions(events, 0)).toEqual(['clash', 'catch']);
    expect(actions(events, 1)).toEqual(['clash', 'catch']);
    expect(only(events, 'splash')).toEqual([]);
  });

  it('is a block for blasts and hammers too, but it keeps its owner', () => {
    const round = duel([vec(300, 606), vec(900, 606)]);
    const disc = discAt(round, vec(840, 606), vec(1000, 0));
    round.shots.push(disc);
    explode(round, vec(900, 606), 1, 'grenade');
    expect(disc.velocity.x).toBeLessThan(0);
    expect(disc.owner).toBe(0);
    deflect(disc, 1, vec(0, -1));
    expect(disc).toMatchObject({ owner: 0, velocity: { x: 0 } });
    expect(actions(run(round, 200))).toEqual(['catch']);
  });
});

describe('losing it', () => {
  it('in the water costs a moment, where it is the usual weapon', () => {
    const round = duel([vec(300, 606), far], [block('solid', 0, 620, 500, 50), block('solid', 1700, 620, 200, 50)]);
    put(round, { ...discAt(round, vec(900, 600)), resting: true });
    expect(actions(run(round, 30))).toEqual(['lost']);
    expect(round.players[0]).toMatchObject({ weapon: 'boomerang', reload: BOOMERANG.fresh });
    run(round, 50, [shoot]);
    expect(round.players[0].charge).toBeUndefined();
    run(round, 50, [shoot]);
    expect(round.players[0].charge).toBeGreaterThan(0);
  });

  it('happens to whoever is out: it ends its flight and is gone', () => {
    const round = duel([vec(300, 606), far, vec(1700, 606)]);
    toss(round, FULL);
    round.players[0].position.y = 900;
    const events = run(round, 60);
    expect(only(events, 'splash')).toHaveLength(1);
    expect(round.shots).toEqual([]);
  });
});

describe('from a crate', () => {
  const crated = (positions: readonly Vec2[], places?: readonly Place[]) => {
    const round = room(positions, places);
    equip(round.players[0], 'boomerang');
    return round;
  };
  const power = (ticks: number) => only([...crate(ticks)], 'hit')[0].power;
  const crate = (ticks: number) => {
    const round = crated([vec(300, 606), vec(480, 606)]);
    return [...toss(round, ticks), ...run(round, 12)];
  };

  it('throws rivals about, harder with a wind-up and on the way back, and never kills', () => {
    expect(power(FULL)).toBeGreaterThan(power(LIGHT) * 1.5);
    const round = crated([vec(300, 606), vec(480, 606)]);
    round.shots.push({ ...discAt(round, vec(700, 606), vec(-1250, 0)), returning: true });
    const events = run(round, 20);
    expect(only(events, 'hit')).toHaveLength(1);
    expect(only(events, 'hit')[0].power).toBeCloseTo(460 * 1.5);
    expect(only(events, 'splash')).toEqual([]);
    expect(actions(events)).toEqual(['catch']);
  });

  it('has three throws, and a clean catch gives one back', () => {
    const round = crated([vec(300, 606), far]);
    expect(round.players[0].ammo).toBe(3);
    for (let i = 0; i < 4; i++) {
      toss(round, LIGHT);
      expect(round.players[0].ammo).toBe(2);
      expect(actions(run(round, 80))).toEqual(['catch']);
      expect(round.players[0].ammo).toBe(3);
    }
    for (const left of [2, 1]) {
      toss(round, LIGHT);
      Object.assign(discOf(round, 0)!, { resting: true, position: vec(330, 606), velocity: vec() });
      expect(actions(run(round, 2))).toEqual(['pickup']);
      expect(round.players[0]).toMatchObject({ weapon: 'boomerang', ammo: left });
    }
    toss(round, LIGHT);
    expect(round.players[0]).toMatchObject({ weapon: 'boomerang', ammo: 0 });
    Object.assign(discOf(round, 0)!, { resting: true, position: vec(330, 606), velocity: vec() });
    run(round, 2);
    expect(round.players[0]).toMatchObject({ weapon: 'grenade', ammo: Infinity });
  });

  it('is gone cleanly once its owner takes something else', () => {
    for (const weapon of ['hammer', 'boomerang'] as const) {
      const round = crated([vec(300, 606), far]);
      toss(round, FULL);
      round.crates.push({ id: 99, weapon, position: vec(300, 590), falling: false });
      expect(actions(run(round, 1))).toEqual(['lost']);
      expect(round.shots).toEqual([]);
      expect(round.players[0]).toMatchObject({ weapon, ammo: weapon === 'hammer' ? 2 : 3 });
      forsake(round, 0);
      expect(round.events.filter(({ type }) => type === 'boomerang')).toHaveLength(1);
    }
    expect(CRATE.reach).toBeGreaterThan(16);
  });
});

describe('one hit', () => {
  it('takes a rival out on the spot, high and dry, and puts them on a duck', () => {
    const round = duel([vec(300, 606), vec(900, 606), far]);
    const events = [...toss(round, FULL), ...run(round, 40)];
    expect(only(events, 'splash')).toEqual([{ type: 'splash', seat: 1, by: 0, how: 'cut', position: vec(900, 606) }]);
    expect(only(events, 'hit')).toEqual([]);
    expect(round.players[1]).toMatchObject({ out: { place: 3 }, position: { x: 900, y: round.water } });
  });

  it('counts on the way back, but never against the owner', () => {
    const round = duel([vec(300, 606), vec(500, 606), far]);
    put(round, { ...discAt(round, vec(800, 606)), resting: true });
    const events = [...run(round, 1, [shoot]), ...run(round, 60)];
    expect(only(events, 'splash').map(({ seat, how }) => [seat, how])).toEqual([[1, 'cut']]);
    expect(actions(events)).toEqual(['recall', 'catch']);
  });

  it('is there to see in the tick it hits, even right before it is caught', () => {
    const round = duel([vec(300, 606), vec(332, 606), far]);
    round.shots.push({ ...discAt(round, vec(375, 606), vec(-1250, 0)), returning: true });
    expect(only(run(round, 1), 'splash')).toHaveLength(1);
    expect(discOf(round, 0)).toMatchObject({ returning: true });
    expect(discOf(round, 0)!.velocity.x).toBeLessThan(-1000);
    expect(actions(run(round, 1))).toEqual(['catch']);
    expect(round.players[0].cooldown).toBe(0);
  });

  it('is a tie when the last two cut each other in the same tick', () => {
    const round = duel([vec(300, 606), vec(900, 606)]);
    round.shots.push(discAt(round, vec(850, 606), vec(1200, 0), 0), discAt(round, vec(350, 606), vec(-1200, 0), 1));
    const events = run(round, 5);
    expect(only(events, 'splash').map(({ seat, by }) => [seat, by])).toEqual([[0, 1], [1, 0]]);
    expect(round).toMatchObject({ over: true, winners: [0, 1] });
  });

  it('spares partners', () => {
    const round = duel([vec(300, 606), vec(500, 606), far, far], undefined, 'dry', { ...MODE, teams: true });
    expect(only([...toss(round, FULL), ...run(round, 20)], 'splash')).toEqual([]);
  });

  it('ends a run in Bomb Tag as well', () => {
    const round = duel([vec(300, 606), vec(900, 606), far], undefined, 'fuse', { ...MODE, carrierOnly: false });
    round.bomb = { holder: 0, fuse: 500, fuseMax: 500, cooldown: 0 };
    const [splash] = only([...toss(round, FULL), ...run(round, 40)], 'splash');
    expect(splash).toMatchObject({ seat: 1, by: 0, how: 'cut' });
    expect(round.players[1].out).toBeDefined();
  });

  it('only sends you back to the start where falling in is no knockout', () => {
    const round = duel([vec(300, 606), vec(900, 606)], undefined, 'paint');
    const [splash] = only([...toss(round, FULL), ...run(round, 40)], 'splash');
    expect(splash).toMatchObject({ seat: 1, by: 0, how: 'cut' });
    expect(round.players[1].out).toBeUndefined();
    expect(distance(round.players[1].position, vec(900, 606))).toBeGreaterThan(20);
  });
});

it('plays the same again from the same inputs', () => {
  const play = () => {
    const round = createRound({ ...setup('dry', 'grove', 7), rules: { ...MODE, crates: false } });
    for (let i = 0; i < 900; i++) {
      step(round, [0, 1, 2, 3].map(seat => ({
        move: Math.sign(Math.sin(i / 40 + seat)), aim: vec(Math.cos(i / 25 + seat), -0.3), jump: i % (50 + seat) === 0, hook: i % 90 < 20, fire: i % (60 + seat * 9) < 35,
      })));
    }
    return round;
  };
  expect(play()).toEqual(play());
});
