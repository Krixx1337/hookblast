import { describe, expect, it } from 'vitest';
import type { Round, Seat } from '../sim/types';
import { rulesOf } from '../sim/rules';
import { Clock } from './clock';
import { absenceOf, Waiting, type Watching } from './waiting';

const base: Watching = { absence: 'out', alone: true, duck: true, jump: false, fire: false };
/** The speed after this many seconds of the same. */
function pass(waiting: Waiting, seconds: number, now: Partial<Watching> = {}): number {
  let speed = 1;
  for (let i = 0; i < Math.round(seconds * 60); i += 1) speed = waiting.update(1 / 60, { ...base, ...now });
  return speed;
}

describe('alone against bots', () => {
  it('shows the splash, then hurries by itself', () => {
    const waiting = new Waiting();
    expect(pass(waiting, 1)).toBe(1);
    expect(waiting.offer).toEqual({ kind: 'stay' });
    expect(pass(waiting, 0.5)).toBe(8);
  });

  it('goes back to normal for whoever fires, and offers to skip instead', () => {
    const waiting = new Waiting();
    pass(waiting, 2);
    expect(pass(waiting, 0.1, { fire: true })).toBe(1);
    expect(pass(waiting, 5)).toBe(1);
    expect(waiting.offer).toEqual({ kind: 'skip', held: 0 });
    expect(pass(waiting, 0.4, { jump: true })).toBe(8);
  });

  it('does not take the shot they went down with for a wish to stay', () => {
    const waiting = new Waiting();
    expect(pass(waiting, 3, { fire: true })).toBe(8);
    const clicking = new Waiting();
    pass(clicking, 0.1);
    pass(clicking, 0.1, { fire: true });
    expect(pass(clicking, 2)).toBe(8);
  });

  it('has nothing to stay for without water', () => {
    const waiting = new Waiting();
    pass(waiting, 2, { duck: false });
    expect(waiting.offer).toBeUndefined();
    expect(pass(waiting, 1, { duck: false, fire: true })).toBe(8);
  });

  it('starts over in the next round', () => {
    const waiting = new Waiting();
    pass(waiting, 1);
    pass(waiting, 0.1, { fire: true });
    expect(pass(waiting, 1, { absence: undefined })).toBe(1);
    expect(waiting.offer).toBeUndefined();
    expect(pass(waiting, 2)).toBe(8);
  });
});

it('only hurries for a couch when somebody holds jump, pressed after the fall', () => {
  const waiting = new Waiting();
  expect(pass(waiting, 20, { alone: false })).toBe(1);
  expect(pass(waiting, 0.4, { alone: false, jump: true })).toBe(8);
  const falling = new Waiting();
  expect(pass(falling, 2, { alone: false, jump: true })).toBe(1);
});

describe('caught in zCatch', () => {
  const caught: Partial<Watching> = { absence: 'caught', duck: false };
  /** A round where seat 3 holds these seats, with this many seconds to go. */
  const held = (seats: readonly Seat[], left = 30) => ({
    setup: { event: 'catch' }, rules: rulesOf({ event: 'catch' }), clock: left * 60, tick: 1000, startsAt: 90, over: false,
    players: [0, 1, 2, 3].map((seat) => ({ seat, ...(seats.includes(seat) && { caught: { by: 3, tick: 900 } }) })),
  }) as unknown as Round;

  it('goes a bit faster by itself for one person, and offers nothing', () => {
    const waiting = new Waiting();
    expect(pass(waiting, 1, caught)).toBe(1);
    expect(pass(waiting, 0.5, caught)).toBe(3);
    expect(waiting.offer).toBeUndefined();
    expect(pass(waiting, 1, { ...caught, fire: true })).toBe(3);
  });

  it('goes a bit faster for a couch only while somebody holds jump', () => {
    const waiting = new Waiting();
    expect(pass(waiting, 5, { ...caught, alone: false })).toBe(1);
    expect(waiting.offer).toEqual({ kind: 'skip', held: 0 });
    expect(pass(waiting, 0.4, { ...caught, alone: false, jump: true })).toBe(3);
    expect(pass(waiting, 0.1, { ...caught, alone: false })).toBe(1);
  });

  it('waits until everybody is caught, and counts them as out once nobody gets free', () => {
    expect(absenceOf(held([0]), [0])).toBe('caught');
    expect(absenceOf(held([0]), [0, 1])).toBeUndefined();
    expect(absenceOf(held([0, 1]), [0, 1])).toBe('caught');
    expect(absenceOf(held([0], 10), [0])).toBe('out');
    expect(absenceOf(held([0]), [])).toBeUndefined();
  });

  it('counts somebody stuck in frost that holds as caught, and not in any other', () => {
    const stuck = (hold: boolean) => {
      const round = held([]);
      Object.assign(round, { rules: { ...round.rules, freeze: { ...round.rules.freeze, hold } } });
      const [x, y] = [500, 500];
      Object.assign(round.players[0], { position: { x, y } });
      round.frost = [{ id: 99, x: x - 50, y: y - 50, width: 100, height: 100 }];
      round.players[0].ice = { from: round.tick - 60, until: round.tick + 60 };
      return absenceOf(round, [0]);
    };
    expect(stuck(true)).toBe('caught');
    expect(stuck(false)).toBeUndefined();
  });

  it('is at full speed right after the last chance to get free is gone', () => {
    const waiting = new Waiting();
    pass(waiting, 5, caught);
    expect(pass(waiting, 1 / 60, { absence: 'out', duck: false })).toBe(8);
  });

  it('stops hurrying in the very step somebody is freed', () => {
    const round = held([0]);
    const waiting = new Waiting();
    const speed = pass(waiting, 2, caught);
    let steps = 0;
    new Clock().advance(0.1, speed, () => {
      steps += 1;
      if (steps === 5) round.players[0].caught = undefined;
      return waiting.carriesOn(absenceOf(round, [0]));
    });
    expect(steps).toBe(5);
    expect(waiting.update(1 / 60, { ...base, ...caught, absence: absenceOf(round, [0]) })).toBe(1);
    expect(waiting.carriesOn(undefined)).toBe(true);
  });
});
