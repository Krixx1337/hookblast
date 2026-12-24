import { distance, vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block, type Place } from './arenas/arena';
import { explode } from './combat';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { orbOf } from './queries';
import { mates, rulesOf, type Rules } from './rules';
import { addShot, type State } from './state';
import { YANK } from './tuning';
import type { EventId, Input } from './types';

const FAR = [vec(1500, 605), vec(1700, 605)];
/** Everybody holds one, with nothing else going on. */
function orbs(spots: readonly Vec2[], places: readonly Place[] = [FLOOR], event: EventId = 'dry', rules: Partial<Rules> = {}): State {
  const round = room(spots, places, event);
  Object.assign(round, { rules: { ...rulesOf({ event }), crates: undefined, ...rules } });
  for (const player of round.players) Object.assign(player, { weapon: 'yank', own: { weapon: event === 'fuse' ? 'yank' : 'grenade' }, ammo: YANK.shots });
  return round;
}
const press = (aim: Vec2 = vec(1, 0)): Input => ({ ...shoot, aim });
/** Seat 0 has one stuck to the floor there. */
function stuck(round: State, x: number): void {
  addShot(round, 'yank', 0, vec(x, 600), vec(0, 700));
  for (let i = 0; i < 10 && !orbOf(round, 0)?.resting; i++) run(round, 1);
  expect(orbOf(round, 0)?.resting).toBe(true);
}
const yanks = (events: ReturnType<typeof run>) => only(events, 'blast').filter(({ weapon }) => weapon === 'yank');

describe('a stuck orb', () => {
  it('waits, then pulls in rivals from both sides, once, and never its owner', () => {
    const round = orbs([vec(900, 605), vec(780, 605), vec(1020, 605), FAR[1]]);
    stuck(round, 900);
    expect(only(run(round, YANK.stick - 2), 'hit')).toEqual([]);
    const events = run(round, 3);
    expect(yanks(events)).toHaveLength(1);
    expect(only(events, 'hit').map(({ seat, by }) => [seat, by])).toEqual([[1, 0], [2, 0]]);
    expect(round.players[0].velocity.x).toBe(0);
    expect(round.players[1].velocity.x).toBeGreaterThan(100);
    expect(round.players[2].velocity.x).toBeLessThan(-100);
    expect(yanks(run(round, 120))).toEqual([]);
  });

  it('leaves those further away and partners alone', () => {
    const round = orbs([vec(500, 605), vec(850, 605), vec(900 + YANK.reach + 20, 605), FAR[1]], [FLOOR], 'dry', { teams: true });
    expect(mates(round, 0, 1)).toBe(true);
    stuck(round, 900);
    expect(only(run(round, YANK.stick + 2), 'hit')).toEqual([]);
  });

  it('goes off right away with another press, and not while the first is held', () => {
    const round = orbs([vec(500, 605), vec(980, 605), ...FAR]);
    // Down into the floor next to them.
    expect(yanks(run(round, 40, [press(vec(1, 0.2))]))).toEqual([]);
    expect(orbOf(round, 0)?.resting).toBe(true);
    run(round, 1);
    expect(yanks(run(round, 1, [press()]))).toHaveLength(1);
    expect(orbOf(round, 0)).toBeUndefined();
  });

  it('goes off when what it is stuck to breaks', () => {
    const round = orbs([vec(300, 605), vec(980, 605), ...FAR], [FLOOR, block('brittle', 864, 500, 48)]);
    addShot(round, 'yank', 0, vec(888, 480), vec(0, 700));
    run(round, 3);
    expect(orbOf(round, 0)?.stuckTo).toBeDefined();
    round.blocks.find(({ id }) => id === orbOf(round, 0)!.stuckTo!.block)!.broken = true;
    expect(yanks(run(round, 1))).toHaveLength(1);
  });

  it('belongs to a rival who blasts it away, and then can pull its first owner', () => {
    const round = orbs([vec(700, 605), vec(1300, 605), ...FAR]);
    stuck(round, 900);
    explode(round, vec(930, 620), 1, 'grenade');
    expect(orbOf(round, 0)).toBeUndefined();
    expect(orbOf(round, 1)?.resting).toBeUndefined();
    expect(orbOf(round, 1)!.velocity.x).toBeLessThan(0);
  });

  it.each([
    ['floor', vec(900, 600), vec(0, 700), vec(780, 605), vec(1, 0.1)],
    ['wall', vec(880, 480), vec(700, 0), vec(800, 470), vec(1, 0)],
  ] as const)('really flies off the %s, by hammer and by blast', (_, from, way, at, aim) => {
    for (const how of ['hammer', 'grenade'] as const) {
      const round = orbs([vec(300, 605), at, ...FAR], [FLOOR, block('solid', 900, 400, 48, 160)]);
      Object.assign(round.players[1], { weapon: how, ammo: 9 });
      addShot(round, 'yank', 0, from, way);
      for (let i = 0; i < 10 && !orbOf(round, 0)?.resting; i++) run(round, 1);
      const spot = { ...orbOf(round, 0)!.position };
      Object.assign(round.players[1], { position: { ...at }, velocity: vec(0, 0) });
      if (how === 'hammer') run(round, 1, [idle, press(aim)]);
      else explode(round, vec(spot.x - 25, spot.y), 1, 'grenade');
      run(round, 5);
      expect(orbOf(round, 1), how).toBeDefined();
      expect(distance(orbOf(round, 1)!.position, spot), how).toBeGreaterThan(30);
    }
  });

  it('is only for what it hits: out of time right next to a wall, it goes off', () => {
    const round = orbs([vec(300, 605), vec(1300, 605), ...FAR], [FLOOR, block('solid', 900, 400, 48, 160)]);
    addShot(round, 'yank', 0, vec(890, 480), vec(0, 0));
    orbOf(round, 0)!.age = YANK.life - 1;
    expect(yanks(run(round, 2))).toHaveLength(1);
  });

  it('is not set off by thawing with the button held', () => {
    const round = orbs([vec(300, 605), vec(980, 605), ...FAR]);
    stuck(round, 900);
    round.players[0].ice = { from: round.tick, until: round.tick + 5, by: 1 };
    expect(yanks(run(round, 12, [press()]))).toEqual([]);
    run(round, 1);
    expect(yanks(run(round, 1, [press()]))).toHaveLength(1);
  });
});

it('goes off in the air with another press', () => {
  const round = orbs([vec(500, 300), vec(800, 300), ...FAR]);
  run(round, 1, [press(vec(1, -0.4))]);
  run(round, 14);
  const events = run(round, 1, [press()]);
  expect(yanks(events)).toHaveLength(1);
  expect(only(events, 'hit').map(({ seat }) => seat)).toEqual([1]);
});

it('pulls whoever it hits back to its owner, and in who is near them', () => {
  const round = orbs([vec(500, 605), vec(900, 605), vec(1000, 605), FAR[1]]);
  const events = [...run(round, 1, [press()]), ...run(round, 49)];
  expect(only(events, 'hit').map(({ seat }) => seat)).toEqual([1, 2]);
  expect(round.players[1].position.x).toBeLessThan(900);
  expect(round.players[2].position.x).toBeLessThan(1000);
});

it('is one at a time, and the last can still be set off', () => {
  const round = orbs([vec(500, 605), vec(1300, 605), ...FAR]);
  round.players[0].ammo = 1;
  run(round, 1, [press(vec(1, 0.3))]);
  run(round, 35);
  expect(round.players[0].weapon).toBe('yank');
  expect(yanks(run(round, 1, [press()]))).toHaveLength(1);
  run(round, 2);
  expect(round.players[0].weapon).toBe('grenade');
});

it('is just gone in the water', () => {
  const round = orbs([vec(500, 605), vec(900, 605), ...FAR]);
  round.water = 700;
  addShot(round, 'yank', 0, vec(1900, 690), vec(0, 700));
  const events = run(round, 3);
  expect(only(events, 'fizzle')).toHaveLength(1);
  expect(yanks(events)).toEqual([]);
});

describe.each(['catch', 'out'] as const)('where a hit is a %s', strike => {
  const caught = (round: State, seat: number) => !!round.players[seat].caught || !!round.players[seat].out;
  it('counts for whoever it hits, and only throws the others', () => {
    const round = orbs([vec(500, 605), vec(900, 605), vec(1000, 605), FAR[1]], [FLOOR], strike === 'catch' ? 'catch' : 'dry', { strike });
    run(round, 1, [press()]);
    run(round, 49);
    expect([1, 2].map(seat => caught(round, seat))).toEqual([true, false]);
  });
});

it.each(['football', 'volley'] as const)('pulls the ball in %s as a touch', event => {
  const round = orbs([vec(300, 605), vec(1500, 605), vec(400, 605), vec(1700, 605)], [FLOOR], event);
  round.tick = Math.max(round.tick, round.startsAt, round.ball!.servedAt) + 1;
  Object.assign(round.ball!, { position: vec(600, 300), velocity: vec(0, 0) });
  addShot(round, 'yank', 0, vec(480, 300), vec(0.01, 0));
  orbOf(round, 0)!.age = YANK.life - 1;
  const before = distance(round.ball!.position, vec(480, 300));
  const events = run(round, 6);
  expect(only(events, 'touch').map(({ seat, weapon }) => [seat, weapon])).toEqual([[0, 'yank']]);
  expect(distance(round.ball!.position, vec(480, 300))).toBeLessThan(before);
});
