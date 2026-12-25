import { vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block } from './arenas/arena';
import { traceBeam } from './beam';
import { throwDisc } from './boomerangs';
import { idle, only, ROOM, room, run, shoot } from './fixtures';
import type { State } from './state';
import { BOOMERANG, TILE } from './tuning';
import type { EventId, WeaponId } from './types';
import { deal } from './weapons';

/** What weapons do to the ball, whichever ball it is. `interactions.test.ts` has who moves what at all. */

const GROUND = block('solid', 0, 640, ROOM.width, 64);

/** A ball at rest in the open, and seat 0 to the left of it with this weapon. */
function court(event: EventId, weapon: WeaponId, ball: Vec2, places = [GROUND]): State {
  const round = room([vec(ball.x - 150, ball.y), vec(40, 626), vec(1850, 626), vec(1880, 626)], places, event);
  Object.assign(round, { rules: { ...round.rules, loadout: [weapon], endless: true, crates: undefined } });
  deal(round);
  Object.assign(round.ball!, { position: { ...ball }, velocity: vec(), servedAt: 0 });
  return round;
}

/** Throw one level at the ball. */
function pitch(round: State, ticks = 20) {
  const [player] = round.players;
  Object.assign(player, { charge: 0.5, aim: vec(1, 0) });
  throwDisc(round, player);
  return run(round, ticks);
}
const slash = (round: State) => [...run(round, 1, [shoot]), ...run(round, 10)];

describe.each(['volley', 'football'] as const)('the ball in %s', event => {
  it('goes along with a thrown boomerang, for one touch per pass', () => {
    const round = court(event, 'boomerang', vec(500, 400));
    const events = pitch(round);
    expect(only(events, 'touch')).toMatchObject([{ seat: 0, weapon: 'boomerang' }]);
    expect(round.ball!.velocity.x).toBeGreaterThan(400);
    // It flew on, and touches the ball again on another pass.
    const disc = round.shots.find(({ kind }) => kind === 'boomerang')!;
    expect(disc.resting).toBeUndefined();
    round.ball!.position = vec(500, 100);
    run(round, BOOMERANG.pass);
    Object.assign(round.ball!, { position: { ...disc.position }, velocity: vec() });
    expect(only(run(round, 1), 'touch')).toHaveLength(1);
  });

  it('is slashed once per swing, towards the aim', () => {
    const round = court(event, 'boomerang', vec(500, 400));
    round.players[0].position = vec(410, 400);
    expect(only(slash(round), 'touch')).toMatchObject([{ seat: 0, weapon: 'boomerang' }]);
    expect(round.ball!.velocity.x).toBeGreaterThan(700);
  });

  it('gets a good push from a laser, a smash only in volley', () => {
    const round = court(event, 'laser', vec(500, 400));
    expect(only(run(round, 1, [shoot]), 'touch')).toMatchObject([{ seat: 0, weapon: 'laser', smash: event === 'volley' }]);
    expect(round.ball!.velocity.x).toBeGreaterThan(900);
    expect(round.ball!.velocity.x).toBeLessThan(1100);
  });

  it('is safe behind a wall', () => {
    for (const weapon of ['hammer', 'boomerang', 'laser'] as const) {
      const round = court(event, weapon, vec(500, 400), [GROUND, block('solid', 416, 200, TILE, 440)]);
      round.players[0].position = vec(395, 400);
      expect(only([...run(round, 1, [shoot]), ...run(round, 10)], 'touch'), weapon).toEqual([]);
    }
  });

  it('is not in play before the serve', () => {
    for (const weapon of ['hammer', 'boomerang', 'laser'] as const) {
      const round = court(event, weapon, vec(500, 400));
      round.ball!.servedAt = round.tick + 100;
      round.players[0].position = vec(420, 400);
      const events = [...run(round, 1, [shoot]), ...run(round, 10)];
      if (weapon === 'boomerang') events.push(...pitch(round));
      expect(only(events, 'touch'), weapon).toEqual([]);
      expect(round.ball!.velocity, weapon).toEqual(vec());
    }
  });
});

it('leaves a beach ball on the other half alone', () => {
  for (const weapon of ['hammer', 'boomerang', 'laser'] as const) {
    const round = court('volley', weapon, vec(ROOM.width / 2 + 60, 400));
    round.players[0].position = vec(ROOM.width / 2 - 40, 400);
    const events = [...run(round, 1, [shoot]), ...run(round, 10)];
    expect(only(events, 'touch'), weapon).toEqual([]);
  }
});

describe('a laser where everyone keeps to their half', () => {
  const middle = ROOM.width / 2;

  it('ends at the middle, from either side and after a bounce', () => {
    const round = court('volley', 'laser', vec(500, 400));
    round.players[2].position = vec(middle + 200, 300);
    expect(traceBeam(round, 0, vec(1, 0)).points).toEqual([vec(350, 400), vec(middle, 400)]);
    expect(traceBeam(round, 2, vec(-1, 0)).points).toEqual([vec(middle + 200, 300), vec(middle, 300)]);
    const { points } = traceBeam(round, 0, vec(0.8, 0.6));
    expect(points).toHaveLength(3);
    expect(points[1].y).toBeCloseTo(639.5);
    expect(points[2].x).toBeCloseTo(middle);
  });

  it('does not reach a rival over there, even where hits count', () => {
    const round = court('volley', 'laser', vec(500, 100));
    Object.assign(round, { rules: { ...round.rules, hurt: true } });
    round.players[0].position = vec(500, 400);
    round.players[2].position = vec(middle + 200, 400);
    expect(only(run(round, 1, [shoot]), 'hit')).toEqual([]);
  });

  it('crosses the middle in a mode without halves', () => {
    const round = court('football', 'laser', vec(500, 400));
    expect(traceBeam(round, 0, vec(1, 0)).points[1].x).toBeGreaterThan(middle);
  });
});

it('credits a football to whoever hit it, on either half, and not while a goal is celebrated', () => {
  for (const weapon of ['hammer', 'boomerang', 'laser'] as const) {
    for (const celebrated of [false, true]) {
      const round = court('football', weapon, vec(1400, 400));
      round.players[0].position = vec(1310, 400);
      if (celebrated) round.pitch!.kickoffAt = round.tick + 100;
      const events = [...run(round, 1, [shoot]), ...run(round, 6)];
      expect(only(events, 'touch'), weapon).toHaveLength(celebrated ? 0 : 1);
      expect(round.pitch!.touches[0]?.seat, weapon).toBe(celebrated ? undefined : 0);
    }
  }
});

it('lets a laser through to the rival behind the ball', () => {
  const round = court('football', 'laser', vec(500, 400));
  round.players[2].position = vec(700, 400);
  const events = run(round, 1, [{ ...idle, fire: true }]);
  expect(only(events, 'touch')).toHaveLength(1);
  expect(only(events, 'hit')).toMatchObject([{ seat: 2, by: 0, weapon: 'laser' }]);
});

it.each(['volley', 'football'] as const)('two hammers at once: luck decides who sends the ball in %s, not the seat', event => {
  let left = 0;
  for (let seed = 0; seed < 40; seed++) {
    const middle = vec(ROOM.width / 2, 400);
    const round = court(event, 'hammer', middle);
    round.random = seed * 7919;
    round.players[0].position = vec(middle.x - 90, 400);
    round.players[2].position = vec(middle.x + 90, 400);
    run(round, 1, [shoot, idle, { ...shoot, aim: vec(-1, 0) }]);
    if (round.ball!.velocity.x < 0) left++;
  }
  expect(left).toBeGreaterThan(8);
  expect(left).toBeLessThan(32);
});
