import { vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { block } from './arenas/arena';
import { throwDisc } from './boomerangs';
import { idle, only, room, run, shoot } from './fixtures';
import type { State } from './state';
import { BOOMERANG, TILE } from './tuning';
import { WIDTH, type EventId, type WeaponId } from './types';
import { arm } from './weapons';

/** What weapons do to the ball, whichever ball it is. `interactions.test.ts` has who moves what at all. */

const GROUND = block('solid', 0, 640, WIDTH, 64);

/** A ball at rest in the open, and seat 0 to the left of it with this weapon. */
function court(event: EventId, weapon: WeaponId, ball: Vec2, places = [GROUND]): State {
  const round = room([vec(ball.x - 150, ball.y), vec(40, 626), vec(1850, 626), vec(1880, 626)], places, event);
  Object.assign(round, { rules: { ...round.rules, weapon, endless: true, crates: undefined } });
  for (const player of round.players) arm(round, player);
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

  it('gets a small push from a laser', () => {
    const round = court(event, 'laser', vec(500, 400));
    expect(only(run(round, 1, [shoot]), 'touch')).toMatchObject([{ seat: 0, weapon: 'laser', smash: false }]);
    expect(round.ball!.velocity.x).toBeGreaterThan(300);
    expect(round.ball!.velocity.x).toBeLessThan(900);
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
    const round = court('volley', weapon, vec(WIDTH / 2 + 60, 400));
    round.players[0].position = vec(WIDTH / 2 - 40, 400);
    const events = [...run(round, 1, [shoot]), ...run(round, 10)];
    expect(only(events, 'touch'), weapon).toEqual([]);
  }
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
    const middle = vec(WIDTH / 2, 400);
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
