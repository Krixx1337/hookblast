import { distance, RectCollisionWorld, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { step } from '.';
import { block, type Place } from './arenas/arena';
import { explode } from './combat';
import { check, FLOOR, idle, only, room, run, shoot } from './fixtures';
import { bare } from './paint';
import { orbOf } from './queries';
import { rulesOf, type Rules } from './rules';
import { addShot, type State } from './state';
import { fitAround } from './swap';
import { FOOTBALL, SWAP } from './tuning';
import type { EventId, Input, Seat } from './types';

const FAR = [vec(1500, 605), vec(1700, 605)];
/** Everybody holds one, with nothing else going on. */
function orbs(spots: readonly Vec2[], places: readonly Place[] = [FLOOR], event: EventId = 'dry', rules: Partial<Rules> = {}): State {
  const round = room(spots, places, event);
  Object.assign(round, { rules: { ...rulesOf({ event }), crates: undefined, ...rules } });
  for (const player of round.players) Object.assign(player, { weapon: 'swap', own: { weapon: event === 'fuse' ? 'swap' : 'grenade' }, ammo: SWAP.shots });
  return round;
}
/** An orb that hits this spot on the next tick. */
const orbAt = (round: State, owner: Seat, at: Vec2) => addShot(round, 'swap', owner, { ...at }, vec(1, 0));
const press = (aim: Vec2 = vec(1, 0)): Input => ({ ...shoot, aim });

describe('hitting a rival', () => {
  it('trades places and speed and nothing else', () => {
    const round = orbs([vec(500, 300), vec(900, 200), ...FAR]);
    round.players[0].velocity = vec(300, -100);
    round.players[1].velocity = vec(-200, 400);
    // The same tick without an orb says where both would have been.
    const before = structuredClone(round);
    run(before, 1);
    orbAt(round, 0, vec(895, 205));
    run(round, 1);
    const [a, b] = round.players;
    const [wasA, wasB] = before.players;
    expect([a.position, a.velocity]).toEqual([wasB.position, wasB.velocity]);
    expect([b.position, b.velocity]).toEqual([wasA.position, wasA.velocity]);
    expect(only(round.events, 'swap')).toEqual([{ type: 'swap', seat: 0, with: 1, from: wasA.position, to: wasB.position }]);
    expect(only(round.events, 'hit')).toEqual([]);
    expect(b.wobble).toBe(0);
    expect(round.shots).toEqual([]);
  });

  it.each([['catch', 'catch'], ['dry', 'out']] as const)('never catches or takes out by itself in %s with %s', (event, strike) => {
    const round = orbs([vec(500, 605), vec(900, 605), ...FAR], [FLOOR], event, { strike });
    orbAt(round, 0, vec(900, 605));
    const events = run(round, 5);
    expect(only(events, 'swap')).toHaveLength(1);
    expect(round.players.every(({ out, caught }) => !out && !caught)).toBe(true);
  });

  it('pops when the owner is out, caught or taken, and works when they hold something else by now', () => {
    for (const change of [{ out: { tick: 1, place: 4 } }, { caught: { by: 2, tick: 1 } }, { taken: { by: 2, how: 'burst' } }, { weapon: 'grenade' }] as const) {
      const round = orbs([vec(500, 605), vec(900, 605), ...FAR], [FLOOR], 'catch');
      Object.assign(round.players[0], change);
      orbAt(round, 0, vec(900, 605));
      run(round, 1);
      expect(only(round.events, 'swap')).toHaveLength('weapon' in change ? 1 : 0);
      expect(only(round.events, 'fizzle')).toHaveLength('weapon' in change ? 0 : 1);
    }
  });

  it('ends every hook on both, and none of them counts as a throw', () => {
    const round = orbs([vec(500, 300), vec(900, 300), vec(700, 300), vec(1700, 605)]);
    const hold = (seat: Seat, victim: Seat) => {
      Object.assign(round.players[seat], { holding: victim, grabbedAt: round.tick });
      Object.assign(round.players[seat].hook, { phase: 'attached', position: { ...round.players[victim].position } });
      round.players[victim].heldBy = seat;
    };
    hold(2, 1);
    hold(3, 0);
    const hooking = { ...idle, hook: true };
    orbAt(round, 0, vec(900, 300));
    run(round, 1, [idle, idle, hooking, hooking]);
    expect(only(round.events, 'swap')).toHaveLength(1);
    expect(only(round.events, 'fling')).toEqual([]);
    expect(round.players.every(({ holding, heldBy }) => holding === undefined && heldBy === undefined)).toBe(true);
    expect(round.players[1].influences.map(({ by, how }) => [by, how])).toEqual([[0, 'swap']]);
    check(round);
    // Still held down, those hooks stay in.
    expect(only(run(round, 5, [idle, idle, hooking, hooking]), 'hook').filter(({ action }) => action === 'launch')).toEqual([]);
  });

  it('gets the knockout over older pushes, while an owner who trades into trouble slipped', () => {
    const island = [block('solid', 300, 620, 300, 50)];
    const round = orbs([vec(1200, 500), vec(450, 605), vec(350, 605), vec(550, 605)], island);
    round.players[1].influences = [{ by: 2, how: 'blast', strength: 1900, tick: round.tick }];
    orbAt(round, 0, vec(450, 605));
    run(round, 1);
    expect(only(run(round, 90), 'splash')).toMatchObject([{ seat: 1, by: 0, how: 'swap' }]);

    const other = orbs([vec(450, 605), vec(1200, 500), vec(350, 605), vec(550, 605)], island);
    other.players[0].influences = [{ by: 2, how: 'blast', strength: 1900, tick: other.tick }];
    orbAt(other, 0, vec(1200, 500));
    const [splash] = only(run(other, 90), 'splash');
    expect(splash).toMatchObject({ seat: 0, how: 'slip' });
    expect(splash.by).toBeUndefined();
  });

  it('gives nobody their jump back: the bad spot is theirs now', () => {
    const round = orbs([vec(500, 300), vec(900, 300), ...FAR]);
    round.players[1].airJumpsUsed = 1;
    orbAt(round, 0, vec(900, 300));
    run(round, 1);
    expect(only(round.events, 'swap')).toHaveLength(1);
    expect(round.players[1].airJumpsUsed).toBe(1);
  });
});

describe('two at once', () => {
  const duel = (seed: number) => {
    const round = orbs([vec(500, 605), vec(900, 605), ...FAR]);
    round.random = seed;
    // Seat 1 shot first, or not: the order in the list must not matter either.
    for (const seat of seed % 2 ? [1, 0] : [0, 1]) orbAt(round, seat, round.players[1 - seat].position);
    run(round, 1);
    return round;
  };

  it('trades once and lets luck say whose orb it was', () => {
    const owners = Array.from({ length: 60 }, (_, seed) => {
      const round = duel(seed);
      expect(round.players[0].position.x).toBeCloseTo(900);
      expect(round.players[1].position.x).toBeCloseTo(500);
      expect(only(round.events, 'fizzle')).toHaveLength(1);
      const swaps = only(round.events, 'swap');
      expect(swaps).toHaveLength(1);
      return swaps[0].seat;
    });
    const first = owners.filter(seat => !seat).length;
    expect(first).toBeGreaterThan(15);
    expect(first).toBeLessThan(45);
  });

  it('moves nobody twice when three shoot in a circle', () => {
    const round = orbs([vec(300, 605), vec(700, 605), vec(1100, 605), vec(1700, 605)]);
    for (const seat of [0, 1, 2]) orbAt(round, seat, round.players[(seat + 1) % 3].position);
    run(round, 1);
    expect(only(round.events, 'swap')).toHaveLength(1);
    expect(only(round.events, 'fizzle')).toHaveLength(2);
  });
});

describe('the own orb', () => {
  it('takes you along when you press again, and not while you just hold on', () => {
    const round = orbs([vec(300, 605), vec(900, 200), ...FAR]);
    const up = press(vec(1, -0.6));
    expect(only(run(round, 40, [up]), 'swap')).toEqual([]);
    const orb = { ...orbOf(round, 0)! };
    run(round, 1, [idle]);
    const events = run(round, 1, [up]);
    expect(only(events, 'swap')).toMatchObject([{ seat: 0, with: 'orb' }]);
    expect(only(events, 'fire')).toEqual([]);
    expect(distance(round.players[0].position, orb.position)).toBeLessThan(40);
    expect(round.players[0].velocity.x).toBeGreaterThan(400);
    expect(orbOf(round, 0)).toBeUndefined();
    // Held on, that press doesn't shoot either.
    expect(only(run(round, 60, [up]), 'fire')).toEqual([]);
    run(round, 1, [idle]);
    expect(only(run(round, 1, [up]), 'fire')).toHaveLength(1);
  });

  it('is one at a time, and the last one still works before the weapon goes', () => {
    const round = orbs([vec(300, 605), vec(900, 200), ...FAR]);
    round.players[0].ammo = 1;
    const up = press(vec(0.3, -1));
    run(round, 1, [up]);
    run(round, 1, [idle]);
    expect(round.players[0]).toMatchObject({ weapon: 'swap', ammo: 0 });
    expect(only(run(round, 1, [up]), 'swap')).toHaveLength(1);
    run(round, 1, [idle]);
    expect(round.players[0]).toMatchObject({ weapon: 'grenade', ammo: Infinity });

    round.players[1].ammo = 1;
    expect(only(run(round, SWAP.life, [idle, up]), 'fire')).toHaveLength(1);
    run(round, 3);
    expect(round.players[1].weapon).toBe('grenade');
  });

  it('never puts anybody into or through a wall, wherever it is', () => {
    const places = [FLOOR, block('solid', 700, 420, 8, 200), block('solid', 500, 400, 208, 20), block('solid', 760, 560, 100, 20), block('brittle', 640, 560, 32)];
    let moved = 0;
    for (let i = 0; i < 400; i++) {
      const round = orbs([vec(300, 605), vec(1400, 605), ...FAR], places);
      const at = vec(480 + (i * 37) % 420, 381 + (i * 61) % 239);
      if (new RectCollisionWorld(places).overlapsBox(at, { x: 0.02, y: 0.02 })) continue;
      orbAt(round, 0, at);
      run(round, 1, [press()]);
      check(round);
      const [swap] = only(round.events, 'swap');
      if (!swap) continue;
      moved++;
      expect(Math.max(Math.abs(swap.to.x - at.x), Math.abs(swap.to.y - at.y))).toBeLessThanOrEqual(14.02);
      if (at.y > 420) expect(swap.to.x < 704, `${at.x},${at.y}`).toBe(at.x < 704);
    }
    expect(moved).toBeGreaterThan(200);
  });

  it('flies on where a body has no room', () => {
    const slot = [FLOOR, block('solid', 600, 500, 200, 20), block('solid', 600, 540, 200, 20)];
    const round = orbs([vec(300, 605), vec(1400, 605), ...FAR], slot);
    orbAt(round, 0, vec(700, 530));
    run(round, 1, [press()]);
    expect(only(round.events, 'swap')).toEqual([]);
    expect(orbOf(round, 0)).toBeDefined();
  });

  it('keeps everybody on their half', () => {
    for (let x = 900; x < 975; x += 5) {
      const round = orbs([vec(300, 605), vec(500, 605), ...FAR], [FLOOR], 'volley');
      orbAt(round, 0, vec(x, 300));
      run(round, 1, [press()]);
      expect(round.players[0].position.x).toBeLessThan(960);
      check(round);
    }
  });
});

it('finds the nearest free place that still has the spot in it', () => {
  const walls = new RectCollisionWorld([{ x: 0, y: 100, width: 200, height: 20 }]);
  expect(fitAround(walls, vec(100, 99), 14)).toEqual({ x: 100, y: 85.99 });
  expect(fitAround(walls, vec(100, 50), 14)).toEqual({ x: 100, y: 50 });
  expect(fitAround(new RectCollisionWorld([{ x: 0, y: 100, width: 200, height: 20 }, { x: 0, y: 60, width: 200, height: 20 }]), vec(100, 90), 14)).toBeUndefined();
});

describe('on a wall or floor', () => {
  const wall = [FLOOR, block('solid', 900, 300, 32, 200)];
  const thrown = (me: Vec2 = vec(300, 605), places: readonly Place[] = wall, event: EventId = 'dry', rules: Partial<Rules> = {}, rival = vec(1400, 605)) => {
    const round = orbs([me, rival, ...FAR], places, event, rules);
    addShot(round, 'swap', 0, vec(890, 400), vec(700, 0));
    return round;
  };

  it('sticks for a while and then pops, and its owner stays where they are', () => {
    const round = thrown();
    run(round, 2);
    expect(round.shots).toMatchObject([{ resting: true, velocity: vec() }]);
    expect(only(run(round, SWAP.stick - 5), 'fizzle')).toEqual([]);
    const events = run(round, 5);
    expect(only(events, 'fizzle')).toHaveLength(1);
    expect(only(events, 'swap')).toEqual([]);
    expect(round.players[0].position.x).toBe(300);
  });

  it('brings its owner there with a press, standing still, next to the wall and with a bang', () => {
    const round = thrown(vec(300, 400), wall, 'dry', {}, vec(850, 400));
    round.players[0].velocity = vec(-300, 200);
    round.players[1].position = vec(1400, 605);
    run(round, 2);
    round.players[1].position = vec(850, 400);
    round.players[1].velocity = vec();
    const events = run(round, 1, [press()]);
    check(round);
    expect(only(events, 'swap')).toMatchObject([{ seat: 0, with: 'orb' }]);
    expect(only(events, 'blast')).toMatchObject([{ owner: 0, weapon: 'swap' }]);
    // Only the rival feels it.
    expect(only(events, 'hit').map(({ seat, by }) => [seat, by])).toEqual([[1, 0]]);
    expect(round.players[1].velocity.x).toBeLessThan(-400);
    const { position, velocity } = round.players[0];
    expect(position.x).toBeGreaterThan(870);
    expect(position.x).toBeLessThan(887);
    expect(Math.abs(velocity.x)).toBeLessThan(1);
    expect(round.shots).toEqual([]);
  });

  it('works with the last one, from the hand', () => {
    const round = orbs([vec(700, 605), vec(1400, 605), ...FAR], [FLOOR, block('solid', 900, 400, 32, 220)]);
    round.players[0].ammo = 1;
    expect(only(run(round, 60, [press()]), 'swap')).toEqual([]);
    run(round, 1, [idle]);
    expect(round.players[0].weapon).toBe('swap');
    expect(only(run(round, 1, [press()]), 'swap')).toHaveLength(1);
    run(round, 2);
    expect(round.players[0].weapon).toBe('grenade');
  });

  it.each([['catch', 'catch'], ['dry', 'out']] as const)('hits like any other weapon in %s with %s', (event, strike) => {
    const round = thrown(vec(300, 605), wall, event, { strike, endless: false });
    run(round, 2);
    Object.assign(round.players[1], { position: vec(850, 400), velocity: vec() });
    run(round, 1, [press()]);
    expect(!!round.players[1].out || !!round.players[1].caught).toBe(true);
  });

  it('breaks no floor and leaves rivals alone who walk past it', () => {
    const round = thrown(vec(300, 605), [FLOOR, block('brittle', 900, 384, 32)]);
    run(round, 2);
    Object.assign(round.players[1], { position: vec(880, 400), velocity: vec() });
    expect(only(run(round, 1), 'swap')).toEqual([]);
    const events = run(round, 1, [press()]);
    expect(only(events, 'swap')).toHaveLength(1);
    expect(only(events, 'break')).toEqual([]);
  });

  it('moves with what it is stuck to, and is gone with it', () => {
    const round = thrown();
    run(round, 2);
    const { x } = round.shots[0].position;
    round.blocks[1].x += 50;
    run(round, 1);
    expect(round.shots[0].position.x).toBe(x + 50);
    round.blocks[1].broken = true;
    expect(only(run(round, 1), 'fizzle')).toHaveLength(1);
  });

  it('pops in the water, when time runs out, where a body has no room, and with its owner', () => {
    const pops = (round: State) => {
      expect(only(run(round, 2), 'fizzle')).toHaveLength(1);
      expect(round.shots).toEqual([]);
    };
    const wet = orbs([vec(300, 605), vec(1400, 605), ...FAR], [{ ...FLOOR, height: 20 }]);
    addShot(wet, 'swap', 0, vec(1000, wet.water! - 5), vec(0, 700));
    pops(wet);
    const late = orbs([vec(300, 605), vec(1400, 605), ...FAR]);
    addShot(late, 'swap', 0, vec(700, 300), vec(700, 0));
    late.shots[0].age = SWAP.life - 1;
    pops(late);
    const tight = orbs([vec(300, 605), vec(1400, 605), ...FAR], [FLOOR, block('solid', 600, 474, 200, 20), block('solid', 600, 520, 200, 20), block('solid', 720, 494, 20, 26)]);
    addShot(tight, 'swap', 0, vec(706, 507), vec(700, 0));
    pops(tight);
    const left = thrown();
    run(left, 2);
    left.players[0].out = { tick: left.tick, place: 4 };
    pops(left);
  });

  it('can be knocked off by a rival, and then takes nobody anywhere', () => {
    const round = thrown();
    run(round, 2);
    explode(round, vec(920, 390), 1, 'grenade');
    expect(round.shots[0]).toMatchObject({ owner: 1, sentBy: 1 });
    expect(round.shots[0].resting).toBeUndefined();
    const events = run(round, 100);
    expect(only(events, 'swap')).toEqual([]);
    expect(only(events, 'fizzle')).toHaveLength(1);
  });
});

describe('sent back', () => {
  it('belongs to whoever did it, by hammer or by blast', () => {
    for (const how of ['hammer', 'blast']) {
      const round = orbs([vec(500, 605), vec(900, 605), ...FAR]);
      round.players[0].weapon = 'hammer';
      addShot(round, 'swap', 1, vec(560, 600), vec(-700, 0));
      if (how === 'hammer') run(round, 1, [shoot]);
      else explode(round, vec(540, 600), 0, 'grenade');
      expect(round.shots.find(({ kind }) => kind === 'swap')!.owner).toBe(0);
      expect(only(run(round, 40), 'swap')).toMatchObject([{ seat: 0, with: 1 }]);
    }
  });
});

describe('the balls', () => {
  const ballgame = (event: 'football' | 'volley', me: Vec2, ball: Vec2, places: readonly Place[] = [FLOOR]) => {
    const round = orbs([me, vec(100, 605), vec(1500, 605), vec(1700, 605)], places, event);
    Object.assign(round.ball!, { position: { ...ball }, velocity: vec(120, -60), servedAt: 0 });
    return round;
  };

  it.each(['football', 'volley'] as const)('trade places and speed in %s, as a touch', event => {
    const round = ballgame(event, vec(400, 300), vec(700, 250));
    round.players[0].velocity = vec(-250, -100);
    orbAt(round, 0, vec(690, 250));
    run(round, 1);
    const { ball, players: [player] } = round;
    expect(only(round.events, 'swap')).toMatchObject([{ seat: 0, with: 'ball' }]);
    expect(only(round.events, 'touch')).toMatchObject([{ seat: 0, weapon: 'swap' }]);
    expect(distance(player.position, vec(700, 250))).toBeLessThan(10);
    expect(player.velocity.x).toBeCloseTo(120, -1);
    // It has flown for a tick by now.
    expect(distance(ball!.position, vec(400, 300))).toBeLessThan(14);
    expect(ball!.velocity.x).toBeCloseTo(-250, -1.5);
  });

  it.each(['football', 'volley'] as const)('come out of floors and walls in %s', event => {
    const walls = [FLOOR, block('solid', 300, 400, 40, 220)];
    const round = ballgame(event, vec(354.1, 605.9), vec(700, 250), walls);
    round.players[0].velocity = vec();
    orbAt(round, 0, vec(690, 250));
    run(round, 1);
    expect(only(round.events, 'swap')).toHaveLength(1);
    const { position, radius } = round.ball!;
    expect(position.x - radius).toBeGreaterThan(339);
    expect(position.y + radius).toBeLessThan(621);
  });

  it('leave you where you are when the ball has no room there', () => {
    const round = ballgame('football', vec(400, 605.9), vec(700, 250), [FLOOR, block('solid', 300, 560, 300, 20)]);
    orbAt(round, 0, vec(690, 250));
    run(round, 1);
    expect(only(round.events, 'swap')).toEqual([]);
    expect(only(round.events, 'fizzle')).toHaveLength(1);
    expect(round.players[0].position.x).toBeCloseTo(400);
  });

  it('and never a partner who stands right next to them', () => {
    const round = ballgame('football', vec(400, 300), vec(700, 250));
    round.players[1].position = vec(680, 250);
    orbAt(round, 0, vec(690, 250));
    run(round, 1);
    expect(only(round.events, 'swap')).toMatchObject([{ seat: 0, with: 'ball' }]);
  });

  it('drop every hook that has the football', () => {
    const round = ballgame('football', vec(400, 300), vec(700, 250));
    Object.assign(round.players[2], { hauling: round.tick });
    round.players[2].hook.phase = 'attached';
    orbAt(round, 0, vec(690, 250));
    run(round, 1, [idle, idle, { ...idle, hook: true }]);
    expect(only(round.events, 'swap')).toHaveLength(1);
    expect(round.players[2].hauling).toBeUndefined();
  });

  it('are out of reach once they are past the net', () => {
    const round = ballgame('volley', vec(700, 300), vec(975, 250));
    orbAt(round, 0, vec(935, 250));
    run(round, 1);
    expect(only(round.events, 'swap')).toEqual([]);
    expect(round.players[0].position.x).toBeLessThan(960);
  });

  it('score for whoever swapped the football into the net', () => {
    const round = ballgame('football', vec(1850, 700), vec(900, 250), [block('solid', 0, 992, 1920, 96)]);
    orbAt(round, 0, vec(890, 250));
    const events = run(round, 3);
    expect(only(events, 'point')).toMatchObject([{ team: 0, seat: 0 }]);
    expect(FOOTBALL.goal.depth).toBeGreaterThan(70);
  });
});

it('splashes paint at both ends', () => {
  const round = orbs([vec(496, 626), vec(912, 626), ...FAR], [block('solid', 0, 640, 1920, 64)], 'paint');
  round.paint = bare(round);
  orbAt(round, 0, vec(912, 626));
  step(round, []);
  expect(only(round.events, 'paint').filter(({ seat, how }) => seat === 0 && how === 'blast')).toHaveLength(2);
});

it('passes the bomb only from the one who has it', () => {
  const play = (owner: Seat) => {
    const round = orbs([vec(500, 605), vec(900, 605), ...FAR], [FLOOR], 'fuse', { loadout: ['swap'] });
    round.bomb = { holder: 0, fuse: 900, fuseMax: 900, cooldown: 0 };
    orbAt(round, owner, round.players[1 - owner].position);
    run(round, 1);
    expect(only(round.events, 'swap')).toHaveLength(1);
    return round.bomb!.holder;
  };
  expect(play(0)).toBe(1);
  expect(play(1)).toBe(0);
});
