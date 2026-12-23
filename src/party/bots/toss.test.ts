import { vec, type Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '../sim';
import { block, type Place } from '../sim/arenas/arena';
import { discOf, type Disc } from '../sim/boomerangs';
import { FLOOR, only, room, run } from '../sim/fixtures';
import { rulesOf, type Rules } from '../sim/rules';
import type { State } from '../sim/state';
import type { BotId, Difficulty } from '../sim/types';
import { arm, equip } from '../sim/weapons';
import { mindOf } from './mind';
import { tossOf } from './toss';

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
const MODE: Partial<Rules> = { weapon: 'boomerang', endless: true, oneHit: true, crates: undefined };
const SEEDS = Array.from({ length: 24 }, (_, i) => i);
const share = (yes: (seed: number) => boolean) => SEEDS.filter(yes).length / SEEDS.length;

/** Seat 0 is a bot with a boomerang. Everybody else does nothing. */
function alone(seed: number, positions: readonly Vec2[], difficulty: Difficulty = 'normal', places: readonly Place[] = [FLOOR]): State {
  const round = room(positions, places);
  Object.assign(round, { rules: { ...rulesOf({ event: 'dry' }), ...MODE } });
  Object.assign(round.setup, { seed, difficulty });
  round.players[0].driver = { kind: 'bot', bot: BOTS[seed % 4] };
  for (const player of round.players) arm(round, player);
  return round;
}

const dropped = (round: State, position: Vec2): Disc =>
  ({ id: round.nextId++, kind: 'boomerang' as const, owner: 0, position, velocity: vec(), age: 60, charge: 0.5, turnAt: 40, bounces: 0, struck: [], resting: true });

it('bots cut down somebody who just stands there', () => {
  expect(share(seed => {
    const round = alone(seed, [vec(500, 606), vec(1000, 606)]);
    return only(run(round, 900), 'splash').some(({ seat, how }) => seat === 1 && how === 'cut');
  })).toBeGreaterThan(0.8);
});

it('bots only let go on purpose', () => {
  for (const seed of SEEDS) {
    const round = alone(seed, [vec(500, 606), vec(1000, 606)]);
    for (let i = 0; i < 600 && !round.over; i++) {
      // Hits, and falls from high up.
      if (i % 90 === 45) Object.assign(round.players[0], { velocity: vec(200, -500), hitAt: round.tick });
      if (only(run(round, 1), 'fire').length) expect(tossOf(mindOf(round, 0)).winding).toBe(false);
    }
  }
});

describe('a dropped boomerang', () => {
  it('gets called when the way is clear', () => {
    for (const seed of SEEDS) {
      const round = alone(seed, [vec(500, 606), vec(1700, 606)]);
      round.shots.push(dropped(round, vec(1000, 606)));
      const actions = only(run(round, 120), 'boomerang').map(({ action }) => action);
      expect(actions[0]).toBe('recall');
      expect(actions).toContain('catch');
    }
  });

  it('gets fetched from behind something', () => {
    expect(share(seed => {
      const round = alone(seed, [vec(500, 606), vec(1850, 606)], 'normal', [FLOOR, block('solid', 700, 500, 64, 120)]);
      round.shots.push(dropped(round, vec(790, 606)));
      run(round, 180);
      return !discOf(round, 0)?.resting;
    })).toBeGreaterThan(0.7);
  });
});

it('bots see one coming, the better ones more often', () => {
  const lives = (difficulty: Difficulty) => share(seed => {
    const round = alone(seed, [vec(500, 606), vec(1700, 606), vec(1800, 606)], difficulty);
    // Nothing in hand, so that dodging is all it has.
    const gone: Disc = { ...dropped(round, vec(60, 300)), resting: false, turnAt: Infinity };
    round.shots.push(gone);
    // Past the first hop everybody makes.
    run(round, 70);
    round.players[1].aim = vec(-1, 0);
    const thrown: Disc = { ...dropped(round, vec(1150, 606)), owner: 1, velocity: vec(-1100, 0), age: 10, turnAt: 70, resting: false };
    round.shots.push(thrown);
    run(round, 45);
    return !round.players[0].out;
  });
  expect(lives('hard')).toBeGreaterThan(0.6);
  expect(lives('easy')).toBeLessThan(lives('hard'));
});

it.each(['paint', 'football'] as const)('bots know what to do with one from a crate in %s', event => {
  let throws = 0;
  for (let seed = 0; seed < 4; seed++) {
    const round = createRound({
      event, arena: event === 'paint' ? 'canvas' : 'pitch', seed, difficulty: 'normal', drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
    }) as State;
    run(round, round.startsAt + 60);
    for (const player of round.players) equip(player, 'boomerang');
    throws += only(run(round, 600), 'fire').filter(({ weapon }) => weapon === 'boomerang').length;
  }
  expect(throws).toBeGreaterThan(16);
});

it.each(['easy', 'normal', 'hard'] as const)('bots on %s finish a round in Bamboo Grove, the same way every time', difficulty => {
  for (let seed = 0; seed < 4; seed++) {
    const [a, b] = [1, 2].map(() => createRound({
      event: 'dry', arena: 'grove', seed, difficulty, rules: MODE, drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
    }));
    while (!a.over && a.tick < 90 * 60) {
      step(a, []);
      step(b, []);
    }
    expect(a.over).toBe(true);
    expect(b).toEqual(a);
  }
});
