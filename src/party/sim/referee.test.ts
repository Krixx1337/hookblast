import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { FLOOR, only, room, run } from './fixtures';
import { isSafe } from './beam';
import { hit } from './combat';
import { isGone } from './queries';
import { over, problemWith, rulesOf, type Changes, type Goal } from './rules';
import type { State } from './state';
import { REGROW_TICKS } from './tuning';
import type { EventId, Seat } from './types';

/** What ends a round and who wins it, by `rules.goal`. The modes' own goals are tested with the modes. */

const SPOTS = [vec(300, 605), vec(700, 605), vec(1100, 605), vec(1500, 605)];

function playing(goal: Partial<Goal>, changes: Changes = { deadly: false }, event: EventId = 'dry'): State {
  const round = room(SPOTS, [FLOOR], event);
  Object.assign(round, { rules: rulesOf({ event, rules: over(changes, { goal }) }), clock: undefined, water: 700, returns: [], spawns: SPOTS });
  if (goal.seconds) round.clock = goal.seconds * 60;
  return round;
}

/** One knocks another in, or they slip. */
function dunk(round: State, victim: Seat, by?: Seat) {
  const player = round.players[victim];
  player.position = vec(SPOTS[victim].x, 900);
  player.influences = by === undefined ? [] : [{ by, how: 'blast', strength: 900, tick: round.tick }];
  return run(round, 1);
}

describe('splashes', () => {
  it('count for whoever did it, and put the victim right back', () => {
    const round = playing({ counts: 'splashes', seconds: 30 });
    expect(only(dunk(round, 1, 0), 'splash')).toMatchObject([{ seat: 1, by: 0 }]);
    expect(round.splashes).toEqual([1, 0, 0, 0]);
    expect(round.players[1].out).toBeUndefined();
    expect(round.players[1].position.y).toBeLessThan(700);
    dunk(round, 2);
    dunk(round, 3, 3);
    expect(round.splashes).toEqual([1, 0, 0, 0]);
    expect(round.over).toBe(false);
  });

  it('win when time is up', () => {
    const round = playing({ counts: 'splashes', seconds: 30 });
    dunk(round, 1, 2);
    round.clock = 1;
    run(round, 1);
    expect(round).toMatchObject({ over: true, winners: [2] });
  });

  it('win early with enough points', () => {
    const round = playing({ counts: 'splashes', points: 2 });
    dunk(round, 1, 0);
    expect(round.over).toBe(false);
    dunk(round, 1, 0);
    expect(round).toMatchObject({ over: true, winners: [0] });
  });

  it('count together for partners, and not against each other', () => {
    const round = playing({ counts: 'splashes', seconds: 30 }, { deadly: false, teams: true });
    dunk(round, 1, 0);
    expect(round.splashes).toEqual([0, 0, 0, 0]);
    dunk(round, 2, 0);
    dunk(round, 3, 1);
    dunk(round, 0, 3);
    round.clock = 1;
    run(round, 1);
    expect(round).toMatchObject({ over: true, winners: [0, 1] });
  });

  it('play on while level, until somebody gets ahead', () => {
    const round = playing({ counts: 'splashes', seconds: 30, golden: 10 });
    round.clock = 1;
    expect(only(run(round, 1), 'hurry')).toEqual([{ type: 'hurry', seconds: 0 }]);
    expect(only(run(round, 60), 'hurry')).toEqual([]);
    expect(round.over).toBe(false);
    dunk(round, 1, 3);
    expect(round).toMatchObject({ over: true, winners: [3] });
  });

  it('are shared by those still level after that, and nobody wins with none', () => {
    for (const scored of [true, false]) {
      const round = playing({ counts: 'splashes', seconds: 30, golden: 1 });
      if (scored) {
        dunk(round, 1, 0);
        dunk(round, 0, 1);
      }
      round.clock = 1;
      run(round, 60);
      expect(round.over).toBe(false);
      run(round, 1);
      expect(round).toMatchObject({ over: true, winners: scored ? [0, 1] : [] });
    }
  });

  it('also count where falling in is the end: the last one left does not win by that', () => {
    const round = playing({ counts: 'splashes', seconds: 30 }, { deadly: true });
    dunk(round, 1, 0);
    dunk(round, 2, 0);
    dunk(round, 0, 3);
    expect(round).toMatchObject({ over: true, winners: [0] });
  });
});

it('a clock on Last One Dry gives everybody still dry the win', () => {
  const round = playing({ seconds: 30 }, {});
  dunk(round, 1);
  round.clock = 1;
  run(round, 1);
  expect(round).toMatchObject({ over: true, winners: [0, 2, 3] });
});

it('the tide stays away where falling in is not the end', () => {
  for (const deadly of [true, false]) {
    const round = playing({ counts: 'splashes', seconds: 60 }, { deadly });
    round.tick = round.startsAt + 25 * 60;
    run(round, 60);
    expect(round.water! < 700).toBe(deadly);
  }
});

it('broken floor grows back in any mode that says so', () => {
  for (const regrow of [undefined, 30]) {
    const round = playing({ seconds: 30 }, regrow ? { regrow } : {});
    round.blocks.push({ ...FLOOR, kind: 'brittle', id: 99, x: 900, y: 200, width: 32, height: 32, broken: true });
    run(round, 32);
    expect(round.blocks.at(-1)!.broken).toBe(!regrow);
  }
});

it('shows where floor is about to grow back before it is solid, and waits for whoever is in the way', () => {
  const round = playing({ seconds: 30 }, { regrow: 100 });
  const tile = { ...FLOOR, kind: 'brittle' as const, id: 99, x: 900, y: 200, width: 32, height: 32, broken: true };
  round.blocks.push(tile);
  expect(only(run(round, 100 - REGROW_TICKS), 'regrow')).toEqual([]);
  expect(only(run(round, 1), 'regrow')).toEqual([{ type: 'regrow', blocks: [99] }]);
  expect(tile).toMatchObject({ broken: true, growAt: round.tick + REGROW_TICKS });
  run(round, REGROW_TICKS - 1);
  expect(tile.broken).toBe(true);
  round.players[0].position = { x: 916, y: 190 };
  run(round, 1);
  expect(tile.broken).toBe(true);
  round.players[0].position = { x: 300, y: 600 };
  expect(only(run(round, 1), 'regrow')).toEqual([]);
  expect(tile).toMatchObject({ broken: false, growAt: undefined });
});

it('refuses goals that cannot work', () => {
  expect(problemWith('dry', { goal: { counts: 'paint' } })).toMatch('Paint Fight');
  expect(problemWith('dry', { goal: { counts: 'held' } })).toMatch('zCatch');
  expect(problemWith('dry', { goal: { counts: 'goals' } })).toMatch('ball games');
  expect(problemWith('volley', { goal: { counts: 'splashes', seconds: 9 } })).toMatch('ball games');
  expect(problemWith('dry', { deadly: false })).toMatch('seconds or points');
  expect(problemWith('paint', { goal: { seconds: 0 } })).toMatch('seconds or points');
  expect(problemWith('dry', { deadly: false, goal: { counts: 'splashes', points: 5 } })).toBeUndefined();
});

describe('being away for a moment', () => {
  it('takes whoever fell in away without balloons, and then puts them back', () => {
    const round = playing({ counts: 'splashes', seconds: 30 }, { deadly: false, away: 60 });
    expect(only(dunk(round, 1, 0), 'splash')).toMatchObject([{ seat: 1, by: 0 }]);
    expect(round.players[1].out).toEqual({ tick: round.tick, place: 4, back: round.tick + 60, by: 0, spot: SPOTS[1] });
    expect(isGone(round.players[1])).toBe(false);
    run(round, 59, [undefined, { move: 0, jump: false, hook: false, fire: true, aim: vec(0, -1) }]);
    expect(round.players[1].out).toBeDefined();
    expect(round.shots).toEqual([]);
    run(round, 1);
    expect(round.players[1]).toMatchObject({ immuneUntil: round.tick + 60 });
    expect(round.players[1].out).toBeUndefined();
    expect(round.splashes).toEqual([1, 0, 0, 0]);
  });

  it('protects whoever is back until they attack, where one hit is enough', () => {
    for (const attack of [false, true]) {
      const round = playing({ counts: 'splashes', seconds: 30 }, { deadly: false, strike: 'out' });
      dunk(round, 1, 0);
      run(round, 2);
      expect(isSafe(round, 1)).toBe(true);
      run(round, 3, [undefined, { move: 0, jump: false, hook: false, fire: attack, aim: vec(0, -1) }]);
      expect(isSafe(round, 1)).toBe(!attack);
      hit(round, round.players[1], 0, 'grenade', vec(1, 0), 1);
      expect(round.players[1].taken !== undefined).toBe(attack);
    }
  });

  it('does not end the round, even with everybody gone at once', () => {
    const round = playing({ counts: 'splashes', seconds: 30 }, { deadly: false, away: 60 });
    round.players.forEach(player => { player.position = vec(player.position.x, 900); });
    run(round, 1);
    expect(round.players.every(({ out }) => out)).toBe(true);
    run(round, 60);
    expect(round.over).toBe(false);
    expect(round.players.some(({ out }) => out)).toBe(false);
  });
});
