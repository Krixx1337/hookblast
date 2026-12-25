import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { popBalloon } from './ducks';
import { FLOOR, only, room, run, setup, shoot } from './fixtures';
import { tallyOf } from './rules';
import { against } from './queries';
import type { State } from './state';
import { addShot } from './state';
import { BODY_RADIUS } from './tuning';
import type { EventId, Seat } from './types';

/** Two against two in modes that are made for four on their own. Seats 0 and 1 are a pair, and so are 2 and 3. */

const SPOTS = [vec(300, 605), vec(700, 605), vec(1100, 605), vec(1500, 605)];

function pairs(event: EventId, teams = true): State {
  const round = room(SPOTS, [FLOOR], event);
  Object.assign(round, { rules: { ...round.rules, teams } });
  return round;
}

/** These go under water, all in the same tick. */
function sink(round: State, ...seats: Seat[]): void {
  round.water = 700;
  for (const seat of seats) round.players[seat].position = vec(SPOTS[seat].x, 900);
  run(round, 1);
}

describe.each(['dry', 'fuse'] as const)('%s in pairs', event => {
  it('goes on while both sides have somebody left, and then the whole pair wins', () => {
    const round = pairs(event);
    sink(round, 0, 2);
    expect(round.over).toBe(false);
    sink(round, 3);
    expect(round).toMatchObject({ over: true, winners: [0, 1] });
  });

  it('still ends with one player left when everybody is alone', () => {
    const round = pairs(event, false);
    sink(round, 2, 3);
    expect(round.over).toBe(false);
    sink(round, 0);
    expect(round).toMatchObject({ over: true, winners: [1] });
  });

  it('is a draw when the last of both sides go down together', () => {
    const round = pairs(event);
    sink(round, 0, 2);
    sink(round, 1, 3);
    expect(round).toMatchObject({ over: true, winners: [] });
  });
});

it('the bomb goes to a rival who gets hit, not to a partner', () => {
  const holderAfterHitting = (seat: Seat) => {
    const round = pairs('fuse');
    round.bomb = { holder: 0, fuse: 600, fuseMax: 600, cooldown: 0 };
    round.players[seat].position = vec(SPOTS[0].x + BODY_RADIUS * 2, 605);
    run(round, 1, [shoot]);
    return round.bomb.holder;
  };
  expect(holderAfterHitting(1)).toBe(0);
  expect(holderAfterHitting(2)).toBe(2);
});

it('zCatch ends when a whole pair is caught, whoever did it', () => {
  const round = pairs('catch');
  round.strikes = [];
  for (const [by, victim] of [[0, 2], [1, 3]]) {
    expect(round.over).toBe(false);
    round.players[victim].caught = { by, tick: round.tick };
  }
  run(round, 1);
  expect(round).toMatchObject({ over: true, winners: [0, 1] });
});

it('paint counts for the pair, and nobody paints over their partner', () => {
  const round = createRound({ ...setup('paint', 'canvas'), rules: { teams: true } }) as State;
  round.tick = round.startsAt + 1;
  const { counts, edges } = round.paint!;
  // Seat 2 has the most alone, seats 0 and 1 have more together.
  let next = 0;
  for (const [seat, count] of [[0, 30], [1, 25], [2, 40], [3, 5]]) {
    counts[seat] = count;
    for (let i = 0; i < count; i++) edges[next++].owner = seat;
  }
  expect(tallyOf(round)).toEqual([55, 55, 45, 45]);
  const mine = () => edges.filter(({ owner }) => owner === 0).length;
  const before = mine();
  round.players.forEach(player => { player.position = vec(-500, -500); });
  const partners = edges.findIndex(({ owner }) => owner === 1);
  round.events = [{ type: 'blast', owner: 0, position: { x: edges[partners].x, y: edges[partners].y }, radius: 90, weapon: 'grenade' }];
  round.clock = 1;
  // Judged as at the end of a tick, with a blast on the partner's paint.
  run(round, 1);
  expect(mine()).toBeGreaterThanOrEqual(before);
  expect(edges.filter(({ owner }) => owner === 1)).toHaveLength(25);
  expect(round).toMatchObject({ over: true, winners: [0, 1] });
});

it('balloons shove rivals, not the partner they belong to', () => {
  for (const [victim, hits] of [[1, 0], [2, 1]] as const) {
    const round = pairs('dry');
    addShot(round, 'balloon', 0, { ...round.players[victim].position }, vec());
    round.events = [];
    popBalloon(round, round.shots[0]);
    expect(only(round.events, 'hit'), `seat ${victim}`).toHaveLength(hits);
  }
});

it('bots only go after the other pair', () => {
  const targets = new Set<string>();
  for (const event of ['dry', 'fuse', 'catch', 'paint'] as const) {
    const arena = ({ dry: 'raft', fuse: 'ratrace', catch: 'range', paint: 'canvas' } as const)[event];
    const round = createRound({ ...setup(event, arena, 5), rules: { teams: true }, drivers: (['pip', 'zest', 'mochi', 'taffy'] as const).map(bot => ({ kind: 'bot', bot })) }) as State;
    expect(against(round, 0).map(({ seat }) => seat)).toEqual([2, 3]);
    for (let i = 0; i < 900 && !round.over; i++) {
      step(round, []);
      for (const hit of [...only(round.events, 'grab').map(({ seat, victim }) => [seat, victim]), ...only(round.events, 'hit').map(({ by, seat }) => [by, seat])]) {
        if (hit[0] !== hit[1]) targets.add(`${hit[0] >> 1 === hit[1] >> 1 ? 'partner' : 'rival'} in ${event}`);
      }
    }
  }
  expect([...targets].filter(name => name.startsWith('partner'))).toEqual([]);
  expect(targets.size).toBeGreaterThanOrEqual(3);
});
